mod api;
mod parser;
mod storage;

use api::create_router;
use parser::{extract_any_imei, parse_packet, try_hex_to_string};
use storage::{ConnectionGuard, StorageManager};
use std::env;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tracing::{debug, error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

const DEFAULT_TCP_PORT: u16 = 5001;
const DEFAULT_HTTP_PORT: u16 = 8080;
const DEFAULT_IDLE_TIMEOUT_SECS: u64 = 90;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    // Initialize structured logging (defaulting to warn to preserve server disk space)
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "vltd_gateway=warn,tower_http=warn".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("==========================================================");
    info!("   Starting Production VLTD / AIS-140 Rust TCP Gateway    ");
    info!("==========================================================");

    // Read environment configuration
    let tcp_port: u16 = env::var("TCP_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(DEFAULT_TCP_PORT);

    let http_port: u16 = env::var("HTTP_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(DEFAULT_HTTP_PORT);

    let idle_timeout_secs: u64 = env::var("IDLE_TIMEOUT_SECS")
        .ok()
        .and_then(|t| t.parse().ok())
        .unwrap_or(DEFAULT_IDLE_TIMEOUT_SECS);

    let redis_url = env::var("REDIS_URL").unwrap_or_else(|_| "redis://127.0.0.1:6379".to_string());
    let influx_url = env::var("INFLUXDB_URL").unwrap_or_else(|_| "http://127.0.0.1:8086".to_string());
    let influx_token = env::var("INFLUXDB_TOKEN").unwrap_or_default();
    let influx_org = env::var("INFLUXDB_ORG").unwrap_or_else(|_| "vltd_org".to_string());
    let influx_bucket = env::var("INFLUXDB_BUCKET").unwrap_or_else(|_| "vltd_telemetry".to_string());

    info!("Config: TCP Ingestion Port : {}", tcp_port);
    info!("Config: HTTP REST API Port : {}", http_port);
    info!("Config: Redis URL          : {}", redis_url);
    info!("Config: InfluxDB URL       : {}", influx_url);
    info!("Config: Idle Socket Timeout: {}s", idle_timeout_secs);

    // Initialize Storage
    let storage = Arc::new(StorageManager::new(
        &redis_url,
        &influx_url,
        &influx_token,
        &influx_org,
        &influx_bucket,
    )?);

    // 1. Launch Axum HTTP REST API in background
    let app = create_router(storage.clone());
    let http_addr = format!("0.0.0.0:{}", http_port);
    let http_listener = tokio::net::TcpListener::bind(&http_addr).await?;
    info!("Axum HTTP REST API listening on http://{}", http_addr);

    tokio::spawn(async move {
        if let Err(e) = axum::serve(http_listener, app).await {
            error!("Axum HTTP API server error: {}", e);
        }
    });

    // 2. Launch Ingestion TCP Listener
    let tcp_addr = format!("0.0.0.0:{}", tcp_port);
    let tcp_listener = TcpListener::bind(&tcp_addr).await?;
    info!("Ingestion TCP Server listening on {} (Waiting for AIS-140 devices)...", tcp_addr);

    let idle_duration = Duration::from_secs(idle_timeout_secs);

    loop {
        match tcp_listener.accept().await {
            Ok((socket, remote_addr)) => {
                let storage_clone = storage.clone();
                tokio::spawn(async move {
                    if let Err(e) = handle_connection(socket, storage_clone, idle_duration, remote_addr).await {
                        debug!("Connection from {} closed: {}", remote_addr, e);
                    }
                });
            }
            Err(e) => {
                error!("TCP accept error: {}", e);
            }
        }
    }
}

async fn handle_connection(
    mut socket: TcpStream,
    storage: Arc<StorageManager>,
    idle_timeout: Duration,
    remote_addr: SocketAddr,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    // RAII guard automatically decrements active_connections counter on disconnect or error
    let _guard = ConnectionGuard::new(storage.active_connections.clone());

    // Disable Nagle's algorithm for immediate packet transmission
    let _ = socket.set_nodelay(true);

    let remote_str = remote_addr.to_string();
    let (mut reader, mut writer) = socket.split();
    let mut chunk_buf = [0u8; 2048];
    let mut accumulator = String::new();

    // Max 16KB accumulator to prevent memory exhaustion from rogue byte streams
    const MAX_ACCUMULATOR_BYTES: usize = 16384;

    loop {
        // 90s idle timeout protection
        let read_result = tokio::time::timeout(idle_timeout, reader.read(&mut chunk_buf)).await;

        match read_result {
            Ok(Ok(0)) => {
                // EOF / Client disconnected cleanly
                debug!("Client {} closed connection (EOF)", remote_str);
                break;
            }
            Ok(Ok(bytes_read)) => {
                if accumulator.len() + bytes_read > MAX_ACCUMULATOR_BYTES {
                    warn!(
                        "Client {} exceeded buffer limit ({} bytes). Clearing buffer to protect server memory.",
                        remote_str,
                        accumulator.len()
                    );
                    accumulator.clear();
                }

                let incoming = String::from_utf8_lossy(&chunk_buf[..bytes_read]);
                accumulator.push_str(&incoming);

                // Process complete frames separated by '\n', '#', or ';'
                // This ensures devices that terminate frames with '#' without '\n' do not hang!
                while let Some(delimiter_idx) = accumulator.find(|c| c == '\n' || c == '#' || c == ';') {
                    // Extract frame up to and including delimiter
                    let frame: String = accumulator.drain(..=delimiter_idx).collect();
                    let trimmed = frame.trim().trim_matches('\r').trim_matches('\n');
                    if trimmed.is_empty() {
                        continue;
                    }

                    let clean_line = try_hex_to_string(trimmed);

                    // Multi-packet frame accumulator support (if devices send multiple '$' packets in one line)
                    for raw_packet_segment in clean_line.split('$') {
                        let seg_trimmed = raw_packet_segment.trim().trim_end_matches('#').trim_end_matches(';').trim();
                        if seg_trimmed.is_empty() {
                            continue;
                        }
                        let reconstituted = format!("${}", seg_trimmed);

                        // 1. Try standard AIS-140 parse
                        if let Some(parsed) = parse_packet(&reconstituted) {
                            debug!(
                                imei = %parsed.imei,
                                packet_type = %parsed.packet_type,
                                "Accepted AIS-140 packet"
                            );

                            // Persist packet-wise in Redis & stream to InfluxDB
                            let _ = storage.store_packet(&parsed, &remote_str).await;

                            // Send appropriate ACK response back to tracker
                            let ack = match parsed.packet_type.as_str() {
                                "LOGIN" | "LGN" => b"$ACK,LOGIN_SUCCESS#\n".as_slice(),
                                "EPB" => b"$ACK,EPB,RECEIVED#\n".as_slice(),
                                "ALT" => b"$ACK,ALT,RECEIVED#\n".as_slice(),
                                _ => b"$ACK,OK#\n".as_slice(),
                            };
                            let _ = writer.write_all(ack).await;
                        } else {
                            // 2. Lenient Staging fallback: scan raw text for 14-16 digit IMEI
                            let found_imei = extract_any_imei(&reconstituted);
                            storage.record_raw_unparsed(&reconstituted, &remote_str, found_imei.clone()).await;

                            // CRITICAL: Always return ACK to hardware so it does NOT abort/disconnect
                            let ack = if reconstituted.contains("LOGIN") || reconstituted.contains("LGN") {
                                b"$ACK,LOGIN_SUCCESS#\n".as_slice()
                            } else {
                                b"$ACK,OK#\n".as_slice()
                            };
                            let _ = writer.write_all(ack).await;

                            debug!(
                                imei = ?found_imei,
                                raw = %reconstituted,
                                "Non-standard frame admitted to Hardware Staging Queue with ACK"
                            );
                        }
                    }
                }
            }
            Ok(Err(e)) => {
                let _ = writer.flush().await;
                let _ = writer.shutdown().await;
                return Err(Box::new(e));
            }
            Err(_) => {
                debug!("Device connection timed out after {}s of inactivity", idle_timeout.as_secs());
                let _ = writer.write_all(b"$ERROR,TIMEOUT#\n").await;
                break;
            }
        }
    }

    // Flush and gracefully close the TCP socket to release kernel resources immediately
    let _ = writer.flush().await;
    let _ = writer.shutdown().await;
    debug!("Cleanly released TCP socket for remote device {}", remote_str);

    Ok(())
}
