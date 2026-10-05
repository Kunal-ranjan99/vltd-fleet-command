# Rust TCP Server Integration & Redis Whitelist Architecture

This document describes how the existing Rust TCP server integrates with the PostgreSQL authoritative database and the Redis operational projection.

---

## 1. Operational Whitelist Architecture

PostgreSQL is the authoritative business database. All device approvals, reviews, and status changes are recorded in PostgreSQL.

Redis serves as the high-throughput, low-latency **operational projection** used by the Rust TCP Server during hardware socket handshakes.

```
+--------------------+        Transactional        +--------------------+
|   PostgreSQL 16    | -------- Outbox --------->  |      Redis 7       |
|  (Authoritative)   |          (Worker)           |   (Operational)    |
+--------------------+                             +---------+----------+
                                                             |
                                               SISMEMBER     | XADD
                                           vltd:active_imeis | vltd:telemetry:stream
                                                             v
                                                   +--------------------+
                                                   |  Rust TCP Server   |
                                                   |    (AIS-140)       |
                                                   +--------------------+
```

### Redis Whitelist Key:
* **Key**: `vltd:active_imeis`
* **Data Type**: Redis Set (`O(1)` membership test)
* **Approval (Admission)**: `SADD vltd:active_imeis <IMEI>`
* **Revocation / Suspension**: `SREM vltd:active_imeis <IMEI>`
* **Admission Check**: `SISMEMBER vltd:active_imeis <IMEI>`

> [!IMPORTANT]
> **Why No Bloom Filter for Final Admission**:
> Bloom filters can return false positives, which would violate regulatory compliance by admitting unauthorized devices. The exact Redis Set provides deterministic, zero-false-positive authorization at sub-millisecond speeds.

---

## 2. Handshake Protocol & Admission Rules

1. **Login Packet**: Upon TCP socket connection, the AIS-140 device sends an identification packet:
   ```
   $LOGIN,<15_DIGIT_IMEI>,<PROTOCOL_VERSION>#
   ```
2. **Admission Verification**: The Rust server queries Redis:
   ```rust
   let is_admitted: bool = redis_conn.sismember("vltd:active_imeis", &imei).await.unwrap_or(false);
   ```
3. **Fail-Closed Policy**: If Redis is unreachable or returns `false`, the TCP server **immediately drops** the connection and transmits `$ERROR,UNAUTHORIZED#`.
4. **Admitted Handshake**: If `is_admitted == true`, the Rust server responds with `$ACK,LOGIN_SUCCESS#`.

---

## 3. Revocation Handling for Connected Sockets

A device whitelisted at login may be revoked or flagged faulty while its socket remains open.

The Rust server runs an asynchronous background timer for every active socket with an enforcement interval of **30 seconds**:
```rust
let mut interval = tokio::time::interval(Duration::from_secs(30));
loop {
    interval.tick().await;
    let still_active: bool = redis_checker.sismember("vltd:active_imeis", &imei).await.unwrap_or(false);
    if !still_active {
        warn!(imei = %imei, "Device revoked while connected. Terminating socket.");
        let _ = socket_writer.write_all(b"$ERROR,REVOKED#\n").await;
        break;
    }
}
```

---

## 4. Telemetry Stream Emission Contract

Once authenticated, parsed telemetry is published directly to the replayable Redis Stream `vltd:telemetry:stream`:

```rust
let json_payload = serde_json::to_string(&telemetry_packet)?;
let _: () = redis.xadd("vltd:telemetry:stream", "*", &[("payload", json_payload)]).await?;
```

The payload follows schema version `1.0` matching the TypeScript `@vltd/shared` contract:
```json
{
  "schemaVersion": "1.0",
  "eventId": "evt_rust_1727271800000",
  "imei": "860240000001017",
  "eventTime": "2026-09-25T13:30:00.000Z",
  "receivedTime": "2026-09-25T13:30:00.050Z",
  "coordinates": {
    "latitude": 28.613939,
    "longitude": 77.209021,
    "altitude": 216.5
  },
  "metrics": {
    "speedKph": 48.5,
    "headingDeg": 182.0,
    "ignition": true,
    "batteryVoltage": 12.6,
    "satelliteCount": 14,
    "gsmSignalDbm": -72
  },
  "metadata": {
    "protocol": "AIS140_TCP_RUST",
    "firmware": "v3.1.0"
  }
}
```
