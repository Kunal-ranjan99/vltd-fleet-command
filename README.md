# FleetCommand — Enterprise GPS/VLTD Cloud Platform

An enterprise cloud platform for managing GPS/VLTD device inventory, regulatory compliance whitelisting (AIS-140), customer fleet CRM, eSIM subscription lifecycles, decoupled recharge billing, and high-frequency live tracking.

Designed with a high-performance **Modular Monolith** architecture, pure CSS semantic components (**daisyUI + Tailwind CSS**), **Leaflet WebGL** hardware-accelerated mapping, **PostgreSQL 16** authoritative database, **Redis 7** exact whitelist set, and **Rust TCP** server integration.

---

## ⚡ 1-Click Ubuntu Server Deployment

To deploy the entire production stack (Angular 19, NestJS API, PostgreSQL 16, Redis 7, InfluxDB v2, Rust AIS-140 Gateway, and Nginx reverse proxy) onto a clean Ubuntu server (AWS EC2, DigitalOcean, Hetzner, etc.):

```bash
git clone <YOUR_GIT_REPO_URL> vltd-fleet-command
cd vltd-fleet-command
sudo bash install.sh
```

For complete instructions, cloud firewall ports, and SSL configuration, see the [Ubuntu Server Deployment Guide](docs/UBUNTU_DEPLOYMENT_GUIDE.md).

---

## 1. System Architecture

```
                                Browser Client
             (Angular 19 + daisyUI + Tailwind CSS + Leaflet WebGL)
                                      |
                     HTTPS (REST API) | WSS (Socket.IO)
                                      v
                             NestJS API Gateway
                                (Port 3000)
                                      |
                 +--------------------+--------------------+
                 |                                         |
                 v                                         v
           PostgreSQL 16                                Redis 7
       (Authoritative Data)                      (Operational Projection)
    - 30+ Normalized Tables                 - Exact Set: `vltd:active_imeis`
    - Transactional Outbox                  - Stream: `vltd:telemetry:stream`
    - Telemetry History                     - Pub/Sub & BullMQ Queues
                 ^                                         ^
                 |                                         |
                 +--------------------+--------------------+
                                      |
                              BullMQ Worker
                       - Telemetry Stream Ingestion
                       - Transactional Outbox Sync
                       - Asia/Kolkata Expiry Classifier
                                      ^
                                      |
                +---------------------+---------------------+
                |                                           |
                v                                           v
       Rust TCP Server                              Telemetry Simulator
    - SISMEMBER vltd:active_imeis               - 1,000+ realistic devices
    - Rejection on revocation                   - Real-time highway routes
    - Publishes to Redis Stream                 - Mock eSIM Telecom Server (Port 3001)
```

---

## 2. Key Features & Business Rules Enforced

### 2.1 Hardware Inventory & Identification
* **15-digit Luhn IMEI**: Strictly validates 15 numeric digits using Luhn algorithm (mod 10).
* **Leading Zero Preservation**: IMEIs and serial numbers are stored and transmitted as strings to preserve all leading zeros.
* **Identifier Correction Workflow**: Modifying an IMEI or hardware serial post-activation requires an elevated audit reason written to `DeviceCorrection`.
* **Bulk Inwarding**: CSV import with row-level format checks, duplicate detection against DB and intra-file, returning an error report.
* **Safe CSV Export**: Formula-injection sanitized (prepends `'` to any field starting with `=`, `+`, `-`, `@`).

### 2.2 5-Step Resumable Whitelisting Stepper
* **Step 1 — Device Identity**: Select inventory hardware or register new. Dependent dropdowns for OEM → Model → Vendor Registration (AIS-140 Cert ID).
* **Step 2 — eSIM Mapping**: Map compatible provider, ICCID, MSISDN, and recharge plan.
* **Step 3 — Customer & Vehicle**: Assign to fleet owner and vehicle plate number (e.g. `MH12RN4582`).
* **Step 4 — Jurisdiction**: Select state and department (RTO / Police / Mining).
* **Step 5 — Review & Submit**: Idempotent atomic commit.
* **Redis Operational Projection**: On approval, the transactional outbox immediately executes `SADD vltd:active_imeis <IMEI>`. Drafts never enter Redis.

### 2.3 Rust TCP Server Integration & Handshake
* **Exact Set**: Handshake executes `SISMEMBER vltd:active_imeis <IMEI>`.
* **Fail-Closed Policy**: If Redis is unreachable, new device admissions are rejected.
* **Socket Revocation**: Active TCP connections check Redis set every 30 seconds; if removed, the socket is gracefully terminated.

### 2.4 High-Performance Master Tracker
* **Hardware-Accelerated WebGL**: Renders dense fleets (including 10,000 devices) using Leaflet canvas markers without DOM overhead.
* **Live Telemetry Stream**: Consumes from Redis Stream `vltd:telemetry:stream` with consumer groups and out-of-order packet protection.
* **Features**: Follow-vehicle mode, historical breadcrumb track playback, connectivity filtering (Online, Stale, Offline, Never Seen).
* **Built-in Benchmark**: Integrated 10k point test with real-time FPS counter.

### 2.5 eSIM Expiry Center & WhatsApp Reminders
* **Asia/Kolkata Boundaries**: Categorizes subscriptions into `Expired`, `Expiring Today`, `Within 7 Days`, `Within 15 Days`, and `Active Beyond`.
* **WhatsApp Click-to-Chat**: Generates official `https://wa.me/<number>?text=...` link with customer name, vehicle/masked IMEI, and renewal amount.
* **Share Audit**: Tracks "share opened" separately from delivery.

### 2.6 Decoupled Financials & Recharge Fulfillment
* **Strict Invariance**: A recorded payment alone does NOT extend validity. Service payment never extends validity.
* **Recharge Orders**: Stored in minor currency units (paise). Tracks provider OTA activation status (`REQUESTED`, `PENDING_PROVIDER`, `SUCCESSFUL`, `FAILED`).
* **Provider OTA Activation**: Subscription validity is extended **only** upon confirmed provider OTA response. Supports idempotent retries and failure simulation.

---

## 3. Directory Layout

```
vltd-fleet-command/
|-- apps/
|   |-- frontend/           # Angular 19 + daisyUI + Tailwind CSS + Leaflet
|   |-- api/                # NestJS 10 REST API + Socket.IO WebSocket Gateway + Prisma
|   |-- worker/             # Background BullMQ worker for stream ingest & outbox
|   |-- simulator/          # Telemetry stream generator (1,000+ vehicles) & Mock Telecom API
|   `-- rust-integration/  # Rust TCP Server reference implementation & contract tests
|-- packages/
|   `-- shared/             # Luhn algorithm, schemas, timezone helpers, contracts
|-- docs/
|   |-- RUST_INTEGRATION.md # Complete Rust TCP & Redis whitelist specification
|   `-- API_CONTRACTS.md    # REST endpoints and WebSocket protocols
|-- docker-compose.yml      # PostgreSQL 16 & Redis 7 container definition
`-- README.md
```

---

## 4. Quick Start Guide

### Prerequisites
* Node.js v18+ or v20+
* Docker & Docker Compose
* Yarn or npm

### Step 1: Start Database & Cache Containers
```powershell
cd C:\Users\hp\.gemini\antigravity\scratch\vltd-fleet-command
docker compose up -d
```
* PostgreSQL running on `localhost:5433` (db: `vltd_fleet`, user: `postgres`, password: `postgrespassword`)
* Redis running on `localhost:6379`

### Step 2: Seed the Authoritative Database (1,000 Devices)
```powershell
cd apps/api
npx prisma db push
npx ts-node src/prisma/seed.ts
npx ts-node src/prisma/sync-redis.ts
```

### Step 3: Start the Backend API & WebSocket Gateway
```powershell
cd apps/api
npm run start:dev
# API running on http://localhost:3000/api
# WebSocket Gateway on ws://localhost:3000/telemetry
```

### Step 4: Start Telemetry & Mock Provider Simulator
```powershell
cd apps/simulator
npm start
# Mock Telecom Provider on http://localhost:3001
# Real-time GPS packets streaming to Redis Stream 'vltd:telemetry:stream'
```

### Step 5: Start the Angular Frontend
```powershell
cd apps/frontend
npm start
# Navigate to http://localhost:4200
```

---

## 5. Credentials & Default Configuration

| Parameter | Default Value |
|---|---|
| **Super Admin Login** | `admin@fleetcommand.in` |
| **Password** | `Admin@12345` |
| **Operating Company** | FleetCommand India Pvt Ltd |
| **Timezone** | `Asia/Kolkata` (IST, UTC+05:30) |
| **Currency** | `INR` (₹) |
| **Reminder Window** | `15` Calendar Days |
| **Redis Whitelist Set** | `vltd:active_imeis` |
| **Telemetry Stream** | `vltd:telemetry:stream` |
