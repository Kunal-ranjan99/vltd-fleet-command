mod contracts;

use contracts::{Coordinates, Metadata, Metrics, TelemetryPacket};
use redis::AsyncCommands;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tracing::{error, info, warn};

const WHITELIST_KEY: &str = "vltd:active_imeis";
const TELEMETRY_STREAM: &str = "vltd:telemetry:stream";
const REVOCATION_CHECK_INTERVAL: Duration = Duration::from_secs(30);

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();
    info!("Starting AIS-140 Rust TCP Integration Gateway on 0.0.0.0:5000");

    let redis_client = redis::Client::open("redis://127.0.0.1:6379")?;
    let mut redis_conn = redis_client.get_multiplexed_async_connection().await?;

    let listener = TcpListener::bind("0.0.0.0:5000").await?;
    info!("TCP listener bound on port 5000. Ready for hardware devices.");

    loop {
        let (socket, addr) = listener.accept().await?;
        let conn_clone = redis_conn.clone();

        tokio::spawn(async move {
            if let Err(e) = handle_device_connection(socket, conn_clone).await {
                warn!("Connection from {} closed with error: {}", addr, e);
            }
        });
    }
}

async fn handle_device_connection(
    mut socket: TcpStream,
    mut redis: redis::aio::MultiplexedConnection,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let (reader, mut writer) = socket.split();
    let mut lines = BufReader::new(reader).lines();

    // 1. Initial Handshake Line from AIS-140 Device (e.g. "$LOGIN,860240000001017,AIS140#")
    let first_line = match lines.next_line().await? {
        Some(line) => line,
        None => return Ok(()),
    };

    let imei = parse_imei_from_handshake(&first_line)
        .ok_or_else(|| format!("Invalid login packet: {}", first_line))?;

    // 2. Exact Redis Set Admission Check (SISMEMBER vltd:active_imeis <IMEI>)
    // Fail-closed policy: if Redis fails or returns false, reject connection immediately
    let is_admitted: bool = redis.sismember(WHITELIST_KEY, &imei).await.unwrap_or(false);

    if !is_admitted {
        warn!(imei = %imei, "Device rejected: Not present in active whitelist set 'vltd:active_imeis'");
        writer.write_all(b"$ERROR,UNAUTHORIZED#\n").await?;
        return Ok(());
    }

    info!(imei = %imei, "Device admitted via exact Redis whitelist set check. Sending handshake ACK.");
    writer.write_all(b"$ACK,LOGIN_SUCCESS#\n").await?;

    // 3. Spawn background periodic revocation checker for this active socket
    let imei_for_checker = imei.clone();
    let mut redis_checker = redis.clone();
    let (revoke_tx, mut revoke_rx) = tokio::sync::oneshot::channel::<()>();

    let revocation_handle = tokio::spawn(async move {
        let mut interval = tokio::time::interval(REVOCATION_CHECK_INTERVAL);
        loop {
            interval.tick().await;
            let still_active: bool = redis_checker
                .sismember(WHITELIST_KEY, &imei_for_checker)
                .await
                .unwrap_or(false);

            if !still_active {
                warn!(imei = %imei_for_checker, "Device was revoked while connected! Terminating socket.");
                let _ = revoke_tx.send(());
                break;
            }
        }
    });

    // 4. Packet reading and Redis Stream publishing loop
    loop {
        tokio::select! {
            _ = &mut revoke_rx => {
                warn!(imei = %imei, "Revocation triggered. Gracefully closing connection.");
                let _ = writer.write_all(b"$ERROR,REVOKED#\n").await;
                break;
            }
            line_result = lines.next_line() => {
                match line_result? {
                    Some(line) => {
                        if let Some(packet) = parse_telemetry_packet(&imei, &line) {
                            let json_payload = serde_json::to_string(&packet)?;
                            // Publish to Redis Stream vltd:telemetry:stream
                            let _: () = redis.xadd(TELEMETRY_STREAM, "*", &[("payload", json_payload)]).await?;
                            let _ = writer.write_all(b"$ACK,OK#\n").await;
                        }
                    }
                    None => break, // Connection closed by client
                }
            }
        }
    }

    revocation_handle.abort();
    Ok(())
}

fn parse_imei_from_handshake(line: &str) -> Option<String> {
    // Format: $LOGIN,<IMEI>,...#
    let trimmed = line.trim().trim_start_matches('$').trim_end_matches('#');
    let parts: Vec<&str> = trimmed.split(',').collect();
    if parts.len() >= 2 && parts[1].len() == 15 {
        Some(parts[1].to_string())
    } else {
        None
    }
}

fn parse_telemetry_packet(imei: &str, raw_line: &str) -> Option<TelemetryPacket> {
    // Example: $GPS,28.6139,77.2090,45.2,180.0,1,12.6,14#
    let trimmed = raw_line.trim().trim_start_matches('$').trim_end_matches('#');
    let parts: Vec<&str> = trimmed.split(',').collect();

    if parts.len() >= 8 && parts[0] == "GPS" {
        let lat = parts[1].parse::<f64>().ok()?;
        let lon = parts[2].parse::<f64>().ok()?;
        let speed = parts[3].parse::<f64>().ok();
        let heading = parts[4].parse::<f64>().ok();
        let ignition = parts[5] == "1";
        let battery = parts[6].parse::<f64>().ok();
        let sat_count = parts[7].parse::<u32>().ok();

        let now = chrono::Utc::now().to_rfc3339();

        Some(TelemetryPacket {
            schema_version: "1.0".to_string(),
            event_id: format!("evt_rust_{}", chrono::Utc::now().timestamp_millis()),
            imei: imei.to_string(),
            event_time: now.clone(),
            received_time: now,
            coordinates: Coordinates {
                latitude: lat,
                longitude: lon,
                altitude: Some(215.0),
            },
            metrics: Metrics {
                speed_kph: speed,
                heading_deg: heading,
                ignition: Some(ignition),
                battery_voltage: battery,
                satellite_count: sat_count,
                gsm_signal_dbm: Some(-74),
            },
            metadata: Metadata {
                protocol: "AIS140_TCP_RUST".to_string(),
                firmware: "v3.1.0".to_string(),
            },
        })
    } else {
        None
    }
}
