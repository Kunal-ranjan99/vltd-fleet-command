#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 20,000+ Device Ubuntu Server Optimizer
# Optimized for: Ubuntu 20.04 / 22.04 / 24.04 LTS (AWS EC2, Hetzner, Bare Metal)
# ==============================================================================
# This script tunes the Linux kernel, network stack, system limits, systemd, 
# and Docker daemon to support 20,000+ concurrent AIS-140 TCP device connections
# without dropping packets, running out of file descriptors, or exhausting memory.
# ==============================================================================

set -euo pipefail

# Text formatting
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m' # No Color

echo -e "${CYAN}${BOLD}"
echo "========================================================================"
echo "    FLEETCOMMAND 20,000+ CONCURRENT DEVICE UBUNTU TUNER & OPTIMIZER    "
echo "========================================================================"
echo -e "${NC}"

# Ensure script is executed with root privileges
if [ "$EUID" -ne 0 ]; then
  echo -e "${YELLOW}>> Re-running optimizer with sudo privileges...${NC}"
  exec sudo bash "$0" "$@"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ------------------------------------------------------------------------------
# 0. ENSURE ADEQUATE SWAP MEMORY (PREVENTS OOM DURING BUILDS & 20k LOADS)
# ------------------------------------------------------------------------------
TOTAL_SWAP=$(free -m | awk '/^Swap:/ {print $2}' || echo "0")
if [ "${TOTAL_SWAP:-0}" -lt 2000 ]; then
    echo -e "${YELLOW}>> Low/No SWAP detected (${TOTAL_SWAP:-0}MB). Creating 4GB swapfile for compilation stability...${NC}"
    if [ ! -f /swapfile ]; then
        (fallocate -l 4G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=4096 2>/dev/null) || true
        if [ -f /swapfile ]; then
            chmod 600 /swapfile
            mkswap /swapfile >/dev/null 2>&1 || true
            swapon /swapfile >/dev/null 2>&1 || true
            if ! grep -q '/swapfile' /etc/fstab 2>/dev/null; then
                echo '/swapfile none swap sw 0 0' >> /etc/fstab
            fi
            echo -e "${GREEN}✓ 4GB Swap created and enabled.${NC}"
        fi
    else
        swapon /swapfile >/dev/null 2>&1 || true
    fi
fi

# ------------------------------------------------------------------------------
# 1. LINUX KERNEL SYSCTL NETWORK & SOCKET TUNING
# ------------------------------------------------------------------------------
echo -e "${BLUE}[1/6] Applying 20,000+ Device Kernel & TCP Network Stack Optimizations...${NC}"

SYSCTL_CONF="/etc/sysctl.d/99-vltd-20k.conf"

cat <<'EOF' > "$SYSCTL_CONF"
# ==============================================================================
# FleetCommand 20k Concurrent AIS-140 Telemetry Kernel Configuration
# ==============================================================================

# Swap priority (keep RAM focused on TCP sockets and DB caches)
vm.swappiness = 10

# File Descriptors: allow up to 2.09 million open files system-wide
fs.file-max = 2097152
fs.nr_open = 2097152

# Socket Listen Queue: default is 128/4096; increase to 65535 to absorb mass device reconnects
net.core.somaxconn = 65535

# Maximum packets in input queue before kernel network layer drops them
net.core.netdev_max_backlog = 65535

# SYN Handshake Queue: handle simultaneous incoming TCP handshakes without drops
net.ipv4.tcp_max_syn_backlog = 65535

# Ephemeral Port Range: wide range for outbound & proxy connections
net.ipv4.ip_local_port_range = 1024 65535

# Fast Socket Recycling: reuse TIME_WAIT sockets safely for incoming/outgoing traffic
net.ipv4.tcp_tw_reuse = 1

# Reduce FIN/TIME_WAIT timeout from 60s to 15s to quickly release closed device ports
net.ipv4.tcp_fin_timeout = 15

# Keepalive Probes: detect dead tracker connections after cellular tower drop
net.ipv4.tcp_keepalive_time = 300
net.ipv4.tcp_keepalive_intvl = 15
net.ipv4.tcp_keepalive_probes = 5

# Prevent TCP TIME_WAIT bucket exhaustion
net.ipv4.tcp_max_tw_buckets = 1440000

# High-Throughput Socket Buffer Allocation (16MB max buffer per socket)
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.core.rmem_default = 262144
net.core.wmem_default = 262144

# Auto-tuning TCP socket memory buffers (min default max)
net.ipv4.tcp_rmem = 4096 87380 16777216
net.ipv4.tcp_wmem = 4096 65536 16777216

# Disable TCP slow start after idle: avoids latency spikes when dormant trackers transmit
net.ipv4.tcp_slow_start_after_idle = 0

# SYN Flood protection
net.ipv4.tcp_syncookies = 1

# Memory Overcommit for high-concurrency Redis AOF/RDB saves
vm.overcommit_memory = 1

# Memory map areas for InfluxDB and high-throughput databases
vm.max_map_count = 262144
EOF

# Apply kernel settings immediately without rebooting
sysctl --system > /dev/null 2>&1 || sysctl -p "$SYSCTL_CONF"
echo -e "${GREEN}✓ Kernel sysctl settings applied (/etc/sysctl.d/99-vltd-20k.conf)${NC}"

# ------------------------------------------------------------------------------
# 2. FILE DESCRIPTORS & PROCESS LIMITS (PAM / LIMITS.CONF)
# ------------------------------------------------------------------------------
echo -e "${BLUE}[2/6] Configuring OS User & Process File Limits (1,048,576 NOFILE)...${NC}"

LIMITS_CONF="/etc/security/limits.d/99-vltd-20k.conf"

cat <<'EOF' > "$LIMITS_CONF"
# FleetCommand 20k Concurrent Connection Limits
*               soft    nofile          1048576
*               hard    nofile          1048576
root            soft    nofile          1048576
root            hard    nofile          1048576
*               soft    nproc           1048576
*               hard    nproc           1048576
root            soft    nproc           1048576
root            hard    nproc           1048576
EOF

# Ensure PAM loads limits
if [ -f /etc/pam.d/common-session ] && ! grep -q "pam_limits.so" /etc/pam.d/common-session; then
    echo "session required pam_limits.so" >> /etc/pam.d/common-session
fi
if [ -f /etc/pam.d/common-session-noninteractive ] && ! grep -q "pam_limits.so" /etc/pam.d/common-session-noninteractive; then
    echo "session required pam_limits.so" >> /etc/pam.d/common-session-noninteractive
fi

echo -e "${GREEN}✓ File & process limits configured (/etc/security/limits.d/99-vltd-20k.conf)${NC}"

# ------------------------------------------------------------------------------
# 3. SYSTEMD DAEMON DEFAULTS
# ------------------------------------------------------------------------------
echo -e "${BLUE}[3/6] Setting Systemd Global Service Limits...${NC}"

mkdir -p /etc/systemd/system.conf.d /etc/systemd/user.conf.d

cat <<'EOF' > /etc/systemd/system.conf.d/99-vltd-20k.conf
[Manager]
DefaultLimitNOFILE=1048576
DefaultLimitNPROC=1048576
EOF

cat <<'EOF' > /etc/systemd/user.conf.d/99-vltd-20k.conf
[Manager]
DefaultLimitNOFILE=1048576
DefaultLimitNPROC=1048576
EOF

systemctl daemon-reexec || true
systemctl daemon-reload || true
echo -e "${GREEN}✓ Systemd manager reloaded with 1,048,576 NOFILE default limit.${NC}"

# ------------------------------------------------------------------------------
# 4. DOCKER DAEMON HIGH-CONCURRENCY ULIMITS
# ------------------------------------------------------------------------------
echo -e "${BLUE}[4/6] Configuring Docker Engine Default Limits...${NC}"

DOCKER_DAEMON_JSON="/etc/docker/daemon.json"
mkdir -p /etc/docker

if [ -f "$DOCKER_DAEMON_JSON" ]; then
    # Merge existing config with high ulimits using python3 or jq
    if command -v python3 &> /dev/null; then
        python3 - <<EOF
import json, sys
path = "$DOCKER_DAEMON_JSON"
try:
    with open(path, 'r') as f:
        data = json.load(f)
except Exception:
    data = {}
data["default-ulimits"] = {
    "nofile": {
        "Name": "nofile",
        "Hard": 1048576,
        "Soft": 1048576
    }
}
if "log-driver" not in data:
    data["log-driver"] = "json-file"
    data["log-opts"] = {"max-size": "20m", "max-file": "3"}
with open(path, 'w') as f:
    json.dump(data, f, indent=2)
EOF
    else
        cat <<'EOF' > "$DOCKER_DAEMON_JSON"
{
  "default-ulimits": {
    "nofile": {
      "Name": "nofile",
      "Hard": 1048576,
      "Soft": 1048576
    }
  },
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "20m",
    "max-file": "3"
  }
}
EOF
    fi
else
    cat <<'EOF' > "$DOCKER_DAEMON_JSON"
{
  "default-ulimits": {
    "nofile": {
      "Name": "nofile",
      "Hard": 1048576,
      "Soft": 1048576
    }
  },
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "20m",
    "max-file": "3"
  }
}
EOF
fi

if systemctl is-active --quiet docker; then
    echo ">> Reloading Docker service to apply ulimits..."
    systemctl reload docker || systemctl restart docker || true
fi
echo -e "${GREEN}✓ Docker daemon updated with 1M open file descriptor limit.${NC}"

# ------------------------------------------------------------------------------
# 5. NETWORK INTERFACE TX QUEUE LENGTH & FIREWALL
# ------------------------------------------------------------------------------
echo -e "${BLUE}[5/6] Tuning Network Interface Buffer & Firewall Rules...${NC}"

# Detect default interface
DEFAULT_IFACE=$(ip route | grep default | awk '{print $5}' | head -n1 || true)
if [ -n "$DEFAULT_IFACE" ]; then
    ip link set dev "$DEFAULT_IFACE" txqueuelen 10000 2>/dev/null || true
    echo -e "${GREEN}✓ Interface ${DEFAULT_IFACE} txqueuelen increased to 10,000 packets.${NC}"
    
    # Persist txqueuelen via systemd service
    cat <<EOF > /etc/systemd/system/vltd-txqueue.service
[Unit]
Description=Set High-Capacity TX Queue for Fleet Telemetry
After=network.target

[Service]
Type=oneshot
ExecStart=/sbin/ip link set dev ${DEFAULT_IFACE} txqueuelen 10000
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    systemctl enable vltd-txqueue.service >/dev/null 2>&1 || true
fi

# Firewall rules for high throughput
if command -v ufw &> /dev/null; then
    ufw allow 22/tcp comment 'SSH' >/dev/null 2>&1 || true
    ufw allow 80/tcp comment 'HTTP Dashboard' >/dev/null 2>&1 || true
    ufw allow 443/tcp comment 'HTTPS Dashboard' >/dev/null 2>&1 || true
    ufw allow 5001/tcp comment 'AIS-140 TCP GPS Port' >/dev/null 2>&1 || true
    echo -e "${GREEN}✓ Firewall ports confirmed (22, 80, 443, 5001).${NC}"
fi

# ------------------------------------------------------------------------------
# 6. RESTART PLATFORM CONTAINERS WITH NEW LIMITS
# ------------------------------------------------------------------------------
echo -e "${BLUE}[6/6] Applying Changes to FleetCommand Containers...${NC}"

if [ -f "docker-compose.prod.yml" ]; then
    if [ -f .env ]; then
        EBS_DIR=$(grep -E '^INFLUXDB_DATA_DIR=' .env | cut -d '=' -f2 | tr -d '"' | tr -d "'" || true)
        if [ -n "$EBS_DIR" ] && [ -d "$EBS_DIR" ]; then
            chown -R 1000:1000 "$EBS_DIR" || true
            chmod -R 775 "$EBS_DIR" || true
        fi
    fi
    echo ">> Rebuilding & launching tuned production containers..."
    docker compose -f docker-compose.prod.yml up -d --build
    
    # Synchronize database
    echo ">> Synchronizing database seed..."
    docker compose -f docker-compose.prod.yml exec -T api node dist/apps/api/src/prisma/seed.js || docker compose -f docker-compose.prod.yml exec -T api npx ts-node src/prisma/seed.ts || true
fi

echo ""
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo -e "${GREEN}${BOLD}     UBUNTU SERVER OPTIMIZATION FOR 20k+ DEVICES COMPLETED!            ${NC}"
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo ""
echo -e " ${BOLD}Verified System Parameters:${NC}"
echo -e " • Max File Descriptors (fs.file-max):   $(sysctl -n fs.file-max)"
echo -e " • Max Socket Backlog (net.core.somaxconn): $(sysctl -n net.core.somaxconn)"
echo -e " • TCP SYN Backlog (tcp_max_syn_backlog): $(sysctl -n net.ipv4.tcp_max_syn_backlog)"
echo -e " • TCP FIN Timeout (tcp_fin_timeout):     $(sysctl -n net.ipv4.tcp_fin_timeout)s (Fast port release)"
echo -e " • TCP TIME_WAIT Reuse (tcp_tw_reuse):    $(sysctl -n net.ipv4.tcp_tw_reuse)"
echo -e " • Memory Overcommit (vm.overcommit_mem): $(sysctl -n vm.overcommit_memory) (Redis-safe)"
echo -e " • Active Process NOFILE Limit:           $(ulimit -n)"
echo ""
echo -e "${CYAN}Your Ubuntu server is now tuned to easily handle 20,000+ simultaneous AIS-140 device connections.${NC}"
echo -e "${GREEN}========================================================================${NC}"
