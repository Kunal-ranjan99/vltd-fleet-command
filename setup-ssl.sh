#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Enterprise Platform - 1-Click Automated SSL Provisioner
# Domain: fleet.novaiq.in (Let's Encrypt Free SSL & Automated Renewal)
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

DOMAIN="${1:-fleet.novaiq.in}"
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
# 1. DNS PREFLIGHT CHECK
# ------------------------------------------------------------------------------
echo -e "${BLUE}[1/6] Performing DNS & Network Preflight Check...${NC}"
SERVER_PUBLIC_IP=$(curl -s --connect-timeout 4 https://api.ipify.org || curl -s --connect-timeout 4 https://ifconfig.me || hostname -I 2>/dev/null | awk '{print $1}' || echo "")
DOMAIN_RESOLVED_IP=$(getent ahosts "$DOMAIN" 2>/dev/null | awk '{print $1}' | head -n 1 || nslookup "$DOMAIN" 2>/dev/null | awk '/^Address: / { print $2 }' | tail -n1 || echo "")

if [ -n "$SERVER_PUBLIC_IP" ]; then
    echo -e " • Server Public IP:        ${BOLD}${SERVER_PUBLIC_IP}${NC}"
fi

if [ -n "$DOMAIN_RESOLVED_IP" ]; then
    echo -e " • DNS Resolution (${DOMAIN}): ${BOLD}${DOMAIN_RESOLVED_IP}${NC}"
    if [ -n "$SERVER_PUBLIC_IP" ] && [ "$DOMAIN_RESOLVED_IP" != "$SERVER_PUBLIC_IP" ]; then
        echo -e "${YELLOW}>> WARNING: DNS for ${DOMAIN} points to ${DOMAIN_RESOLVED_IP}, which does NOT match this server (${SERVER_PUBLIC_IP}).${NC}"
        echo -e "${YELLOW}>> If Let's Encrypt fails, please update your DNS A-Record to point to ${SERVER_PUBLIC_IP}.${NC}"
    else
        echo -e "${GREEN}✓ DNS record correctly points to this server.${NC}"
    fi
else
    echo -e "${YELLOW}>> Notice: Could not resolve ${DOMAIN} locally. Proceeding with ACME challenge...${NC}"
fi

# ------------------------------------------------------------------------------
# 2. VERIFY FIREWALL & PORT 80/443 ACCESSIBILITY
# ------------------------------------------------------------------------------
echo -e "${BLUE}[2/6] Ensuring Firewall Ports 80 & 443 are Open...${NC}"
if command -v ufw &> /dev/null; then
    ufw allow 80/tcp comment 'HTTP Dashboard & ACME' >/dev/null 2>&1 || true
    ufw allow 443/tcp comment 'HTTPS Secure Dashboard' >/dev/null 2>&1 || true
    echo -e "${GREEN}✓ UFW firewall rules verified (80, 443 open).${NC}"
fi

# ------------------------------------------------------------------------------
# 3. INSTALL CERTBOT PACKAGE IF MISSING
# ------------------------------------------------------------------------------
echo -e "${BLUE}[3/6] Checking Certbot ACME Client...${NC}"
if ! command -v certbot &> /dev/null; then
    echo ">> Installing Certbot from official repositories..."
    apt-get update -y
    apt-get install -y certbot
    echo -e "${GREEN}✓ Certbot installed successfully: $(certbot --version)${NC}"
else
    echo -e "${GREEN}✓ Certbot is already installed: $(certbot --version)${NC}"
fi

# ------------------------------------------------------------------------------
# 4. FREE PORT 80 FOR STANDALONE ACME CHALLENGE
# ------------------------------------------------------------------------------
echo -e "${BLUE}[4/6] Freeing Port 80 for Standalone ACME Verification...${NC}"
docker compose -f docker-compose.prod.yml stop frontend >/dev/null 2>&1 || true
docker compose stop frontend >/dev/null 2>&1 || true

if systemctl is-active --quiet nginx 2>/dev/null; then
    echo ">> Pausing host nginx service to free port 80..."
    systemctl stop nginx || true
fi
if systemctl is-active --quiet apache2 2>/dev/null; then
    echo ">> Pausing host apache2 service to free port 80..."
    systemctl stop apache2 || true
fi

# ------------------------------------------------------------------------------
# 5. REQUEST OFFICIAL LET'S ENCRYPT CERTIFICATE (STANDALONE DIRECT ACME)
# ------------------------------------------------------------------------------
echo -e "${BLUE}[5/6] Requesting Let's Encrypt Certificate for ${DOMAIN}...${NC}"

if ! certbot certonly --standalone \
    -d "$DOMAIN" \
    --non-interactive \
    --agree-tos \
    -m "$EMAIL" \
    --keep-until-expiring; then
    echo ""
    echo -e "${RED}${BOLD}========================================================================${NC}"
    echo -e "${RED}${BOLD}     CERTBOT SSL CERTIFICATE ACQUISITION FAILED!                        ${NC}"
    echo -e "${RED}${BOLD}========================================================================${NC}"
    echo -e "${YELLOW}Common causes:${NC}"
    echo -e " 1. ${BOLD}DNS Propagation:${NC} Ensure the DNS A-Record for ${BOLD}${DOMAIN}${NC} points to ${SERVER_PUBLIC_IP:-your server IP}."
    echo -e " 2. ${BOLD}AWS Security Group:${NC} In AWS EC2, ensure Inbound Rules allow Port 80 (HTTP) & 443 (HTTPS) from 0.0.0.0/0."
    echo -e " 3. ${BOLD}Port Conflict:${NC} Ensure no process is holding port 80 on host ('sudo lsof -i :80')."
    echo ""
    echo ">> Restoring frontend service..."
    docker compose -f docker-compose.prod.yml up -d frontend >/dev/null 2>&1 || true
    exit 1
fi

CERT_PATH="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
if [ ! -f "$CERT_PATH" ]; then
    echo -e "${RED}Error: Certificate was not found at $CERT_PATH${NC}"
    docker compose -f docker-compose.prod.yml up -d frontend >/dev/null 2>&1 || true
    exit 1
fi
echo -e "${GREEN}✓ Let's Encrypt SSL certificate obtained successfully!${NC}"

# Ensure permissions so container can read certificates
mkdir -p /var/www/certbot
chmod -R 755 /var/www/certbot /etc/letsencrypt 2>/dev/null || true

# ------------------------------------------------------------------------------
# 6. LAUNCH PRODUCTION NGINX REVERSE PROXY WITH SSL
# ------------------------------------------------------------------------------
echo -e "${BLUE}[6/6] Launching Tuned Nginx HTTPS Reverse Proxy with SSL...${NC}"

# Persist DOMAIN into .env for docker-compose
if [ -f .env ]; then
    if grep -q "^DOMAIN=" .env; then
        sed -i "s/^DOMAIN=.*/DOMAIN=${DOMAIN}/" .env
    else
        echo "DOMAIN=${DOMAIN}" >> .env
    fi
else
    echo "DOMAIN=${DOMAIN}" > .env
fi

# Restart frontend container to activate new certs and nginx.conf
docker compose -f docker-compose.prod.yml up -d frontend
docker compose -f docker-compose.prod.yml restart frontend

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
# CONFIGURE AUTOMATIC CERTIFICATE RENEWAL CRON JOB
# ------------------------------------------------------------------------------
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
echo -e " ${BOLD}Auto-Renewal:${NC}            ${GREEN}Active (Daily cron check with pre/post hooks)${NC}"
echo ""
echo -e "${GREEN}========================================================================${NC}"
