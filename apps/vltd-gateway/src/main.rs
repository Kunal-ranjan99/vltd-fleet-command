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
    // Initialize structured logging (defaulting to info so connections and frames are visible)
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "vltd_gateway=info,tower_http=warn".into()),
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
                let current_conns = storage.active_connections.load(std::sync::atomic::Ordering::Relaxed) + 1;
                info!("[TCP CONNECT] Remote device connected: {} (Total active: {})", remote_addr, current_conns);
                let storage_clone = storage.clone();
                tokio::spawn(async move {
                    if let Err(e) = handle_connection(socket, storage_clone, idle_duration, remote_addr).await {
                        info!("[TCP CLOSED] Connection from {} ended: {}", remote_addr, e);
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
                if !accumulator.trim().is_empty() {
                    let leftover = accumulator.trim().to_string();
                    let found_imei = extract_any_imei(&leftover)
                        .or_else(|| Some(format!("IP_{}", remote_addr.ip()).replace('.', "_")));
                    storage.record_raw_unparsed(&leftover, &remote_str, found_imei).await;
                }
                info!("[TCP DISCONNECT] Client {} closed socket (EOF)", remote_str);
                break;
            }
            Ok(Ok(bytes_read)) => {
                let incoming = String::from_utf8_lossy(&chunk_buf[..bytes_read]);
                info!("[TCP INCOMING] Received {} bytes from {}: {:?}", bytes_read, remote_str, incoming.trim());

                if accumulator.len() + bytes_read > MAX_ACCUMULATOR_BYTES {
                    warn!(
                        "Client {} exceeded buffer limit ({} bytes). Clearing buffer to protect server memory.",
                        remote_str,
                        accumulator.len()
                    );
                    accumulator.clear();
                }

                accumulator.push_str(&incoming);

                // Greedily extract all complete frames using multi-vendor delimiter logic
                while let Some(frame) = extract_next_frame(&mut accumulator) {
                    let clean_line = try_hex_to_string(&frame);
                    let trimmed = clean_line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }

                    // Ensure packet starts with '$' if it's an AIS-140 packet without leading symbol
                    let packet_to_parse = if !trimmed.starts_with('$') && !trimmed.starts_with('*') && !trimmed.starts_with('@') {
                        format!("${}", trimmed)
                    } else {
                        trimmed.to_string()
                    };

                    // 1. Try universal multi-company AIS-140 parse
                    if let Some(parsed) = parse_packet(&packet_to_parse) {
                        info!(
                            "[AIS-140 ACCEPT] From {}: IMEI={}, Reg={:?}, Type={}, Lat={:?}, Lon={:?}, Speed={:?} km/h",
                            remote_str,
                            parsed.imei,
                            parsed.vehicle_reg_no,
                            parsed.packet_type,
                            parsed.latitude,
                            parsed.longitude,
                            parsed.speed_kph
                        );

                        let _ = storage.store_packet(&parsed, &remote_str).await;

                        // Choose ACK matching client protocol (if frame ended with *, send *, else #\n)
                        let is_login = parsed.packet_type == "LOGIN" || parsed.packet_type == "LGN";
                        let ack = if frame.ends_with('*') {
                            if is_login { b"$ACK,LOGIN_SUCCESS*\r\n".as_slice() } else { b"$ACK,OK*\r\n".as_slice() }
                        } else {
                            if is_login { b"$ACK,LOGIN_SUCCESS#\n".as_slice() } else { b"$ACK,OK#\n".as_slice() }
                        };

                        let _ = writer.write_all(ack).await;
                        info!("[TCP ACK SENT] To {}: {:?}", remote_str, std::str::from_utf8(ack).unwrap_or(""));
                    } else {
                        // 2. Hardware Staging fallback: scan for 14-16 digit IMEI or fallback to IP
                        let found_imei = extract_any_imei(&packet_to_parse)
                            .or_else(|| Some(format!("IP_{}", remote_addr.ip()).replace('.', "_")));
                        storage.record_raw_unparsed(&packet_to_parse, &remote_str, found_imei.clone()).await;

                        // Always return ACK so real tracker does not abort or sleep
                        let ack = if frame.ends_with('*') {
                            b"$ACK,OK*\r\n".as_slice()
                        } else {
                            b"$ACK,OK#\n".as_slice()
                        };
                        let _ = writer.write_all(ack).await;

                        info!(
                            "[STAGING ADMIT] Non-standard frame from {}: IMEI={:?}, Raw={}. Sent ACK {:?}",
                            remote_str,
                            found_imei,
                            packet_to_parse,
                            std::str::from_utf8(ack).unwrap_or("")
                        );
                    }
                }
            }
            Ok(Err(e)) => {
                let _ = writer.flush().await;
                let _ = writer.shutdown().await;
                info!("[TCP READ ERROR] From {}: {}", remote_str, e);
                return Err(Box::new(e));
            }
            Err(_) => {
                info!("[TCP TIMEOUT] Device {} timed out after {}s of inactivity", remote_str, idle_timeout.as_secs());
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

/// Eager, multi-vendor frame extractor that extracts packets across varying delimiters:
/// '\n', '\r', '#', ';', terminal '*', or next packet start boundary '$'.
fn extract_next_frame(accumulator: &mut String) -> Option<String> {
    // 1. Strip leading non-packet noise (anything before '$', '*', or '@')
    if let Some(start_idx) = accumulator.find(|c| c == '$' || c == '*' || c == '@') {
        if start_idx > 0 {
            accumulator.drain(..start_idx);
        }
    }

    if accumulator.trim().is_empty() {
        accumulator.clear();
        return None;
    }

    // 2. Case A: Standard newline terminators '\n' or '\r'
    if let Some(nl_idx) = accumulator.find(|c| c == '\n' || c == '\r') {
        let frame: String = accumulator.drain(..=nl_idx).collect();
        let trimmed = frame.trim().trim_matches('\r').trim_matches('\n').trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
        return extract_next_frame(accumulator);
    }

    // 3. Case B: Explicit packet terminators '#' or ';'
    if let Some(term_idx) = accumulator.find(|c| c == '#' || c == ';') {
        let frame: String = accumulator.drain(..=term_idx).collect();
        let trimmed = frame.trim().trim_end_matches('#').trim_end_matches(';').trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
        return extract_next_frame(accumulator);
    }

    // 4. Case C: Terminal '*' delimiter (e.g. MENT V134_01: "...2FBC*")
    if let Some(star_idx) = accumulator.find('*') {
        let is_at_end = star_idx + 1 >= accumulator.len();
        let next_char = accumulator.chars().nth(star_idx + 1);
        if is_at_end
            || next_char == Some('$')
            || next_char == Some('*')
            || next_char == Some('@')
            || next_char == Some('\r')
            || next_char == Some('\n')
            || next_char == Some(' ')
        {
            let frame: String = accumulator.drain(..=star_idx).collect();
            let trimmed = frame.trim().trim_end_matches('*').trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
            return extract_next_frame(accumulator);
        }
    }

    // 5. Case D: Next packet boundary '$' (when multiple '$' packets arrive without intermediate delimiters)
    if accumulator.starts_with('$') {
        if let Some(next_dollar) = accumulator[1..].find('$') {
            let frame: String = accumulator.drain(..=next_dollar).collect();
            let trimmed = frame.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
            return extract_next_frame(accumulator);
        }
    }

    // 6. Case E: Un-delimited packet safety valve
    // If accumulator contains 10+ commas, has an IMEI, and is over 150 chars:
    if accumulator.len() >= 150 && accumulator.chars().filter(|&c| c == ',').count() >= 10 {
        if crate::parser::extract_any_imei(accumulator).is_some() {
            let frame = accumulator.clone();
            accumulator.clear();
            let trimmed = frame.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }

    None
}
