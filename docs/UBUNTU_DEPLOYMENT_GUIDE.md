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

---

## 💾 9. Shifting InfluxDB 2.7 to a Dedicated AWS EBS Volume

In production AIS-140 telematics, placing InfluxDB's time-series directory on a dedicated AWS EBS volume (e.g. `gp3`, 50 GB – 500 GB) is **highly recommended**:
- **IOPS Isolation:** High-frequency GPS packet writes won't starve the root OS disk or PostgreSQL.
- **Elastic Resizing:** Seamlessly increase disk size from the AWS console as historical waypoint volume grows, without rebuilding the instance.
- **Snapshot Backups:** Take independent, point-in-time EBS snapshots of GPS history for disaster recovery.

### Step 1: Create and Attach EBS Volume in AWS EC2 Console
1. Go to **AWS EC2 Console > Elastic Block Store > Volumes > Create Volume**.
2. Select **General Purpose SSD (gp3)** (e.g., Size: `50 GiB`, IOPS: `3000`, Throughput: `125 MB/s`).
3. **Important:** Select the **exact same Availability Zone** as your EC2 instance (e.g., `ap-south-1a`).
4. Click **Create Volume**, right-click the volume, select **Attach Volume**, and pick your FleetCommand EC2 instance (Device name: `/dev/sdf` or `/dev/xvdf`).

### Step 2: Format & Mount the Volume on Ubuntu

SSH into your Ubuntu EC2 instance:

```bash
# 1. Identify the new volume disk name (usually /dev/nvme1n1 or /dev/xvdf)
lsblk

# 2. Check if the disk has a filesystem (should output: "data")
sudo file -s /dev/nvme1n1

# 3. Format with ext4 filesystem (ONLY run if it's a new, unformatted volume!)
sudo mkfs -t ext4 /dev/nvme1n1

# 4. Create the mount directory
sudo mkdir -p /mnt/influxdb-data

# 5. Mount the volume
sudo mount /dev/nvme1n1 /mnt/influxdb-data

# 6. Make the mount permanent across server reboots (/etc/fstab)
BLK_UUID=$(sudo blkid -s UUID -o value /dev/nvme1n1)
echo "UUID=${BLK_UUID} /mnt/influxdb-data ext4 defaults,nofail 0 2" | sudo tee -a /etc/fstab

# 7. Test fstab without rebooting
sudo mount -a
df -h /mnt/influxdb-data
```

### Step 3: Set Required Linux Permissions for Docker InfluxDB
The official `influxdb:2.7-alpine` Docker container runs as non-root user UID `1000`. Set directory ownership:

```bash
sudo chown -R 1000:1000 /mnt/influxdb-data
sudo chmod -R 775 /mnt/influxdb-data
```

### Step 4: (Optional) Migrate Existing Telemetry Data
If you already had InfluxDB running with data in the default Docker volume and want to copy it to the EBS volume:

```bash
# Stop InfluxDB container
docker compose -f docker-compose.prod.yml stop influxdb

# Copy existing volume data to EBS mount
docker run --rm \
  -v vltd-fleet-command_influxdb_data:/from \
  -v /mnt/influxdb-data:/to \
  alpine cp -av /from/. /to/

# Re-verify permissions
sudo chown -R 1000:1000 /mnt/influxdb-data
```

### Step 5: Configure `.env` & Restart InfluxDB

Edit `.env` inside your `vltd-fleet-command` directory:

```bash
# Add or uncomment this line in .env:
INFLUXDB_DATA_DIR=/mnt/influxdb-data
```

Then restart InfluxDB with:

```bash
docker compose -f docker-compose.prod.yml up -d influxdb vltd-gateway
```

Verify that InfluxDB is writing to the EBS disk:
```bash
ls -la /mnt/influxdb-data
docker compose -f docker-compose.prod.yml ps influxdb
```
