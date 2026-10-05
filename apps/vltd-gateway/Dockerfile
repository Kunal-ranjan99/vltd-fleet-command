# Stage 1: Build binary with dependency caching
FROM rust:latest AS builder

WORKDIR /usr/src/vltd-gateway

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Cache dependency layer
COPY Cargo.toml ./
RUN mkdir src && echo "fn main() {}" > src/main.rs
RUN cargo build --release
RUN rm -rf src

# Copy real source code and build production release
COPY src ./src
RUN touch src/main.rs && cargo build --release

# Stage 2: Minimal runtime image
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /usr/src/vltd-gateway/target/release/vltd-gateway /usr/local/bin/vltd-gateway

ENV TCP_PORT=5001 \
    HTTP_PORT=8080 \
    REDIS_URL=redis://redis:6379 \
    INFLUXDB_URL=http://influxdb:8086 \
    RUST_LOG=vltd_gateway=info,tower_http=info

EXPOSE 5001 8080

HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

ENTRYPOINT ["/usr/local/bin/vltd-gateway"]
