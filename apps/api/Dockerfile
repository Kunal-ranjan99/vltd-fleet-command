# ========================================================
# FleetCommand NestJS API - Production Dockerfile
# ========================================================

# Stage 1: Build Shared Package and API
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Install native build tools for bcrypt and openssl
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    openssl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace package manifests
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

# Build shared package first
COPY packages/shared ./packages/shared
RUN cd packages/shared && npm install && npm run build

# Install API dependencies
WORKDIR /app/apps/api
RUN npm install

# Copy API source and Prisma schema
COPY apps/api ./

# Generate Prisma Client
RUN npx prisma generate

# Build NestJS production distribution
RUN npm run build

# Stage 2: Minimal Production Image
FROM node:20-bookworm-slim AS runner

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy built application and dependencies
COPY --from=builder /app /app

WORKDIR /app/apps/api

EXPOSE 3000

ENV NODE_ENV=production \
    PORT=3000

# Copy and set execution permissions on entrypoint script
COPY apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD curl -f http://localhost:3000/api/masters/states || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "dist/apps/api/src/main.js"]
