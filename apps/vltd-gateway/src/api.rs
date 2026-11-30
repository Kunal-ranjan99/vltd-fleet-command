use crate::storage::StorageManager;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tower_http::cors::{Any, CorsLayer};

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub uptime_seconds: u64,
    pub total_packets_ingested: u64,
    pub active_tcp_connections: usize,
    pub redis_connected: bool,
    pub influx_enabled: bool,
}

#[derive(Serialize)]
pub struct DevicesListResponse {
    pub count: usize,
    pub devices: Vec<String>,
}

#[derive(Deserialize)]
pub struct DevicesLatestQuery {
    pub imei: Option<String>,
}

#[derive(Serialize)]
pub struct DeviceDetailResponse {
    pub imei: String,
    pub latest_packet: Option<String>,
    pub last_seen: Option<String>,
    pub registered_packet_types: Vec<String>,
    pub packets_by_type: HashMap<String, String>,
    pub telemetry: Option<serde_json::Value>,
}

#[derive(Deserialize)]
pub struct HistoryQuery {
    pub packet_type: Option<String>,
    pub limit: Option<usize>,
}

pub fn create_router(storage: Arc<StorageManager>) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/health", get(health_handler))
        .route("/stats", get(stats_handler))
        .route("/recent-packets", get(recent_packets_handler))
        .route("/inject-packet", post(inject_packet_handler))
        .route("/devices", get(devices_list_handler))
        .route("/devices/latest", get(devices_latest_handler))
        .route("/devices/:imei", get(device_detail_handler))
        .route("/devices/:imei/:packet_type", get(device_packet_type_handler))
        .route("/devices/:imei/history", get(device_history_handler))
        .route("/influx/history", get(influx_history_handler))
        .layer(cors)
        .with_state(storage)
}

async fn health_handler(State(storage): State<Arc<StorageManager>>) -> impl IntoResponse {
    let uptime = storage.start_time.elapsed().as_secs();
    let packets = storage.packets_ingested.load(Ordering::Relaxed);
    let active_conns = storage.active_connections.load(Ordering::Relaxed);
    let redis_connected = storage.get_redis_conn().await.is_ok();

    Json(HealthResponse {
        status: "ok",
        uptime_seconds: uptime,
        total_packets_ingested: packets,
        active_tcp_connections: active_conns,
        redis_connected,
        influx_enabled: true,
    })
}

async fn stats_handler(State(storage): State<Arc<StorageManager>>) -> impl IntoResponse {
    let uptime = storage.start_time.elapsed().as_secs().max(1);
    let packets = storage.packets_ingested.load(Ordering::Relaxed);
    let rate_per_sec = (packets as f64) / (uptime as f64);
    let active_conns = storage.active_connections.load(Ordering::Relaxed);

    let active_count: usize = match storage.get_redis_conn().await {
        Ok(mut con) => con.scard::<_, usize>("devices:active").await.unwrap_or(0),
        Err(_) => 0,
    };

    Json(serde_json::json!({
        "status": "healthy",
        "uptime_seconds": uptime,
        "total_packets_ingested": packets,
        "packets_per_second": (rate_per_sec * 100.0).round() / 100.0,
        "active_tcp_connections": active_conns,
        "active_devices_tracked": active_count,
    }))
}

async fn devices_list_handler(State(storage): State<Arc<StorageManager>>) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis connection error: {}", e) })),
            )
                .into_response()
        }
    };

    let devices: Vec<String> = con.smembers("devices:active").await.unwrap_or_default();
    let count = devices.len();

    Json(DevicesListResponse { count, devices }).into_response()
}

async fn devices_latest_handler(
    State(storage): State<Arc<StorageManager>>,
    Query(query): Query<DevicesLatestQuery>,
) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis error: {}", e) })),
            )
                .into_response()
        }
    };

    let imeis: Vec<String> = if let Some(imei_param) = query.imei {
        imei_param
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect()
    } else {
        let all: Vec<String> = con.smembers("devices:active").await.unwrap_or_default();
        all.into_iter().take(100).collect()
    };

    let mut result = HashMap::new();

    for imei in imeis {
        let latest_raw: Option<String> = con.get(format!("packet:latest:{}", imei)).await.ok();
        let telemetry_raw: Option<String> = con.get(format!("telemetry:latest:{}", imei)).await.ok();
        let packet_types: Vec<String> = con
            .smembers(format!("device:{}:packet_types", imei))
            .await
            .unwrap_or_default();
        let last_seen: Option<String> = con.get(format!("device:{}:last_seen", imei)).await.ok();

        let telemetry_json: Option<serde_json::Value> = telemetry_raw
            .and_then(|t| serde_json::from_str(&t).ok());

        result.insert(
            imei,
            serde_json::json!({
                "latest_raw": latest_raw,
                "telemetry": telemetry_json,
                "packet_types": packet_types,
                "last_seen": last_seen,
            }),
        );
    }

    Json(result).into_response()
}

async fn device_detail_handler(
    State(storage): State<Arc<StorageManager>>,
    Path(imei): Path<String>,
) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis error: {}", e) })),
            )
                .into_response()
        }
    };

    let latest_raw: Option<String> = con.get(format!("packet:latest:{}", imei)).await.ok();
    let last_seen: Option<String> = con.get(format!("device:{}:last_seen", imei)).await.ok();
    let packet_types: Vec<String> = con
        .smembers(format!("device:{}:packet_types", imei))
        .await
        .unwrap_or_default();

    let mut packets_by_type = HashMap::new();
    for pt in &packet_types {
        let key = format!("packet:{}:{}", pt.to_lowercase(), imei);
        if let Ok(Some(raw)) = con.get::<_, Option<String>>(&key).await {
            packets_by_type.insert(pt.clone(), raw);
        }
    }

    let telemetry_raw: Option<String> = con.get(format!("telemetry:latest:{}", imei)).await.ok();
    let telemetry: Option<serde_json::Value> = telemetry_raw
        .and_then(|t| serde_json::from_str(&t).ok());

    Json(DeviceDetailResponse {
        imei,
        latest_packet: latest_raw,
        last_seen,
        registered_packet_types: packet_types,
        packets_by_type,
        telemetry,
    })
    .into_response()
}

async fn device_packet_type_handler(
    State(storage): State<Arc<StorageManager>>,
    Path((imei, packet_type)): Path<(String, String)>,
) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis error: {}", e) })),
            )
                .into_response()
        }
    };

    let key = if packet_type.to_lowercase() == "latest" {
        format!("packet:latest:{}", imei)
    } else {
        format!("packet:{}:{}", packet_type.to_lowercase(), imei)
    };

    let packet: Option<String> = con.get(&key).await.ok().flatten();

    match packet {
        Some(raw) => Json(serde_json::json!({
            "imei": imei,
            "packet_type": packet_type.to_uppercase(),
            "packet": raw,
        }))
        .into_response(),
        None => (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": format!("No packet found for IMEI {} with type {}", imei, packet_type)
            })),
        )
            .into_response(),
    }
}

async fn device_history_handler(
    State(storage): State<Arc<StorageManager>>,
    Path(imei): Path<String>,
    Query(query): Query<HistoryQuery>,
) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis error: {}", e) })),
            )
                .into_response()
        }
    };

    let ptype = query.packet_type.unwrap_or_else(|| "latest".to_string()).to_lowercase();
    let limit = query.limit.unwrap_or(50).min(500);

    let key = format!("history:{}:{}", ptype, imei);
    let items: Vec<String> = con.lrange(&key, 0, (limit as isize) - 1).await.unwrap_or_default();

    Json(serde_json::json!({
        "imei": imei,
        "packet_type": ptype.to_uppercase(),
        "count": items.len(),
        "packets": items,
    }))
    .into_response()
}

async fn influx_history_handler(
    State(storage): State<Arc<StorageManager>>,
    Query(params): Query<HashMap<String, String>>,
) -> impl IntoResponse {
    let imei = match params.get("imei") {
        Some(i) => i,
        None => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Query param 'imei' is required" })),
            )
                .into_response()
        }
    };

    // If Influx is disabled or fails, query Redis history as fallback
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Storage error: {}", e) })),
            )
                .into_response()
        }
    };

    let redis_history: Vec<String> = con
        .lrange(format!("history:latest:{}", imei), 0, 49)
        .await
        .unwrap_or_default();

    Json(serde_json::json!({
        "source": "redis_cached",
        "imei": imei,
        "count": redis_history.len(),
        "records": redis_history,
    }))
    .into_response()
}

#[derive(Deserialize)]
pub struct InjectPacketRequest {
    pub raw: String,
    pub remote_addr: Option<String>,
}

async fn recent_packets_handler(State(storage): State<Arc<StorageManager>>) -> impl IntoResponse {
    let mut con = match storage.get_redis_conn().await {
        Ok(c) => c,
        Err(e) => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(serde_json::json!({ "error": format!("Redis error: {}", e), "packets": [] })),
            )
                .into_response();
        }
    };

    let raw_list: Vec<String> = con.lrange("vltd:recent_tcp_packets", 0, 9).await.unwrap_or_default();
    let records: Vec<serde_json::Value> = raw_list
        .into_iter()
        .filter_map(|s| serde_json::from_str(&s).ok())
        .collect();

    Json(serde_json::json!({
        "count": records.len(),
        "limit": 10,
        "packets": records,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
    .into_response()
}

async fn inject_packet_handler(
    State(storage): State<Arc<StorageManager>>,
    Json(payload): Json<InjectPacketRequest>,
) -> impl IntoResponse {
    let remote = payload.remote_addr.unwrap_or_else(|| "127.0.0.1:INJECTED".to_string());
    if let Some(parsed) = crate::parser::parse_packet(&payload.raw) {
        let _ = storage.store_packet(&parsed, &remote).await;
        Json(serde_json::json!({
            "status": "success",
            "message": "Packet parsed and stored in rolling stream",
            "packet": parsed,
        }))
        .into_response()
    } else {
        let found_imei = crate::parser::extract_any_imei(&payload.raw);
        storage.record_raw_unparsed(&payload.raw, &remote, found_imei).await;
        Json(serde_json::json!({
            "status": "recorded_raw",
            "message": "Packet not standard AIS-140, recorded as raw frame",
            "raw": payload.raw,
        }))
        .into_response()
    }
}
