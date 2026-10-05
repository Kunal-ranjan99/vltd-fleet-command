# ========================================================
# FleetCommand Angular 19 SPA - Production Dockerfile
# ========================================================

# Stage 1: Build Angular Application
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Copy package manifests
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/frontend/package.json ./apps/frontend/

# Build shared package first
COPY packages/shared ./packages/shared
RUN cd packages/shared && npm install && npm run build

# Install frontend dependencies
WORKDIR /app/apps/frontend
RUN npm install

# Copy frontend source files
COPY apps/frontend ./

# Build Angular Production Distribution
RUN npm run build

# Stage 2: Nginx Reverse Proxy & Static Host
FROM nginx:alpine AS runner

# Remove default nginx config
RUN rm -f /etc/nginx/conf.d/default.conf

# Copy production Nginx reverse proxy configuration
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Copy built Angular distribution from builder stage
COPY --from=builder /app/apps/frontend/dist/frontend/browser /usr/share/nginx/html

EXPOSE 80 443

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
