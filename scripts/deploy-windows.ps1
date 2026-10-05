# ==============================================================================
# Production Setup & Deployment Script for VLTD Rust TCP Gateway (Windows)
# Supports: Windows 10/11 / Windows Server with Docker Desktop or Native PowerShell
# ==============================================================================

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "   VLTD Rust TCP Gateway & Telemetry Pipeline Deployment (Win)    " -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$RootDir = Split-Path -Parent $ScriptDir

Set-Location $RootDir

# 1. Verify Docker Availability
Write-Host "`n[1/4] Checking Docker environment..." -ForegroundColor Yellow
if (Get-Command docker -ErrorAction SilentlyContinue) {
    $dockerVer = docker --version
    Write-Host ">> Docker is available: $dockerVer" -ForegroundColor Green
} else {
    Write-Host ">> Error: Docker is not installed or not in PATH." -ForegroundColor Red
    Write-Host "   Please install Docker Desktop for Windows: https://www.docker.com/products/docker-desktop/"
    exit 1
}

# 2. Build Rust Gateway Docker Image
Write-Host "`n[2/4] Building vltd-gateway image (Rust multi-stage release)..." -ForegroundColor Yellow
docker build -t vltd-gateway:latest ./apps/vltd-gateway
if ($LASTEXITCODE -ne 0) {
    Write-Host ">> Docker build failed!" -ForegroundColor Red
    exit 1
}
Write-Host ">> Image 'vltd-gateway:latest' built successfully." -ForegroundColor Green

# 3. Ensure Networks and Services are Running
Write-Host "`n[3/4] Launching PostgreSQL, Redis, and VLTD Rust Gateway..." -ForegroundColor Yellow

# Ensure docker-compose infrastructure is up
docker compose up -d postgres redis

# Check if vltd-gateway container is already running
$existing = docker ps -q -f name=vltd-gateway
if ($existing) {
    Write-Host ">> Stopping and replacing existing vltd-gateway container..."
    docker stop vltd-gateway | Out-Null
    docker rm vltd-gateway | Out-Null
}

# Run the container attached to the compose network
docker run -d `
    --name vltd-gateway `
    --network vltd-fleet-command_default `
    -p 5001:5001 `
    -p 8080:8080 `
    -e REDIS_URL=redis://vltd-redis:6379 `
    -e RUST_LOG=vltd_gateway=info,tower_http=info `
    --restart always `
    vltd-gateway:latest | Out-Null

Start-Sleep -Seconds 2

# 4. Verify Gateway Health and Test Ingestion
Write-Host "`n[4/4] Verifying Gateway Services..." -ForegroundColor Yellow
try {
    $health = Invoke-RestMethod -Uri "http://localhost:8080/health" -Method Get -TimeoutSec 3
    Write-Host ">> Axum HTTP API is HEALTHY on port 8080:" -ForegroundColor Green
    $health | Format-List
} catch {
    Write-Host ">> Notice: Gateway is still starting up: $_" -ForegroundColor DarkYellow
}

# Quick Test Packet Transmission
Write-Host "`nSending test AIS-140 $PVT packet to TCP port 5001..." -ForegroundColor Yellow
try {
    $client = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 5001)
    $stream = $client.GetStream()
    $writer = New-Object System.IO.StreamWriter($stream)
    $reader = New-Object System.IO.StreamReader($stream)

    $testPacket = "`$PVT,1.0.0,VLTD01,FMW1,L,860249999999999,28.6139,N,77.2090,E,55.0,90,26092026,120000,1,1,12.6,4.1*4A`n"
    $writer.Write($testPacket)
    $writer.Flush()
    $ack = $reader.ReadLine()
    Write-Host ">> Transmission Successful! Received ACK: $ack" -ForegroundColor Green
    $client.Close()
} catch {
    Write-Host ">> Error sending test packet: $_" -ForegroundColor Red
}

Write-Host "`n==================================================================" -ForegroundColor Cyan
Write-Host "   Deployment Ready!                                              " -ForegroundColor Cyan
Write-Host "   - TCP Port 5001 : Ingestion Gateway (accepts AIS-140 devices)  " -ForegroundColor Green
Write-Host "   - HTTP Port 8080: Gateway API (http://localhost:8080/devices)  " -ForegroundColor Green
Write-Host "   - API Port 3000 : NestJS API (http://localhost:3000/api)       " -ForegroundColor Green
Write-Host "   - Frontend 4200 : Angular UI (http://localhost:4200)           " -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Cyan
