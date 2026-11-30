# 🚀 FleetCommand Production Deployment & Operations Guide

This guide provides end-to-end instructions for deploying, updating, and operating the **FleetCommand AIS-140 Enterprise Platform** on a clean Ubuntu server (AWS EC2, DigitalOcean, Hetzner, GCP, Azure, or Bare Metal).

---

## ⚡ 1. Fast 1-Click Deployment (Recommended)

### Prerequisites:
- A clean **Ubuntu 20.04 / 22.04 / 24.04 LTS** instance.
- Minimum Specs: **2 vCPUs, 4 GB RAM, 25 GB SSD** (e.g., AWS `t3.medium` or DigitalOcean `$24/mo` droplet).

### Run in Your Server Terminal:
```bash
# Step 1: Clone your repository
git clone https://github.com/Kunal-ranjan99/vltd-fleet-command.git
cd vltd-fleet-command

# Step 2: Execute the automated master installer
sudo bash install.sh
```

### What `install.sh` Does Automatically:
1. **Installs System Dependencies**: Sets up Docker Engine, Docker Compose v2, Git, Curl, JQ, and UFW firewall.
2. **Generates Production Secrets**: Auto-creates a secure `.env` file with cryptographically random passwords and tokens.
3. **Configures Firewall (UFW)**: Opens ports `22` (SSH), `80` (HTTP), `443` (HTTPS), and `5001` (GPS Ingestion).
4. **Launches Docker Cluster**: Builds and starts all 6 isolated microservices via `docker-compose.prod.yml`:
   * `vltd-postgres` (PostgreSQL 16 Authoritative Database)
   * `vltd-redis` (Redis 7 Cache, Pub/Sub, Whitelist Set)
   * `vltd-influxdb` (InfluxDB 2.7 Historical Telemetry Engine)
   * `vltd-gateway` (Rust AIS-140 TCP Ingestion on port `5001`)
   * `vltd-api` (NestJS Enterprise REST API on port `3000`)
   * `vltd-frontend` (Angular 19 SPA + Nginx Reverse Proxy on port `80`)
5. **Self-Healing Database Initialization**: Automatically applies database migrations via Prisma and seeds default master records + root super admin.
6. **Outputs Access Information**: Displays public web URL and super admin credentials.

---

## 🛡️ 2. Cloud Firewall Inbound Rules (AWS Security Group)

Ensure the following inbound rules are allowed in your cloud console:

| Port | Protocol | Source | Purpose |
| :--- | :--- | :--- | :--- |
| **80** | TCP | `0.0.0.0/0` | Web Dashboard (HTTP) & Let's Encrypt Verification |
| **443** | TCP | `0.0.0.0/0` | Secure Web Dashboard (HTTPS) |
| **5001** | TCP | `0.0.0.0/0` | **AIS-140 GPS Tracker Hardware Stream** (MoRTH Protocol) |
| **22** | TCP | Your IP | SSH Remote Server Access |

*(Internal services like Postgres `5432`, Redis `6379`, InfluxDB `8086`, and API `3000` run inside the private Docker network and are protected from the internet).*

---

## 🔒 3. Free HTTPS / SSL Setup (Let's Encrypt Certbot)

If you have a domain name (e.g. `fleet.yourdomain.com`) pointing to your server's public IP:

```bash
# 1. Install Certbot
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx

# 2. Stop temporary frontend to free port 80 during cert generation
docker compose -f docker-compose.prod.yml stop frontend

# 3. Obtain certificate
sudo certbot certonly --standalone -d fleet.yourdomain.com

# 4. Restart containers
docker compose -f docker-compose.prod.yml start frontend
```

---

## 🔄 4. 1-Click Update Guide (Zero Downtime)

Whenever you make improvements or push new code to GitHub:

```bash
cd vltd-fleet-command
bash update.sh
```

### What `update.sh` Does:
1. Pulls the latest commits from `main`.
2. Rebuilds modified Docker containers.
3. Automatically runs any new Prisma database schema migrations.
4. Restarts updated services without touching database volumes.

---

## 📡 5. Connecting Physical AIS-140 GPS Hardware

Configure your vehicle GPS trackers (Concox, Jimi, Teltonika, Queclink, Roadpoint, etc.):
- **Target IP / Host**: `<YOUR_SERVER_PUBLIC_IP>`
- **Target Port**: `5001`
- **Protocol**: `TCP`
- **APN**: Set according to your eSIM telecom provider (e.g. `airtelgprs.com`, `bsnlnet`, `jionet`).

Packets stream directly into the live map at `/tracker` in real time.

---

## 🛠️ 6. Useful Maintenance Commands

```bash
# View live logs of all services
docker compose -f docker-compose.prod.yml logs -f

# View logs for a specific service
docker compose -f docker-compose.prod.yml logs -f api
docker compose -f docker-compose.prod.yml logs -f vltd-gateway

# Check cluster status
docker compose -f docker-compose.prod.yml ps

# Start synthetic 200-vehicle highway simulator
docker compose -f docker-compose.prod.yml --profile simulator up -d

# Stop simulator
docker compose -f docker-compose.prod.yml --profile simulator stop

# Restart cluster
docker compose -f docker-compose.prod.yml restart

# Stop cluster
docker compose -f docker-compose.prod.yml down

# Backup PostgreSQL Database
docker exec -t vltd-postgres pg_dump -U postgres vltd_fleet > backup_$(date +%F).sql
```

---

## 💾 7. InfluxDB 2.7 Automated AWS EBS Volume Storage

To decouple heavy GPS telemetry write IOPS (20k+ devices) from your root volume:
* **Automated via `install.sh`**: When you attach an EBS volume in AWS Console (e.g. `/dev/sdf` or `/dev/nvme1n1`), simply run `sudo bash install.sh`. The installer **automatically**:
  1. Detects the attached secondary EBS block device.
  2. Formats it with `ext4` (if unformatted) while safely preserving data if already formatted.
  3. Mounts it to `/mnt/influxdb`.
  4. Registers it in `/etc/fstab` with `nofail` so it persists across EC2 reboots.
  5. Sets UID/GID `1000:1000` ownership required by InfluxDB.
  6. Configures `INFLUXDB_DATA_DIR=/mnt/influxdb` in `.env`.

* **Manual Setup (If mounting custom directory)**:
   ```bash
   lsblk
   sudo mkfs -t ext4 /dev/nvme1n1
   sudo mkdir -p /mnt/influxdb
   sudo mount /dev/nvme1n1 /mnt/influxdb
   BLK_UUID=$(sudo blkid -s UUID -o value /dev/nvme1n1)
   echo "UUID=${BLK_UUID} /mnt/influxdb ext4 defaults,nofail 0 2" | sudo tee -a /etc/fstab
   sudo chown -R 1000:1000 /mnt/influxdb
   sudo chmod -R 775 /mnt/influxdb
   echo "INFLUXDB_DATA_DIR=/mnt/influxdb" >> .env
   docker compose -f docker-compose.prod.yml up -d influxdb vltd-gateway
   ```

---

## ⚡ 8. Live TCP Hardware Stream Monitor & Server Disk Protection

### Live Incoming TCP Packet Inspection:
1. Navigate to **Live TCP Stream** (`/tcp-stream`) in the FleetCommand dashboard.
2. The page monitors incoming GPS tracker packets on TCP port **5001** in real time (auto-refreshing every 2s).
3. Displays the **latest 10 records** with timestamps, remote client IP:port, parsed telemetry (speed, lat, lon), and the exact raw AIS-140 string.

### Server Disk Protection (Zero-Disk Logging):
- **10-Record Rolling Queue:** Raw packets are stored exclusively in an in-memory Redis ring buffer capped at 10 items (`LTRIM vltd:recent_tcp_packets 0 9`). No raw packet files are written to disk.
- **Docker Log Rotation:** All containers in `docker-compose.prod.yml` enforce `max-size: 10m` and `max-file: 2`, guaranteeing Docker logs will never exceed 20 MB per container or exhaust server disk space.
