#!/usr/bin/env bash
# ==============================================================================
# Production Setup & Deployment Script for VLTD Rust TCP Gateway
# Supports: Ubuntu 22.04 / 24.04 LTS on AWS EC2
# Provisioned Components:
#   - Build tools (Rust toolchain, pkg-config, OpenSSL)
#   - Redis 7.x (with vm.overcommit_memory=1)
#   - InfluxDB v2 (Time-series packet storage)
#   - Systemd Service: vltd-gateway (Ports: 5001 TCP, 8080 HTTP)
#   - Docker & Docker Compose v2 (Alternative container deployment)
# ==============================================================================

set -euo pipefail

echo "=================================================================="
echo "    Provisioning VLTD Rust TCP Gateway on Ubuntu AWS EC2         "
echo "=================================================================="

# 1. System Updates & Core Build Tools
echo "[1/6] Updating APT repositories and installing dependencies..."
sudo apt-get update -y
sudo apt-get install -y --no-install-recommends \
    curl \
    wget \
    git \
    build-essential \
    pkg-config \
    libssl-dev \
    ca-certificates \
    gnupg \
    lsb-release

# 2. Redis Installation & Production Kernel Tuning
echo "[2/6] Installing and configuring Redis Server..."
sudo apt-get install -y redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server

# Set memory overcommit for high throughput Redis append-only / snapshots
echo "vm.overcommit_memory = 1" | sudo tee -a /etc/sysctl.conf
sudo sysctl vm.overcommit_memory=1

# Verify Redis
REDIS_PING=$(redis-cli ping || true)
if [ "$REDIS_PING" = "PONG" ]; then
    echo ">> Redis is healthy and responding with PONG."
else
    echo ">> WARNING: Redis did not respond with PONG. Check service status: sudo systemctl status redis-server"
fi

# 3. InfluxDB v2 Installation
echo "[3/6] Setting up InfluxDB v2 repository and package..."
wget -q https://repos.influxdata.com/influxdata-archive_compat.key
echo '393e8779c89ac8d958f81f942f9ad7fb82a25e133fadd402e5b1d476497b7fa3 influxdata-archive_compat.key' | sha256sum -c && cat influxdata-archive_compat.key | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/influxdata-archive_compat.gpg > /dev/null
rm -f influxdata-archive_compat.key
echo 'deb [signed-by=/etc/apt/trusted.gpg.d/influxdata-archive_compat.gpg] https://repos.influxdata.com/debian stable main' | sudo tee /etc/apt/sources.list.d/influxdata.list

sudo apt-get update -y || true
sudo apt-get install -y influxdb2 influxdb2-cli || true
sudo systemctl enable influxdb || true
sudo systemctl start influxdb || true

# 4. Install Rust Toolchain (if not already installed)
echo "[4/6] Installing stable Rust toolchain via rustup..."
if ! command -v cargo &> /dev/null; then
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
    source "$HOME/.cargo/env"
fi
echo ">> Rust $(rustc --version) & Cargo $(cargo --version) installed."

# 5. Build the Production Release Binary
echo "[5/6] Building high-performance release binary..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GATEWAY_DIR="$SCRIPT_DIR/../apps/vltd-gateway"

cd "$GATEWAY_DIR"
cargo build --release

RELEASE_BIN="$GATEWAY_DIR/target/release/vltd-gateway"
if [ ! -f "$RELEASE_BIN" ]; then
    echo "Error: Binary not found at $RELEASE_BIN"
    exit 1
fi

sudo cp "$RELEASE_BIN" /usr/local/bin/vltd-gateway
sudo chmod +x /usr/local/bin/vltd-gateway

# 6. Configure & Enable Systemd Service
echo "[6/6] Creating systemd service unit '/etc/systemd/system/vltd-gateway.service'..."
cat << 'EOF' | sudo tee /etc/systemd/system/vltd-gateway.service
[Unit]
Description=VLTD AIS-140 High-Performance Rust TCP Telemetry Gateway
After=network.target redis-server.service influxdb.service
Wants=redis-server.service

[Service]
Type=simple
User=root
ExecStart=/usr/local/bin/vltd-gateway
Restart=always
RestartSec=3s
LimitNOFILE=1048576
Environment=RUST_LOG=vltd_gateway=info,tower_http=info
Environment=TCP_PORT=5001
Environment=HTTP_PORT=8080
Environment=REDIS_URL=redis://127.0.0.1:6379
Environment=INFLUXDB_URL=http://127.0.0.1:8086
Environment=INFLUXDB_TOKEN=my-super-secret-auth-token
Environment=INFLUXDB_ORG=vltd_org
Environment=INFLUXDB_BUCKET=vltd_telemetry
Environment=IDLE_TIMEOUT_SECS=90

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable vltd-gateway
sudo systemctl restart vltd-gateway

sleep 2

# Verify health status
echo "=================================================================="
echo "    Deployment Complete! Verifying Gateway Status...              "
echo "=================================================================="
sudo systemctl status vltd-gateway --no-pager || true
echo ""
echo ">> Testing HTTP REST API on http://127.0.0.1:8080/health :"
curl -s http://127.0.0.1:8080/health || echo "Note: Starting up..."
echo ""
echo ">> Testing Ingestion Stats on http://127.0.0.1:8080/stats :"
curl -s http://127.0.0.1:8080/stats || true
echo ""
echo "AWS Security Group Inbound Checklist:"
echo " - Port 5001 (TCP): AIS-140 Hardware GPS Device Telemetry Stream"
echo " - Port 8080 (TCP): High-Speed Ingestion Query REST API"
echo " - Port 8086 (TCP): InfluxDB v2 Web UI / API"
echo " - Port 3000 (TCP): NestJS FleetCommand API"
echo " - Port 4200 (TCP): Angular Web Dashboard"
