#!/bin/sh
set -e

mkdir -p /var/www/certbot
mkdir -p /etc/ssl/vltd

TARGET_DOMAIN="${DOMAIN:-fleet.novaiq.in}"

# 1. Search for official Let's Encrypt certificates mounted from host
if [ -f "/etc/letsencrypt/live/${TARGET_DOMAIN}/fullchain.pem" ] && [ -f "/etc/letsencrypt/live/${TARGET_DOMAIN}/privkey.pem" ]; then
    echo ">> Found official Let's Encrypt certificate for ${TARGET_DOMAIN}"
    cp -L "/etc/letsencrypt/live/${TARGET_DOMAIN}/fullchain.pem" /etc/ssl/vltd/cert.pem
    cp -L "/etc/letsencrypt/live/${TARGET_DOMAIN}/privkey.pem" /etc/ssl/vltd/key.pem
elif [ -f /etc/letsencrypt/live/fleet.novaiq.in/fullchain.pem ] && [ -f /etc/letsencrypt/live/fleet.novaiq.in/privkey.pem ]; then
    echo ">> Found official Let's Encrypt certificate for fleet.novaiq.in"
    cp -L /etc/letsencrypt/live/fleet.novaiq.in/fullchain.pem /etc/ssl/vltd/cert.pem
    cp -L /etc/letsencrypt/live/fleet.novaiq.in/privkey.pem /etc/ssl/vltd/key.pem
elif [ -f /etc/letsencrypt/live/cc.novaiq.in/fullchain.pem ] && [ -f /etc/letsencrypt/live/cc.novaiq.in/privkey.pem ]; then
    echo ">> Found official Let's Encrypt certificate for cc.novaiq.in"
    cp -L /etc/letsencrypt/live/cc.novaiq.in/fullchain.pem /etc/ssl/vltd/cert.pem
    cp -L /etc/letsencrypt/live/cc.novaiq.in/privkey.pem /etc/ssl/vltd/key.pem
elif [ -d /etc/letsencrypt/live ]; then
    FIRST_CERT=$(find /etc/letsencrypt/live -name "fullchain.pem" 2>/dev/null | head -n 1)
    if [ -n "$FIRST_CERT" ]; then
        CERT_DIR=$(dirname "$FIRST_CERT")
        echo ">> Found Let's Encrypt certificate in $CERT_DIR"
        cp -L "$CERT_DIR/fullchain.pem" /etc/ssl/vltd/cert.pem
        cp -L "$CERT_DIR/privkey.pem" /etc/ssl/vltd/key.pem
    fi
fi

# 2. If no certificate exists yet, generate temporary self-signed cert so Nginx boots cleanly on 443
if [ ! -f /etc/ssl/vltd/cert.pem ] || [ ! -f /etc/ssl/vltd/key.pem ]; then
    echo ">> Generating initial fallback SSL certificate for ${TARGET_DOMAIN}..."
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
        -keyout /etc/ssl/vltd/key.pem \
        -out /etc/ssl/vltd/cert.pem \
        -subj "/CN=${TARGET_DOMAIN}" 2>/dev/null
fi

chmod 644 /etc/ssl/vltd/*.pem 2>/dev/null || true

exec "$@"
