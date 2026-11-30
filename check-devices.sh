#!/usr/bin/env bash
# ==============================================================================
# FleetCommand AIS-140 Live Device Connection Inspector
# Inspects real-time hardware connections on Port 5001 & Gateway status
# ==============================================================================

set -u

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${CYAN}${BOLD}"
echo "========================================================================"
echo "    FLEETCOMMAND AIS-140 REAL-TIME HARDWARE CONNECTION INSPECTOR       "
echo "========================================================================"
echo -e "${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "$(pwd)")"
cd "$SCRIPT_DIR"

# 1. Active TCP Sockets on Port 5001
echo -e "${BLUE}[1/5] Checking Active TCP Connections on Port 5001...${NC}"
SOCKETS=$(ss -tnp '( dport = :5001 or sport = :5001 )' 2>/dev/null || netstat -tnp 2>/dev/null | grep :5001 || true)

if [ -n "$SOCKETS" ]; then
    echo -e "${GREEN}✓ Active connections detected on port 5001:${NC}"
    echo "$SOCKETS"
else
    echo -e "${YELLOW}>> No active TCP sockets currently connected to port 5001.${NC}"
    echo -e "   Check: Is the GPS hardware powered on and configured with IP 16.4.6.23:5001?"
fi
echo ""

# 2. Query Gateway Health & Metrics API
echo -e "${BLUE}[2/5] Querying Rust Ingestion Gateway Internal State (Port 8080)...${NC}"
HEALTH_JSON=$(curl -s --connect-timeout 2 http://127.0.0.1:8080/health 2>/dev/null || echo "")
if [ -n "$HEALTH_JSON" ]; then
    echo -e " • Gateway Status: ${GREEN}${HEALTH_JSON}${NC}"
else
    echo -e "${RED}>> Could not reach Gateway HTTP API on port 8080.${NC}"
fi
echo ""

# 3. Active Devices in Redis
echo -e "${BLUE}[3/5] Active Devices Ingested in Redis ('devices:active')...${NC}"
ACTIVE_DEVICES=$(docker compose -f docker-compose.prod.yml exec -T redis redis-cli smembers "devices:active" 2>/dev/null || docker exec vltd-redis redis-cli smembers "devices:active" 2>/dev/null || echo "")
if [ -n "$ACTIVE_DEVICES" ]; then
    echo -e "${GREEN}✓ Tracked IMEIs in Redis:${NC}"
    echo "$ACTIVE_DEVICES"
else
    echo -e "${YELLOW}>> No devices currently in Redis 'devices:active' set.${NC}"
fi
echo ""

# 4. Recent Raw Packets Buffer
echo -e "${BLUE}[4/5] Inspecting Latest Raw Packets Received...${NC}"
RECENT_PKTS=$(docker compose -f docker-compose.prod.yml exec -T redis redis-cli lrange "vltd:recent_tcp_packets" 0 4 2>/dev/null || docker exec vltd-redis redis-cli lrange "vltd:recent_tcp_packets" 0 4 2>/dev/null || echo "")
if [ -n "$RECENT_PKTS" ]; then
    echo "$RECENT_PKTS"
else
    echo -e "${YELLOW}>> No packets found in rolling buffer.${NC}"
fi
echo ""

# 5. Live Gateway Container Logs
echo -e "${BLUE}[5/5] Latest Rust Gateway Logs (Last 25 Lines)...${NC}"
docker compose -f docker-compose.prod.yml logs --tail 25 vltd-gateway 2>/dev/null || docker logs --tail 25 vltd-gateway 2>/dev/null || true
echo ""

# 6. Live Packet Sniffer Instructions
echo -e "${CYAN}========================================================================${NC}"
echo -e "${BOLD}To watch incoming raw network packets LIVE as they hit port 5001, run:${NC}"
echo -e "   ${GREEN}sudo tcpdump -i any -nn -X -s 0 port 5001${NC}"
echo ""
echo -e "${BOLD}To follow live Rust gateway decoding in real-time, run:${NC}"
echo -e "   ${GREEN}docker compose -f docker-compose.prod.yml logs -f vltd-gateway${NC}"
echo -e "${CYAN}========================================================================${NC}"
