# Stage 1: Build binary with dependency caching (pinned version + low-RAM settings)
FROM rust:1.85-bookworm AS builder

WORKDIR /usr/src/vltd-gateway

# Prevent RAM exhaustion / swap thrashing on low-memory EC2 instances
ENV CARGO_BUILD_JOBS=1 \
    CARGO_PROFILE_RELEASE_LTO=false \
    CARGO_PROFILE_RELEASE_OPT_LEVEL=2 \
    CARGO_PROFILE_RELEASE_DEBUG=0 \
    CARGO_INCREMENTAL=0

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Cache dependency layer
COPY Cargo.toml ./
RUN mkdir src && echo "fn main() {}" > src/main.rs
RUN cargo build --release --jobs 1
RUN rm -rf src

# Copy real source code and build production release
COPY src ./src
RUN touch src/main.rs && cargo build --release --jobs 1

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
