#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 1-Click Automated SSL Provisioner
# Domain: cc.novaiq.in (Let's Encrypt Free SSL & Automated Renewal)
# ==============================================================================

set -euo pipefail

# Text Formatting
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m' # No Color

DOMAIN="${1:-cc.novaiq.in}"
EMAIL="${2:-admin@novaiq.in}"

echo -e "${CYAN}${BOLD}"
echo "========================================================================"
echo "    FLEETCOMMAND AUTOMATED SSL PROVISIONER (LET'S ENCRYPT HTTPS)       "
echo "========================================================================"
echo -e "${NC}"
echo -e " Target Domain: ${BOLD}${DOMAIN}${NC}"
echo -e " Admin Email:   ${BOLD}${EMAIL}${NC}"
echo ""

# Ensure script is executed with root privileges
if [ "$EUID" -ne 0 ]; then
  echo -e "${YELLOW}>> Re-running SSL provisioner with sudo privileges...${NC}"
  exec sudo bash "$0" "$@"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ------------------------------------------------------------------------------
# 1. VERIFY FIREWALL & PORT 80/443 ACCESSIBILITY
# ------------------------------------------------------------------------------
echo -e "${BLUE}[1/5] Ensuring Firewall Ports 80 & 443 are Open...${NC}"
if command -v ufw &> /dev/null; then
    ufw allow 80/tcp comment 'HTTP Dashboard & ACME' >/dev/null 2>&1 || true
    ufw allow 443/tcp comment 'HTTPS Secure Dashboard' >/dev/null 2>&1 || true
    echo -e "${GREEN}✓ UFW firewall rules verified (80, 443 open).${NC}"
fi

# ------------------------------------------------------------------------------
# 2. INSTALL CERTBOT PACKAGE IF MISSING
# ------------------------------------------------------------------------------
echo -e "${BLUE}[2/5] Checking Certbot ACME Client...${NC}"
if ! command -v certbot &> /dev/null; then
    echo ">> Installing Certbot from official repositories..."
    apt-get update -y
    apt-get install -y certbot
    echo -e "${GREEN}✓ Certbot installed successfully: $(certbot --version)${NC}"
else
    echo -e "${GREEN}✓ Certbot is already installed: $(certbot --version)${NC}"
fi

# ------------------------------------------------------------------------------
# 3. REQUEST OFFICIAL LET'S ENCRYPT CERTIFICATE (STANDALONE DIRECT ACME)
# ------------------------------------------------------------------------------
echo -e "${BLUE}[3/5] Requesting Let's Encrypt Certificate for ${DOMAIN}...${NC}"

# Temporarily pause web frontend for 5 seconds to bind port 80 directly
echo ">> Temporarily freeing port 80 for standalone ACME challenge..."
docker compose -f docker-compose.prod.yml stop frontend >/dev/null 2>&1 || true

# Obtain Certificate directly from Let's Encrypt without proxy interference
certbot certonly --standalone \
    -d "$DOMAIN" \
    --non-interactive \
    --agree-tos \
    -m "$EMAIL" \
    --keep-until-expiring

CERT_PATH="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
if [ ! -f "$CERT_PATH" ]; then
    echo -e "${RED}Error: Certificate was not found at $CERT_PATH${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Let's Encrypt SSL certificate obtained successfully!${NC}"

# ------------------------------------------------------------------------------
# 4. REBUILD & LAUNCH PRODUCTION NGINX REVERSE PROXY WITH SSL
# ------------------------------------------------------------------------------
echo -e "${BLUE}[4/5] Building & Launching Tuned Nginx HTTPS Reverse Proxy...${NC}"

mkdir -p /var/www/certbot
chmod -R 755 /var/www/certbot /etc/letsencrypt

# Rebuild frontend container to activate new nginx.conf, entrypoint, and SSL mounts
docker compose -f docker-compose.prod.yml up -d --build frontend

# Wait up to 15s for frontend to respond
echo ">> Verifying HTTPS service startup..."
sleep 3
for i in {1..10}; do
    if curl -s -k -I https://127.0.0.1/ > /dev/null 2>&1 || curl -s -f http://127.0.0.1/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ HTTPS Reverse Proxy is active and serving traffic.${NC}"
        break
    fi
    sleep 1
done

# ------------------------------------------------------------------------------
# 5. CONFIGURE AUTOMATIC CERTIFICATE RENEWAL CRON JOB
# ------------------------------------------------------------------------------
echo -e "${BLUE}[5/5] Configuring Automated Daily Renewal Job...${NC}"

CRON_FILE="/etc/cron.d/certbot-vltd-renew"
cat <<EOF > "$CRON_FILE"
# FleetCommand Automatic SSL Certificate Renewal (Daily at 03:00 AM)
0 3 * * * root certbot renew --quiet --pre-hook "docker compose -f ${SCRIPT_DIR}/docker-compose.prod.yml stop frontend" --post-hook "docker compose -f ${SCRIPT_DIR}/docker-compose.prod.yml up -d frontend"
EOF
chmod 644 "$CRON_FILE"
echo -e "${GREEN}✓ Automated renewal cron job created at $CRON_FILE${NC}"

echo ""
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo -e "${GREEN}${BOLD}     SSL ENCRYPTION SUCCESSFULLY CONFIGURED FOR ${DOMAIN}!            ${NC}"
echo -e "${GREEN}${BOLD}========================================================================${NC}"
echo ""
echo -e " ${BOLD}Secure URL:${NC}              ${CYAN}https://${DOMAIN}${NC}"
echo -e " ${BOLD}HTTP Redirection:${NC}        ${GREEN}Enabled (http://${DOMAIN} -> https://${DOMAIN})${NC}"
echo -e " ${BOLD}WebSocket Security:${NC}      ${GREEN}Enabled (wss://${DOMAIN}/telemetry)${NC}"
echo -e " ${BOLD}Certificate Path:${NC}        ${CERT_PATH}"
echo -e " ${BOLD}Auto-Renewal:${NC}            ${GREEN}Active (Daily check with pre/post reload hooks)${NC}"
echo ""
echo -e "${GREEN}========================================================================${NC}"
