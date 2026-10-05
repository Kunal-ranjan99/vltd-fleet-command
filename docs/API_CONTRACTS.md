# FleetCommand API & WebSocket Protocol Reference

Base URL: `http://localhost:3000/api`
WebSocket Gateway: `ws://localhost:3000/telemetry`

---

## 1. Authentication & Security
All endpoints (except `POST /api/auth/login`) require a Bearer token in the `Authorization` header:
```http
Authorization: Bearer <JWT_TOKEN>
```

### Credentials (Demo Super Admin):
* **Email**: `admin@fleetcommand.in`
* **Password**: `Admin@12345`

---

## 2. Core Endpoints

### 2.1 Dashboard & KPIs
* `GET /api/dashboard/metrics`
  * Returns inventory counters, live connectivity statuses, expiry breakdown (Asia/Kolkata), collections in INR, and pending operational actions.

### 2.2 Device Inventory
* `GET /api/inventory/devices?page=1&limit=25&search=...&status=...`
  * Search by IMEI, serial, customer name, vehicle plate, or SIM MSISDN.
* `GET /api/inventory/devices/:id`
  * Full 360 device details, hardware history, corrections, and assignments.
* `POST /api/inventory/devices`
  * Register new hardware. Enforces 15-digit Luhn checksum.
* `PUT /api/inventory/devices/:id/correct`
  * Correction workflow for IMEI/Serial. Requires audit `reason`.
* `POST /api/inventory/devices/bulk-import`
  * Inward batch of devices from parsed CSV with duplicate detection.
* `GET /api/inventory/devices/export/csv`
  * Secure CSV export with formula injection prevention (`'` prepended to `=`, `+`, `-`, `@`).

### 2.3 Whitelisting Stepper
* `GET /api/whitelist/requests?status=...`
  * Fetch requests and review queue.
* `POST /api/whitelist/draft`
  * Save/update in-progress stepper state. Supports resumable drafts.
* `POST /api/whitelist/submit`
  * Atomically commit completed 5-step mapping. Emits transactional outbox event and projects to Redis Set `vltd:active_imeis`.
* `PUT /api/whitelist/revoke/:deviceId`
  * Revoke active device. Removes from Redis Set `SREM vltd:active_imeis <IMEI>`.
* `POST /api/whitelist/reconcile`
  * Synchronize and verify Redis set against PostgreSQL approved devices.

### 2.4 Customer CRM & Service Tickets
* `GET /api/customers?search=...`
  * List customers with vehicle and device counts.
* `GET /api/customers/:id`
  * Complete 360 customer profile: vehicles, devices, timeline, payments.
* `POST /api/customers/:id/vehicles`
  * Add vehicle plate and chassis details.
* `POST /api/customers/:id/timeline`
  * Log interaction note or status event.
* `GET /api/customers/tickets`
  * Field service and technician dispatch tickets.
* `POST /api/customers/tickets`
  * Create ticket linked to customer and device.
* `PUT /api/customers/tickets/:id`
  * Update ticket status (OPEN, IN_PROGRESS, RESOLVED, CLOSED).

### 2.5 Expiry Center & WhatsApp Reminders
* `GET /api/expiry/center?category=...`
  * Categorizes subscriptions: `EXPIRED`, `TODAY`, `WITHIN_7_DAYS`, `WITHIN_15_DAYS`, `ACTIVE_BEYOND`, `UNKNOWN`.
* `GET /api/expiry/whatsapp-preview/:deviceId`
  * Generates resolved `wa.me` URL with customer name, vehicle/masked IMEI, renewal amount, and support phone.
* `POST /api/expiry/whatsapp-share-log`
  * Records "share opened" audit event when user clicks WhatsApp link.

### 2.6 Decoupled Payments & Recharge Orders
* `GET /api/payments/receipts`
  * Financial cashbook ledger.
* `POST /api/payments/receipts`
  * Record payment.
  * **Strict Invariance**: A recorded payment alone does NOT extend validity. Service payment never extends validity.
* `POST /api/payments/receipts/:id/reverse`
  * Reverse payment with required audit reason.
* `GET /api/payments/recharge-orders`
  * Track decoupled fulfillment: `REQUESTED`, `PENDING_PROVIDER`, `SUCCESSFUL`, `FAILED`.
* `POST /api/payments/recharge-orders/:id/activate`
  * Trigger provider OTA activation. On confirmed success, extends subscription validity.

### 2.7 Telemetry & WebGL Map
* `GET /api/telemetry/latest`
  * Returns latest positions of all active devices.
* `GET /api/telemetry/track/:deviceId`
  * Returns historical route breadcrumbs for playback.
* `GET /api/telemetry/benchmark-10k`
  * Generates 10,000 simulated vehicle coordinates for testing 60fps WebGL rendering.

---

## 3. Real-Time WebSocket Gateway (`/telemetry`)
* **Transport**: WebSocket / Polling via Socket.IO.
* **Handshake Auth**: `auth: { token: "<JWT_TOKEN>" }`.
* **Events Emitted by Server**:
  * `telemetry_batch`: Array of coalesced vehicle positions for authorized organization.
  * `device_position`: Single vehicle update for follow-mode.
* **Events Sent by Client**:
  * `subscribe_device`: `{ imei: "..." }`.
  * `unsubscribe_device`: `{ imei: "..." }`.
