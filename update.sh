#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 1-Click Update Script
# Pulls latest Git commits, rebuilds changed containers, and runs DB migrations
# ==============================================================================

set -euo pipefail

# Ensure script is run with sudo privileges
if [ "$EUID" -ne 0 ]; then
  exec sudo bash "$0" "$@"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=========================================================="
echo "    Updating FleetCommand Platform to Latest Version...   "
echo "=========================================================="

# 1. Pull latest git changes
if [ -d .git ]; then
    echo ">> Pulling latest commits from Git repository..."
    git pull origin main || git pull || true
else
    echo ">> Git repository not detected; rebuilding existing sources..."
fi

# 1.5 Ensure 20,000+ device kernel & OS optimizations are applied
if [ ! -f /etc/sysctl.d/99-vltd-20k.conf ] || [ ! -f /etc/security/limits.d/99-vltd-20k.conf ]; then
    echo ">> Applying 20,000+ device kernel & network optimizations..."
    if [ -f "./tune-ubuntu-20k.sh" ]; then
        bash ./tune-ubuntu-20k.sh || true
    fi
fi

# 2. Rebuild and restart containers
echo ">> Rebuilding modified containers and applying updates..."

# Ensure EBS mount permissions if configured
if [ -f .env ]; then
    EBS_DIR=$(grep -E '^INFLUXDB_DATA_DIR=' .env | cut -d '=' -f2 | tr -d '"' | tr -d "'" || true)
    if [ -n "$EBS_DIR" ]; then
        mkdir -p "$EBS_DIR"
        # Attempt to mount from fstab if defined but currently unmounted
        if ! grep -qs "$EBS_DIR" /proc/mounts; then
            mount "$EBS_DIR" 2>/dev/null || true
        fi
        if [ -d "$EBS_DIR" ]; then
            echo ">> Verifying InfluxDB ownership (1000:1000) on storage volume ($EBS_DIR)..."
            chown -R 1000:1000 "$EBS_DIR" || true
            chmod -R 775 "$EBS_DIR" || true
        fi
    fi
fi

docker compose -f docker-compose.prod.yml up -d --build

# 3. Apply clean seed to wipe dummy records and ensure root admin + masters
echo ">> Synchronizing database (removing dummy data & keeping admin + masters)..."
docker compose -f docker-compose.prod.yml exec -T api node dist/apps/api/src/prisma/seed.js || docker compose -f docker-compose.prod.yml exec -T api npx ts-node src/prisma/seed.ts || true

# 4. Check container status
echo ""
echo ">> Checking updated cluster status..."
docker compose -f docker-compose.prod.yml ps

echo ""
echo "=========================================================="
echo "    Update Complete! Platform is running latest build.    "
echo "=========================================================="
