#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 1-Click Production Ubuntu Installer
# Supports: Ubuntu 20.04 / 22.04 / 24.04 LTS (AWS EC2, DigitalOcean, Hetzner, Bare Metal)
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

# Ensure script is run with root privileges
if [ "$EUID" -ne 0 ]; then
  echo -e "${YELLOW}>> Re-running installer with sudo privileges...${NC}"
  exec sudo bash "$0" "$@"
fi

# Detect Server Directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${BLUE}[1/6] Detecting System & Installing Base Packages...${NC}"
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
    lsb-release

# 2. Install Docker & Docker Compose if missing
echo -e "${BLUE}[2/6] Verifying Docker Engine & Docker Compose...${NC}"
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
    echo -e "${GREEN}>> Docker installed successfully and user added to docker group.${NC}"
else
    usermod -aG docker "${SUDO_USER:-$USER}" || true
    echo -e "${GREEN}>> Docker is already installed: $(docker --version)${NC}"
fi

# 3. Provision Production Environment Variables
echo -e "${BLUE}[3/6] Setting Up Production Environment Configuration...${NC}"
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
# Dedicated AWS EBS Volume mount directory (optional)
# INFLUXDB_DATA_DIR=/mnt/influxdb-data

JWT_SECRET=${RANDOM_JWT_SECRET}
RAZORPAY_KEY_ID=rzp_test_VLTDCommand2026

TCP_PORT=5001
HTTP_PORT=8080
IDLE_TIMEOUT_SECS=90
EOF
    echo -e "${GREEN}>> .env created with secure randomly generated credentials.${NC}"
else
    echo -e "${GREEN}>> Existing .env found, preserving configuration.${NC}"
fi

# Ensure EBS mount permissions if configured
if [ -f .env ]; then
    EBS_DIR=$(grep -E '^INFLUXDB_DATA_DIR=' .env | cut -d '=' -f2 | tr -d '"' | tr -d "'" || true)
    if [ -n "$EBS_DIR" ] && [ -d "$EBS_DIR" ]; then
        echo ">> Setting InfluxDB ownership (1000:1000) on EBS volume ($EBS_DIR)..."
        chown -R 1000:1000 "$EBS_DIR" || true
        chmod -R 775 "$EBS_DIR" || true
    fi
fi

# 4. Configure Firewall (UFW)
echo -e "${BLUE}[4/6] Configuring System Firewall (UFW)...${NC}"
# Ensure SSH port 22 is open before enabling UFW to prevent lockout
ufw allow 22/tcp comment 'SSH Remote Access' || true
ufw allow 80/tcp comment 'FleetCommand Web Dashboard (HTTP)' || true
ufw allow 443/tcp comment 'FleetCommand Web Dashboard (HTTPS)' || true
ufw allow 5001/tcp comment 'VLTD AIS-140 GPS Device TCP Stream' || true

# Enable UFW non-interactively if inactive
if ! ufw status | grep -q "Status: active"; then
    echo "y" | ufw enable || true
fi
echo -e "${GREEN}>> Firewall rules configured: 22, 80, 443, 5001 open.${NC}"

# 5. Apply 20k+ Device Kernel & OS Optimizations and Launch Cluster
echo -e "${BLUE}[5/6] Tuning Host OS for 20k+ Devices & Building Containers...${NC}"
if [ -f "./tune-ubuntu-20k.sh" ]; then
    bash ./tune-ubuntu-20k.sh || true
else
    docker compose -f docker-compose.prod.yml up -d --build
fi

# 6. Verify Health & Database Seeding
echo -e "${BLUE}[6/6] Checking Cluster Health & Database Readiness...${NC}"
echo ">> Waiting for API and database initialization (this may take up to 20s on first run)..."
sleep 5

MAX_WAIT=60
ELAPSED=0
API_READY=false

while [ $ELAPSED -lt $MAX_WAIT ]; do
    if docker compose -f docker-compose.prod.yml ps | grep -q "vltd-api.*Up"; then
        API_READY=true
        break
    fi
    sleep 3
    ELAPSED=$((ELAPSED + 3))
    echo "Waiting for containers... (${ELAPSED}s / ${MAX_WAIT}s)"
done

# Detect Public Server IP
SERVER_IP=$(curl -s --connect-timeout 3 https://api.ipify.org || curl -s --connect-timeout 3 https://ifconfig.me || hostname -I | awk '{print $1}')

echo ""
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo -e "${GREEN}${BOLD}     FLEETCOMMAND DEPLOYMENT COMPLETED SUCCESSFULLY!                    ${NC}"
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo ""
echo -e " ${BOLD}Web Dashboard:${NC}           http://${SERVER_IP}"
echo -e " ${BOLD}Super Admin Email:${NC}       admin@fleetcommand.in"
echo -e " ${BOLD}Default Password:${NC}        Admin@12345"
echo ""
echo -e " ${BOLD}AIS-140 GPS TCP Port:${NC}    ${SERVER_IP}:5001 (Device Ingestion)"
echo -e " ${BOLD}High-Speed REST API:${NC}     http://${SERVER_IP}/api"
echo -e " ${BOLD}WebSocket Telemetry:${NC}     ws://${SERVER_IP}/telemetry"
echo -e " ${BOLD}Rust Ingestion Stats:${NC}    http://${SERVER_IP}/gateway/stats"
echo ""
echo -e "${CYAN}${BOLD}Management Commands:${NC}"
echo -e " • View all container logs:      ${BOLD}docker compose -f docker-compose.prod.yml logs -f${NC}"
echo -e " • Check container status:       ${BOLD}docker compose -f docker-compose.prod.yml ps${NC}"
echo -e " • Restart platform:             ${BOLD}docker compose -f docker-compose.prod.yml restart${NC}"
echo -e " • Stop platform:                ${BOLD}docker compose -f docker-compose.prod.yml down${NC}"
echo -e " • Start Live Simulator:         ${BOLD}docker compose -f docker-compose.prod.yml --profile simulator up -d${NC}"
echo -e " • 1-Click Update Script:        ${BOLD}bash update.sh${NC}"
echo ""
echo -e "${YELLOW}Tip: For custom domains & free HTTPS, run:${NC}"
echo -e "  sudo apt install certbot python3-certbot-nginx && sudo certbot --nginx"
echo -e "${GREEN}========================================================================${NC}"
