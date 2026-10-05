# FleetCommand AIS-140 Enterprise Platform — Ubuntu Server Deployment Guide

This guide details how to deploy the entire FleetCommand platform (Angular Frontend, NestJS API, PostgreSQL, Redis, InfluxDB, and Rust AIS-140 Ingestion Gateway) to a clean **Ubuntu 20.04 / 22.04 / 24.04 LTS** server (AWS EC2, DigitalOcean, Hetzner, Linode, or Bare Metal) using **Docker** and a **1-command installer**.

---

## 🚀 1. The 2-Minute Quick Start

On your clean Ubuntu server, open your terminal via SSH:

```bash
# 1. Clone the repository
git clone <YOUR_GIT_REPO_URL> vltd-fleet-command
cd vltd-fleet-command

# 2. Run the 1-click automated installer
sudo bash install.sh
```

### What `install.sh` Does Automatically:
1. Installs Docker Engine, Docker Compose v2, Git, Curl, JQ, and UFW firewall.
2. Generates secure random credentials in `.env` (PostgreSQL, InfluxDB, JWT Secret).
3. Configures UFW firewall allowing ports `22` (SSH), `80` (Web), `443` (HTTPS), and `5001` (GPS Ingestion).
4. Builds and launches all 6 Docker containers (`postgres`, `redis`, `influxdb`, `vltd-gateway`, `api`, `frontend`).
5. Synchronizes database tables via Prisma and auto-seeds the initial super admin account.
6. Prints the public URL and admin credentials.

---

## 🛡️ 2. Cloud Firewall & Inbound Ports (AWS Security Group)

Ensure the following inbound ports are open in your cloud provider's firewall (AWS Security Group / DigitalOcean Cloud Firewall):

| Port | Protocol | Source | Purpose |
| :--- | :--- | :--- | :--- |
| **80** | TCP | `0.0.0.0/0` | Web Dashboard (HTTP) & Let's Encrypt SSL Verification |
| **443** | TCP | `0.0.0.0/0` | Secure Web Dashboard (HTTPS) |
| **5001** | TCP | `0.0.0.0/0` | **AIS-140 GPS Tracker Hardware Stream** (MoRTH Protocol) |
| **22** | TCP | Your IP | SSH Remote Server Administration |

*(Note: Internal services like PostgreSQL `5432`, Redis `6379`, InfluxDB `8086`, and API `3000` run inside the Docker internal network and do NOT need to be exposed to the public internet).*

---

## 🏗️ 3. Architecture Overview

```
                      Internet
                         │
      ┌──────────────────┴──────────────────┐
      │ Port 80 / 443                       │ Port 5001 (TCP)
      ▼                                     ▼
┌─────────────────────────┐       ┌────────────────────────┐
│  Nginx Web Server       │       │  Rust VLTD Gateway     │
│  (Angular 19 SPA)       │       │  (Axum + Tokio Engine) │
└────────────┬────────────┘       └───────────┬────────────┘
             │                                │
             │ /api & /telemetry (WS)         │ Raw Telemetry
             ▼                                ▼
┌─────────────────────────┐       ┌────────────────────────┐
│  NestJS Enterprise API  │◄──────┤  Redis 7 Cache         │
│  (Port 3000)            │       │  (Pub/Sub & GeoJSON)   │
└────────────┬────────────┘       └───────────┬────────────┘
             │                                │
             ▼                                ▼
┌─────────────────────────┐       ┌────────────────────────┐
│  PostgreSQL 16          │       │  InfluxDB v2           │
│  (Inventory, CRM, TAC)  │       │  (Historical Waypoints)│
└─────────────────────────┘       └────────────────────────┘
```

---

## 🔒 4. Free HTTPS / SSL Setup (Let's Encrypt)

If you have a domain name (e.g. `fleet.yourcompany.com`) pointing to your server's public IP:

1. Install Certbot on the Ubuntu host:
   ```bash
   sudo apt-get update
   sudo apt-get install -y certbot python3-certbot-nginx
   ```

2. Generate certificates and attach them to Nginx:
   ```bash
   sudo certbot certonly --standalone -d fleet.yourcompany.com
   ```

3. Mount the certificate folder in `docker-compose.prod.yml` or configure Nginx host proxy.

---

## 📡 5. Connecting Real AIS-140 GPS Hardware Devices

Configure your physical VLTD / AIS-140 GPS tracking devices (Concox, Jimi, Teltonika, Queclink, Roadpoint, etc.) with the following network parameters:

- **Target IP / Host:** `<YOUR_UBUNTU_SERVER_PUBLIC_IP>`
- **Target Port:** `5001`
- **Protocol:** `TCP`
- **APN:** Set according to your eSIM telecom provider (e.g., `airtelgprs.com`, `bsnlnet`, `jionet`).

Once configured, devices will instantly establish persistent TCP sockets. Live positions will stream via WebSockets directly into the live map at `/tracker`.

---

## 🕹️ 6. Running the Synthetic Traffic Simulator (Optional)

To test the platform with 200 simulated AIS-140 devices streaming packets across Indian highways without needing physical hardware:

```bash
# Start simulator container
docker compose -f docker-compose.prod.yml --profile simulator up -d

# Stop simulator
docker compose -f docker-compose.prod.yml --profile simulator stop
```

---

## 🔄 7. How to Update Later (1-Click Update)

Whenever you push new code or commits to Git:

```bash
cd vltd-fleet-command
bash update.sh
```

This automatically pulls the latest Git changes, recompiles modified containers, synchronizes any new database schema changes, and restarts the services with zero manual hassle.

---

## 🛠️ 8. Useful Maintenance Commands

```bash
# View live logs of all services
docker compose -f docker-compose.prod.yml logs -f

# View live logs of a specific service (e.g. api, vltd-gateway, frontend)
docker compose -f docker-compose.prod.yml logs -f api
docker compose -f docker-compose.prod.yml logs -f vltd-gateway

# Check container health and resource usage
docker compose -f docker-compose.prod.yml ps
docker stats

# Restart the entire cluster
docker compose -f docker-compose.prod.yml restart

# Stop the entire cluster
docker compose -f docker-compose.prod.yml down

# Backup PostgreSQL Database
docker exec -t vltd-postgres pg_dump -U postgres vltd_fleet > backup_$(date +%F).sql
```
