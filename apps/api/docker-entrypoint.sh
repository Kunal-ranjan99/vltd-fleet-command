#!/bin/sh
set -e

echo "=========================================================="
echo " [FleetCommand API] Starting Container Initialization...  "
echo "=========================================================="

# 1. Wait for PostgreSQL
echo "==> Waiting for PostgreSQL database connection..."
MAX_TRIES=30
COUNT=0
until npx prisma db push --skip-generate; do
  COUNT=$((COUNT + 1))
  if [ $COUNT -ge $MAX_TRIES ]; then
    echo "ERROR: Database connection timed out after $MAX_TRIES attempts."
    exit 1
  fi
  echo "Database is still initializing... waiting 2s (Attempt $COUNT/$MAX_TRIES)"
  sleep 2
done

echo "==> PostgreSQL schema synchronized successfully via Prisma."

# 2. Seed database if root tenant does not exist
echo "==> Checking database initialization state..."
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function check() {
  try {
    const org = await prisma.organization.findUnique({ where: { id: 'org_fleetcommand_root' } });
    if (!org) {
      console.log('==> Initial root organization not found. Running seed script...');
      require('child_process').execSync('node dist/apps/api/src/prisma/seed.js || npx ts-node src/prisma/seed.ts', { stdio: 'inherit' });
    } else {
      console.log('==> Root organization verified: ' + org.name);
    }
  } catch (err) {
    console.warn('Seed verification warning:', err.message);
  } finally {
    await prisma.\$disconnect();
  }
}
check();
" || true

echo "==> Launching FleetCommand API server..."
exec "$@"
