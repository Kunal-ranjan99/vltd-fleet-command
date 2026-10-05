use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Coordinates {
    pub latitude: f64,
    pub longitude: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub altitude: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Metrics {
    #[serde(rename = "speedKph")]
    pub speed_kph: Option<f64>,
    #[serde(rename = "headingDeg")]
    pub heading_deg: Option<f64>,
    pub ignition: Option<bool>,
    #[serde(rename = "batteryVoltage")]
    pub battery_voltage: Option<f64>,
    #[serde(rename = "satelliteCount")]
    pub satellite_count: Option<u32>,
    #[serde(rename = "gsmSignalDbm")]
    pub gsm_signal_dbm: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Metadata {
    pub protocol: String,
    pub firmware: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetryPacket {
    #[serde(rename = "schemaVersion")]
    pub schema_version: String,
    #[serde(rename = "eventId")]
    pub event_id: String,
    pub imei: String,
    #[serde(rename = "eventTime")]
    pub event_time: String,
    #[serde(rename = "receivedTime")]
    pub received_time: String,
    pub coordinates: Coordinates,
    pub metrics: Metrics,
    pub metadata: Metadata,
}
