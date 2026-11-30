#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 1-Click Production Ubuntu Installer
# Supports: Ubuntu 20.04 / 22.04 / 24.04 LTS (AWS EC2, Hetzner, Bare Metal)
# Includes: Automated EBS Volume Detection & Formatting for InfluxDB Telemetry
# ==============================================================================

set -euo pipefail

# Text colors
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m' # No Color

echo -e "${CYAN}${BOLD}"
echo "========================================================================"
echo "    FLEETCOMMAND AIS-140 ENTERPRISE TELEMETRY PLATFORM INSTALLER       "
echo "========================================================================"
echo -e "${NC}"

# 1. Ensure script is run with root privileges
if [ "$EUID" -ne 0 ]; then
  echo -e "${YELLOW}>> Re-running installer with sudo privileges...${NC}"
  exec sudo bash "$0" "$@"
fi

# 2. Bootstrap Repository if executed standalone via curl
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "$(pwd)")"
if [ -f "${SCRIPT_DIR}/docker-compose.prod.yml" ]; then
    cd "$SCRIPT_DIR"
elif [ -f "$(pwd)/docker-compose.prod.yml" ]; then
    SCRIPT_DIR="$(pwd)"
    cd "$SCRIPT_DIR"
else
    echo -e "${BLUE}>> Repository files not found in current directory. Bootstrapping repository...${NC}"
    apt-get update -y && apt-get install -y git curl
    TARGET_DIR="/opt/vltd-fleet-command"
    if [ ! -d "$TARGET_DIR" ]; then
        git clone https://github.com/Kunal-ranjan99/vltd-fleet-command.git "$TARGET_DIR"
    else
        cd "$TARGET_DIR" && git pull origin main || true
    fi
    cd "$TARGET_DIR"
    SCRIPT_DIR="$TARGET_DIR"
fi

echo -e "${BLUE}[1/7] Detecting System & Installing Base Packages...${NC}"
apt-get update -y
apt-get install -y --no-install-recommends \
    curl \
    wget \
    git \
    jq \
    ufw \
    openssl \
    ca-certificates \
    gnupg \
    lsb-release \
    e2fsprogs \
    util-linux

# 3. Install Docker & Docker Compose if missing
echo -e "${BLUE}[2/7] Verifying Docker Engine & Docker Compose...${NC}"
if ! command -v docker &> /dev/null; then
    echo ">> Installing official Docker Engine..."
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg --yes
    chmod a+r /etc/apt/keyrings/docker.gpg

    UBUNTU_CODENAME=$(lsb_release -cs)
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME} stable" | \
      tee /etc/apt/sources.list.d/docker.list > /dev/null

    apt-get update -y
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    systemctl enable docker
    systemctl start docker
    usermod -aG docker "${SUDO_USER:-$USER}" || true
    echo -e "${GREEN}>> Docker installed successfully.${NC}"
else
    usermod -aG docker "${SUDO_USER:-$USER}" || true
    echo -e "${GREEN}>> Docker is already installed: $(docker --version)${NC}"
fi

# 4. Check & Configure InfluxDB Storage (AWS EBS Volume Auto-Mount)
echo -e "${BLUE}[3/7] Checking InfluxDB Storage & Attached AWS EBS Volume...${NC}"

INFLUX_MOUNT="/mnt/influxdb"
mkdir -p "$INFLUX_MOUNT"

# Check if /mnt/influxdb is already mounted
if grep -qs "$INFLUX_MOUNT" /proc/mounts; then
    echo -e "${GREEN}✓ Dedicated storage volume is already mounted at ${INFLUX_MOUNT}.${NC}"
else
    echo ">> Scanning block devices for attached secondary EBS storage..."

    # Identify device hosting root filesystem (/)
    ROOT_SRC=$(findmnt -n -o SOURCE / 2>/dev/null || true)
    ROOT_DISK=$(lsblk -no PKNAME "$ROOT_SRC" 2>/dev/null || true)
    [ -z "$ROOT_DISK" ] && ROOT_DISK=$(basename "$ROOT_SRC" | sed -E 's/p?[0-9]+$//')

    CANDIDATE_DISK=""
    for D in $(lsblk -dn -o NAME,TYPE | awk '$2=="disk"{print $1}'); do
        # Ignore root disk, loop devices, and ram devices
        if [ "$D" = "$ROOT_DISK" ] || [[ "$D" == "$ROOT_DISK"* ]] || [[ "$ROOT_DISK" == "$D"* ]] || [[ "$D" == loop* ]] || [[ "$D" == ram* ]]; then
            continue
        fi

        # Skip if disk has any mounted partitions
        HAS_MOUNTS=$(lsblk -n -o MOUNTPOINT "/dev/$D" 2>/dev/null | grep -v "^$" || true)
        if [ -z "$HAS_MOUNTS" ]; then
            CANDIDATE_DISK="/dev/$D"
            break
        fi
    done

    if [ -n "$CANDIDATE_DISK" ] && [ -b "$CANDIDATE_DISK" ]; then
        DISK_SIZE=$(lsblk -no SIZE "$CANDIDATE_DISK" 2>/dev/null || echo "Unknown size")
        echo -e "${YELLOW}>> Detected attached secondary EBS volume: ${BOLD}${CANDIDATE_DISK}${NC} (${DISK_SIZE})"

        # Check if device already has a filesystem
        FS_TYPE=$(blkid -s TYPE -o value "$CANDIDATE_DISK" 2>/dev/null || true)
        if [ -z "$FS_TYPE" ]; then
            echo ">> Formatting fresh EBS volume (${CANDIDATE_DISK}) with ext4 filesystem..."
            mkfs.ext4 -F -E nodiscard "$CANDIDATE_DISK"
            echo -e "${GREEN}✓ Successfully formatted ${CANDIDATE_DISK} with ext4.${NC}"
        else
            echo -e "${GREEN}✓ Existing ${FS_TYPE} filesystem found on ${CANDIDATE_DISK}. Preserving existing telemetry data.${NC}"
        fi

        echo ">> Mounting ${CANDIDATE_DISK} to ${INFLUX_MOUNT}..."
        mount -o defaults,noatime "$CANDIDATE_DISK" "$INFLUX_MOUNT"

        # Persist across reboots in /etc/fstab using UUID (with nofail to prevent boot hangs)
        EBS_UUID=$(blkid -s UUID -o value "$CANDIDATE_DISK" 2>/dev/null || true)
        if [ -n "$EBS_UUID" ]; then
            if ! grep -q "$EBS_UUID" /etc/fstab 2>/dev/null; then
                echo ">> Registering EBS volume in /etc/fstab for reboot persistence (with nofail)..."
                echo "UUID=${EBS_UUID} ${INFLUX_MOUNT} ext4 defaults,nofail,noatime 0 2" >> /etc/fstab
            fi
        fi
        echo -e "${GREEN}✓ EBS volume successfully mounted at ${INFLUX_MOUNT}.${NC}"
    else
        echo -e "${YELLOW}>> No unmounted secondary EBS volume detected. Utilizing host directory ${INFLUX_MOUNT}.${NC}"
    fi
fi

# Ensure correct InfluxDB permissions (UID 1000:1000)
echo ">> Setting InfluxDB ownership (1000:1000) on ${INFLUX_MOUNT}..."
chown -R 1000:1000 "$INFLUX_MOUNT" || true
chmod -R 775 "$INFLUX_MOUNT" || true

echo -e "${GREEN}✓ InfluxDB storage directory verified:${NC}"
df -h "$INFLUX_MOUNT"

# 5. Provision Production Environment Variables
echo -e "${BLUE}[4/7] Setting Up Production Environment Configuration...${NC}"
if [ ! -f .env ]; then
    echo ">> Generating secure production .env configuration..."
    RANDOM_DB_PASS=$(openssl rand -hex 12)
    RANDOM_JWT_SECRET=$(openssl rand -hex 24)
    RANDOM_INFLUX_TOKEN=$(openssl rand -hex 16)

    cat <<EOF > .env
# Auto-generated FleetCommand Production Configuration
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${RANDOM_DB_PASS}
POSTGRES_DB=vltd_fleet

REDIS_URL=redis://redis:6379

INFLUX_USER=vltd_admin
INFLUX_PASSWORD=${RANDOM_DB_PASS}
INFLUX_ORG=vltd_org
INFLUX_BUCKET=vltd_telemetry
INFLUX_TOKEN=${RANDOM_INFLUX_TOKEN}
INFLUXDB_DATA_DIR=/mnt/influxdb

JWT_SECRET=${RANDOM_JWT_SECRET}
RAZORPAY_KEY_ID=rzp_test_VLTDCommand2026

TCP_PORT=5001
HTTP_PORT=8080
IDLE_TIMEOUT_SECS=90
EOF
    echo -e "${GREEN}>> .env created with secure randomly generated credentials and EBS storage path.${NC}"
else
    echo -e "${GREEN}>> Existing .env found, verifying INFLUXDB_DATA_DIR...${NC}"
    if ! grep -q "^INFLUXDB_DATA_DIR=" .env; then
        echo "INFLUXDB_DATA_DIR=/mnt/influxdb" >> .env
        echo -e "${GREEN}>> Added INFLUXDB_DATA_DIR=/mnt/influxdb to .env.${NC}"
    fi
fi

# 6. Configure Firewall (UFW)
echo -e "${BLUE}[5/7] Configuring System Firewall (UFW)...${NC}"
ufw allow 22/tcp comment 'SSH Remote Access' || true
ufw allow 80/tcp comment 'FleetCommand Web Dashboard (HTTP)' || true
ufw allow 443/tcp comment 'FleetCommand Web Dashboard (HTTPS)' || true
ufw allow 5001/tcp comment 'VLTD AIS-140 GPS Device TCP Stream' || true
ufw allow 8080/tcp comment 'Rust Gateway REST API' || true

if ! ufw status | grep -q "Status: active"; then
    echo "y" | ufw enable || true
fi
echo -e "${GREEN}>> Firewall rules configured: 22, 80, 443, 5001, 8080 open.${NC}"

# 7. Apply 20k+ Device Kernel & OS Optimizations and Launch Cluster
echo -e "${BLUE}[6/7] Tuning Host OS for 20k+ Devices & Building Containers...${NC}"
if [ -f "./tune-ubuntu-20k.sh" ]; then
    bash ./tune-ubuntu-20k.sh || true
else
    docker compose -f docker-compose.prod.yml up -d --build
fi

# 8. Verify Cluster Health & Database Readiness
echo -e "${BLUE}[7/7] Checking Cluster Health, InfluxDB & Database Readiness...${NC}"
echo ">> Waiting for API and database initialization..."
sleep 5

MAX_WAIT=60
ELAPSED=0

while [ $ELAPSED -lt $MAX_WAIT ]; do
    if docker compose -f docker-compose.prod.yml ps | grep -q "vltd-api.*Up"; then
        break
    fi
    sleep 3
    ELAPSED=$((ELAPSED + 3))
    echo "Waiting for containers... (${ELAPSED}s / ${MAX_WAIT}s)"
done

# Verify InfluxDB Health
echo ">> Verifying InfluxDB Time-Series Telemetry Engine..."
INFLUX_HEALTHY=false
for i in {1..15}; do
    if docker compose -f docker-compose.prod.yml exec -T influxdb influx ping >/dev/null 2>&1; then
        INFLUX_HEALTHY=true
        echo -e "${GREEN}✓ InfluxDB is healthy and responding to telemetry ping on port 8086!${NC}"
        break
    fi
    sleep 2
done

if [ "$INFLUX_HEALTHY" = false ]; then
    echo -e "${YELLOW}Notice: InfluxDB is still initializing. Check logs via 'docker compose -f docker-compose.prod.yml logs influxdb'.${NC}"
fi

# Synchronize Database Seeds
echo ">> Synchronizing baseline database seed (Admin + Masters)..."
docker compose -f docker-compose.prod.yml exec -T api node dist/apps/api/src/prisma/seed.js || docker compose -f docker-compose.prod.yml exec -T api npx ts-node src/prisma/seed.ts || true

# Detect Public Server IP
SERVER_IP=$(curl -s --connect-timeout 3 https://api.ipify.org || curl -s --connect-timeout 3 https://ifconfig.me || hostname -I | awk '{print $1}')

echo ""
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo -e "${GREEN}${BOLD}     FLEETCOMMAND DEPLOYMENT COMPLETED SUCCESSFULLY!                    ${NC}"
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo ""
echo -e " ${BOLD}Web Dashboard:${NC}           http://${SERVER_IP}"
echo -e " ${BOLD}Super Admin Email:${NC}       admin@fleetcommand.in"
echo -e " ${BOLD}Super Admin Password:${NC}    Admin@12345"
echo ""
echo -e " ${BOLD}Mobile Fleet Owner:${NC}      9822233344 / Demo@12345"
echo -e " ${BOLD}AIS-140 GPS TCP Port:${NC}    ${SERVER_IP}:5001 (Device Ingestion)"
echo -e " ${BOLD}Rust Gateway REST API:${NC}   http://${SERVER_IP}:8080/health"
echo -e " ${BOLD}InfluxDB Storage Mount:${NC}  ${INFLUX_MOUNT} ($(df -h ${INFLUX_MOUNT} | awk 'NR==2{print $4}') available)"
echo ""
echo -e "${CYAN}${BOLD}Management Commands:${NC}"
echo -e " • Check container status:       ${BOLD}docker compose -f docker-compose.prod.yml ps${NC}"
echo -e " • View all container logs:      ${BOLD}docker compose -f docker-compose.prod.yml logs -f${NC}"
echo -e " • Restart platform:             ${BOLD}docker compose -f docker-compose.prod.yml restart${NC}"
echo -e " • 1-Click Update Script:        ${BOLD}sudo ./update.sh${NC}"
echo -e " • Setup SSL / HTTPS Domain:     ${BOLD}sudo ./setup-ssl.sh fleet.novaiq.in${NC}"
echo -e "${GREEN}========================================================================${NC}"
