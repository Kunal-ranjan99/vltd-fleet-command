use crate::parser::ParsedPacket;
use redis::AsyncCommands;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tracing::{debug, warn};

pub struct StorageManager {
    redis_client: redis::Client,
    influx_client: reqwest::Client,
    influx_url: String,
    influx_token: String,
    influx_org: String,
    influx_bucket: String,
    influx_enabled: bool,
    pub packets_ingested: Arc<AtomicU64>,
    pub start_time: std::time::Instant,
}

impl StorageManager {
    pub fn new(
        redis_url: &str,
        influx_url: &str,
        influx_token: &str,
        influx_org: &str,
        influx_bucket: &str,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let redis_client = redis::Client::open(redis_url)?;
        let influx_client = reqwest::Client::builder()
            .timeout(Duration::from_millis(1500))
            .build()?;

        let influx_enabled = !influx_token.is_empty() && !influx_bucket.is_empty();

        Ok(Self {
            redis_client,
            influx_client,
            influx_url: influx_url.trim_end_matches('/').to_string(),
            influx_token: influx_token.to_string(),
            influx_org: influx_org.to_string(),
            influx_bucket: influx_bucket.to_string(),
            influx_enabled,
            packets_ingested: Arc::new(AtomicU64::new(0)),
            start_time: std::time::Instant::now(),
        })
    }

    pub async fn get_redis_conn(&self) -> Result<redis::aio::MultiplexedConnection, redis::RedisError> {
        self.redis_client.get_multiplexed_async_connection().await
    }

    /// Process and store incoming packet packet-wise in Redis & stream to InfluxDB
    pub async fn store_packet(&self, packet: &ParsedPacket) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        self.packets_ingested.fetch_add(1, Ordering::Relaxed);

        let type_lower = packet.packet_type.to_lowercase();
        let imei = &packet.imei;
        let raw = &packet.raw;

        // 1. Redis Persistence
        if let Ok(mut con) = self.get_redis_conn().await {
            // A. Packet-wise latest packet
            let packet_type_key = format!("packet:{}:{}", type_lower, imei);
            let _: Result<(), _> = con.set(&packet_type_key, raw).await;

            // B. Overall latest packet for IMEI
            let latest_key = format!("packet:latest:{}", imei);
            let _: Result<(), _> = con.set(&latest_key, raw).await;

            // C. Backward-compatible alias for PVT packets
            if type_lower == "pvt" {
                let pvt_key = format!("packet:pvt:{}", imei);
                let _: Result<(), _> = con.set(&pvt_key, raw).await;
            }

            // D. Add to active devices set
            let _: Result<(), _> = con.sadd("devices:active", imei).await;

            // E. Add packet type to device's registered packet types set
            let packet_types_key = format!("device:{}:packet_types", imei);
            let _: Result<(), _> = con.sadd(&packet_types_key, &packet.packet_type).await;

            // F. Store last seen timestamp
            let last_seen_key = format!("device:{}:last_seen", imei);
            let _: Result<(), _> = con.set(&last_seen_key, &packet.timestamp_iso).await;

            // G. Packet-wise history list (capped to 500 items)
            let history_type_key = format!("history:{}:{}", type_lower, imei);
            let _: Result<(), _> = con.lpush(&history_type_key, raw).await;
            let _: Result<(), _> = con.ltrim(&history_type_key, 0, 499).await;

            // H. Overall history list
            let history_latest_key = format!("history:latest:{}", imei);
            let _: Result<(), _> = con.lpush(&history_latest_key, raw).await;
            let _: Result<(), _> = con.ltrim(&history_latest_key, 0, 499).await;

            // I. Parsed Telemetry JSON state
            if let Ok(telemetry_json) = serde_json::to_string(packet) {
                let telemetry_key = format!("telemetry:latest:{}", imei);
                let _: Result<(), _> = con.set(&telemetry_key, &telemetry_json).await;

                // Also publish to Redis Stream for downstream workers
                let _: Result<(), _> = con
                    .xadd("vltd:telemetry:stream", "*", &[("payload", &telemetry_json)])
                    .await;

                // Redis pub/sub for real-time WebSockets
                let _: Result<(), _> = con.publish("vltd:packet:stream", raw).await;
                let _: Result<(), _> = con.publish("vltd:telemetry:live", &telemetry_json).await;
            }
        } else {
            warn!("Failed to obtain Redis connection for packet storage");
        }

        // 2. InfluxDB v2 Line Protocol Streaming (Non-blocking, failure tolerant)
        if self.influx_enabled {
            let influx_client = self.influx_client.clone();
            let influx_url = self.influx_url.clone();
            let token = self.influx_token.clone();
            let org = self.influx_org.clone();
            let bucket = self.influx_bucket.clone();
            let line_protocol = format_influx_line(packet);

            tokio::spawn(async move {
                let write_url = format!("{}/api/v2/write?org={}&bucket={}&precision=ns", influx_url, org, bucket);
                match influx_client
                    .post(&write_url)
                    .header("Authorization", format!("Token {}", token))
                    .header("Content-Type", "text/plain; charset=utf-8")
                    .body(line_protocol)
                    .send()
                    .await
                {
                    Ok(resp) => {
                        if !resp.status().is_success() {
                            let status = resp.status();
                            let text = resp.text().await.unwrap_or_default();
                            debug!("InfluxDB write status {}: {}", status, text);
                        }
                    }
                    Err(e) => {
                        debug!("InfluxDB offline or write failed (gracefully ignored): {}", e);
                    }
                }
            });
        }

        Ok(())
    }
}

/// Formats a ParsedPacket into InfluxDB Line Protocol
fn format_influx_line(packet: &ParsedPacket) -> String {
    let now_nanos = chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0);
    let escaped_raw = packet
        .raw
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', " ")
        .replace('\r', "");

    let mut fields = vec![format!("raw=\"{}\"", escaped_raw)];

    if let Some(lat) = packet.latitude {
        fields.push(format!("latitude={}", lat));
    }
    if let Some(lon) = packet.longitude {
        fields.push(format!("longitude={}", lon));
    }
    if let Some(spd) = packet.speed_kph {
        fields.push(format!("speed={}", spd));
    }
    if let Some(hdg) = packet.heading_deg {
        fields.push(format!("heading={}", hdg));
    }
    if let Some(ign) = packet.ignition {
        fields.push(format!("ignition={}", if ign { "true" } else { "false" }));
    }
    if let Some(bat) = packet.battery_voltage {
        fields.push(format!("battery={}", bat));
    }

    format!(
        "vltd_packet,imei={},type={} {} {}",
        packet.imei,
        packet.packet_type,
        fields.join(","),
        now_nanos
    )
}
