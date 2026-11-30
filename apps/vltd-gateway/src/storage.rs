use crate::parser::ParsedPacket;
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tracing::{debug, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpPacketRecord {
    pub id: String,
    pub timestamp: String,
    pub remote_addr: String,
    pub imei: String,
    pub vehicle_reg_no: Option<String>,
    pub header: String,
    pub packet_type: String,
    pub vendor_id: Option<String>,
    pub firmware_version: Option<String>,
    pub raw: String,
    pub speed_kph: Option<f64>,
    pub latitude: Option<f64>,
    pub latitude_dir: Option<char>,
    pub longitude: Option<f64>,
    pub longitude_dir: Option<char>,
    pub heading_deg: Option<f64>,
    pub altitude: Option<f64>,
    pub satellite_count: Option<u32>,
    pub pdop: Option<f64>,
    pub hdop: Option<f64>,
    pub network_operator: Option<String>,
    pub ignition: Option<bool>,
    pub main_power_status: Option<bool>,
    pub main_input_voltage: Option<f64>,
    pub battery_voltage: Option<f64>,
    pub emergency_status: Option<bool>,
    pub tamper_alert: Option<char>,
    pub gsm_signal_strength: Option<u32>,
    pub mcc: Option<String>,
    pub mnc: Option<String>,
    pub lac: Option<String>,
    pub cell_id: Option<String>,
    pub frame_number: Option<String>,
    pub packet_status_str: Option<String>,
    pub valid: bool,
}

/// RAII Guard that automatically tracks and decrements live open TCP sockets upon drop
pub struct ConnectionGuard {
    active_connections: Arc<AtomicUsize>,
}

impl ConnectionGuard {
    pub fn new(active_connections: Arc<AtomicUsize>) -> Self {
        active_connections.fetch_add(1, Ordering::SeqCst);
        Self { active_connections }
    }
}

impl Drop for ConnectionGuard {
    fn drop(&mut self) {
        self.active_connections.fetch_sub(1, Ordering::SeqCst);
    }
}

pub struct StorageManager {
    redis_client: redis::Client,
    influx_client: reqwest::Client,
    influx_url: String,
    influx_token: String,
    influx_org: String,
    influx_bucket: String,
    influx_enabled: bool,
    pub packets_ingested: Arc<AtomicU64>,
    pub active_connections: Arc<AtomicUsize>,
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
            active_connections: Arc::new(AtomicUsize::new(0)),
            start_time: std::time::Instant::now(),
        })
    }

    pub async fn get_redis_conn(&self) -> Result<redis::aio::MultiplexedConnection, redis::RedisError> {
        self.redis_client.get_multiplexed_async_connection().await
    }

    /// Records into the rolling 10-record in-memory buffer (Zero disk logging)
    pub async fn record_recent_packet(&self, record: &TcpPacketRecord) {
        if let Ok(mut con) = self.get_redis_conn().await {
            if let Ok(json_str) = serde_json::to_string(record) {
                let _: Result<(), _> = con.lpush("vltd:recent_tcp_packets", json_str).await;
                // Strictly cap to 10 records so Redis memory and disk logs never grow!
                let _: Result<(), _> = con.ltrim("vltd:recent_tcp_packets", 0, 9).await;
            }
        }
    }

    /// Records an unrecognized or raw TCP packet into rolling stream and staging queue
    pub async fn record_raw_unparsed(&self, raw: &str, remote_addr: &str, found_imei: Option<String>) {
        let now_millis = chrono::Utc::now().timestamp_millis();
        let imei_str = found_imei.clone().unwrap_or_else(|| "UNKNOWN".to_string());
        let record = TcpPacketRecord {
            id: format!("pkt_{}", now_millis),
            timestamp: chrono::Utc::now().to_rfc3339(),
            remote_addr: remote_addr.to_string(),
            imei: imei_str.clone(),
            vehicle_reg_no: None,
            header: "RAW".to_string(),
            packet_type: "RAW".to_string(),
            vendor_id: None,
            firmware_version: None,
            raw: raw.to_string(),
            speed_kph: None,
            latitude: None,
            latitude_dir: None,
            longitude: None,
            longitude_dir: None,
            heading_deg: None,
            altitude: None,
            satellite_count: None,
            pdop: None,
            hdop: None,
            network_operator: None,
            ignition: None,
            main_power_status: None,
            main_input_voltage: None,
            battery_voltage: None,
            emergency_status: None,
            tamper_alert: None,
            gsm_signal_strength: None,
            mcc: None,
            mnc: None,
            lac: None,
            cell_id: None,
            frame_number: None,
            packet_status_str: None,
            valid: found_imei.is_some(),
        };
        self.record_recent_packet(&record).await;

        // If an IMEI was found, register into Staging Queue in Redis
        if let Some(ref imei) = found_imei {
            if let Ok(mut con) = self.get_redis_conn().await {
                let latest_key = format!("packet:latest:{}", imei);
                let _: Result<(), _> = con.set(&latest_key, raw).await;
                let _: Result<(), _> = con.sadd("devices:active", imei).await;
                let last_seen_key = format!("device:{}:last_seen", imei);
                let _: Result<(), _> = con.set(&last_seen_key, &chrono::Utc::now().to_rfc3339()).await;
                let packet_types_key = format!("device:{}:packet_types", imei);
                let _: Result<(), _> = con.sadd(&packet_types_key, "RAW").await;
                let _: Result<(), _> = con.publish("vltd:packet:stream", raw).await;
            }
        }
    }

    /// Process and store incoming packet packet-wise in Redis & stream to InfluxDB
    pub async fn store_packet(&self, packet: &ParsedPacket, remote_addr: &str) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        self.packets_ingested.fetch_add(1, Ordering::Relaxed);

        let type_lower = packet.packet_type.to_lowercase();
        let imei = &packet.imei;
        let raw = &packet.raw;

        // 1. Record into recent 10-packet rolling stream with full fidelity
        let now_millis = chrono::Utc::now().timestamp_millis();
        let record = TcpPacketRecord {
            id: format!("pkt_{}", now_millis),
            timestamp: chrono::Utc::now().to_rfc3339(),
            remote_addr: remote_addr.to_string(),
            imei: packet.imei.clone(),
            vehicle_reg_no: packet.vehicle_reg_no.clone(),
            header: packet.header.clone(),
            packet_type: packet.packet_type.clone(),
            vendor_id: packet.vendor_id.clone(),
            firmware_version: packet.firmware_version.clone(),
            raw: packet.raw.clone(),
            speed_kph: packet.speed_kph,
            latitude: packet.latitude,
            latitude_dir: packet.latitude_dir,
            longitude: packet.longitude,
            longitude_dir: packet.longitude_dir,
            heading_deg: packet.heading_deg,
            altitude: packet.altitude,
            satellite_count: packet.satellite_count,
            pdop: packet.pdop,
            hdop: packet.hdop,
            network_operator: packet.network_operator.clone(),
            ignition: packet.ignition,
            main_power_status: packet.main_power_status,
            main_input_voltage: packet.main_input_voltage,
            battery_voltage: packet.battery_voltage,
            emergency_status: packet.emergency_status,
            tamper_alert: packet.tamper_alert,
            gsm_signal_strength: packet.gsm_signal_strength,
            mcc: packet.mcc.clone(),
            mnc: packet.mnc.clone(),
            lac: packet.lac.clone(),
            cell_id: packet.cell_id.clone(),
            frame_number: packet.frame_number.clone(),
            packet_status_str: packet.packet_status_str.clone(),
            valid: true,
        };
        self.record_recent_packet(&record).await;

        // 2. Redis Persistence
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

            // G. Vehicle Registration lookup mapping (e.g. BR24GA1732 -> IMEI)
            if let Some(ref reg) = packet.vehicle_reg_no {
                let clean_reg = reg.trim().to_uppercase();
                if !clean_reg.is_empty() {
                    let reg_key = format!("vehicle:reg_to_imei:{}", clean_reg);
                    let _: Result<(), _> = con.set(&reg_key, imei).await;
                }
            }

            // H. Packet-wise history list (strictly capped to 10 items to prevent log growth)
            let history_type_key = format!("history:{}:{}", type_lower, imei);
            let _: Result<(), _> = con.lpush(&history_type_key, raw).await;
            let _: Result<(), _> = con.ltrim(&history_type_key, 0, 9).await;

            // I. Overall history list (strictly capped to 10 items to prevent log growth)
            let history_latest_key = format!("history:latest:{}", imei);
            let _: Result<(), _> = con.lpush(&history_latest_key, raw).await;
            let _: Result<(), _> = con.ltrim(&history_latest_key, 0, 9).await;

            // J. Parsed Telemetry JSON state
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

        // 3. InfluxDB v2 Line Protocol Streaming (Non-blocking, failure tolerant)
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
    if let Some(mv) = packet.main_input_voltage {
        fields.push(format!("main_voltage={}", mv));
    }
    if let Some(alt) = packet.altitude {
        fields.push(format!("altitude={}", alt));
    }
    if let Some(sat) = packet.satellite_count {
        fields.push(format!("satellites={}i", sat));
    }
    if let Some(gsm) = packet.gsm_signal_strength {
        fields.push(format!("gsm_signal={}i", gsm));
    }

    format!(
        "vltd_packet,imei={},type={} {} {}",
        packet.imei,
        packet.packet_type,
        fields.join(","),
        now_nanos
    )
}
