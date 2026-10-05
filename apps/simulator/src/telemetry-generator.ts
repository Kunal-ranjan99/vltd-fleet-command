import Redis from 'ioredis';
import * as net from 'net';
import { TelemetryPacket } from '@vltd/shared';

export class TelemetryGenerator {
  private redis: Redis;
  private isRunning = false;
  private intervalId: NodeJS.Timeout | null = null;
  private tcpSocket: net.Socket | null = null;
  private tcpConnected = false;
  private tcpHost: string;
  private tcpPort: number;

  // Active simulated vehicles moving along routes
  private vehicles: Array<{
    imei: string;
    lat: number;
    lon: number;
    heading: number;
    speed: number;
    ignition: boolean;
    routeIndex: number;
  }> = [];

  // Corridors in India
  private routes = [
    // NH48 Delhi - Gurugram - Jaipur
    [
      { lat: 28.6139, lon: 77.2090 },
      { lat: 28.4595, lon: 77.0266 },
      { lat: 28.2045, lon: 76.8245 },
      { lat: 27.8974, lon: 76.2812 },
      { lat: 27.3512, lon: 75.9812 },
      { lat: 26.9124, lon: 75.7873 },
    ],
    // Mumbai - Pune Expressway
    [
      { lat: 19.0760, lon: 72.8777 },
      { lat: 18.9894, lon: 73.1175 },
      { lat: 18.8456, lon: 73.2845 },
      { lat: 18.7557, lon: 73.4091 },
      { lat: 18.6412, lon: 73.6512 },
      { lat: 18.5204, lon: 73.8567 },
    ],
    // Bengaluru Ring Road & Hosur
    [
      { lat: 13.0358, lon: 77.5970 },
      { lat: 12.9716, lon: 77.5946 },
      { lat: 12.9141, lon: 77.6411 },
      { lat: 12.8399, lon: 77.6770 },
      { lat: 12.7409, lon: 77.8253 },
    ],
  ];

  constructor(
    redisUrl = process.env.REDIS_URL || 'redis://localhost:6379',
    tcpHost = process.env.TCP_GATEWAY_HOST || '127.0.0.1',
    tcpPort = parseInt(process.env.TCP_GATEWAY_PORT || '5001', 10),
  ) {
    this.redis = new Redis(redisUrl);
    this.tcpHost = tcpHost;
    this.tcpPort = tcpPort;
    this.connectTcp();
  }

  private connectTcp() {
    this.tcpSocket = new net.Socket();
    this.tcpSocket.setKeepAlive(true, 30000);

    this.tcpSocket.connect(this.tcpPort, this.tcpHost, () => {
      this.tcpConnected = true;
      console.log(`[Simulator TCP] Connected to Rust VLTD Gateway at ${this.tcpHost}:${this.tcpPort}`);
    });

    this.tcpSocket.on('data', (data) => {
      // Discard or log gateway ACKs ($ACK,OK#, etc.)
      const ackStr = data.toString().trim();
      if (Math.random() < 0.05) {
        console.log(`[Simulator TCP] Received ACK from Rust Gateway: ${ackStr}`);
      }
    });

    this.tcpSocket.on('error', (err) => {
      this.tcpConnected = false;
      // Suppress noisy ECONNREFUSED when gateway is spinning up
    });

    this.tcpSocket.on('close', () => {
      this.tcpConnected = false;
      // Reconnect after 3 seconds
      if (this.isRunning) {
        setTimeout(() => this.connectTcp(), 3000);
      }
    });
  }

  async init(simulatedCount = 200) {
    // Read active IMEIs from Redis set
    const activeImeis = await this.redis.smembers('vltd:active_imeis');
    const pool = activeImeis.length > 0 ? activeImeis : Array.from({ length: 50 }, (_, i) => `86024000000${String(i + 1).padStart(4, '0')}`);

    const count = Math.min(simulatedCount, pool.length);
    console.log(`[Telemetry Generator] Initializing simulation for ${count} vehicles from active whitelist pool...`);

    this.vehicles = [];
    for (let i = 0; i < count; i++) {
      const route = this.routes[i % this.routes.length];
      const startWp = route[0];
      const jitterLat = (Math.random() - 0.5) * 0.02;
      const jitterLon = (Math.random() - 0.5) * 0.02;

      this.vehicles.push({
        imei: pool[i],
        lat: startWp.lat + jitterLat,
        lon: startWp.lon + jitterLon,
        heading: Math.floor(Math.random() * 360),
        speed: i % 4 === 0 ? 0 : Math.floor(35 + Math.random() * 50),
        ignition: i % 4 !== 0,
        routeIndex: 0,
      });
    }
  }

  start(intervalMs = 2000) {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log(`[Telemetry Generator] Streaming packets over TCP :5001 & Redis every ${intervalMs}ms...`);

    this.intervalId = setInterval(async () => {
      await this.tick();
    }, intervalMs);
  }

  stop() {
    this.isRunning = false;
    if (this.intervalId) clearInterval(this.intervalId);
    if (this.tcpSocket) {
      this.tcpSocket.destroy();
    }
    this.redis.quit();
  }

  private async tick() {
    const now = new Date();
    const pipeline = this.redis.pipeline();

    // Pick 20-30 vehicles per tick to simulate distributed GPS transmissions
    const batchSize = Math.min(30, this.vehicles.length);
    const shuffled = [...this.vehicles].sort(() => 0.5 - Math.random()).slice(0, batchSize);

    const tcpPacketsToSend: string[] = [];

    // Format date DDMMYYYY and time HHMMSS for AIS-140 standard
    const day = String(now.getUTCDate()).padStart(2, '0');
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const year = String(now.getUTCFullYear());
    const dateStr = `${day}${month}${year}`;

    const hours = String(now.getUTCHours()).padStart(2, '0');
    const mins = String(now.getUTCMinutes()).padStart(2, '0');
    const secs = String(now.getUTCSeconds()).padStart(2, '0');
    const timeStr = `${hours}${mins}${secs}`;

    for (const v of shuffled) {
      // Move vehicle along route if moving
      if (v.ignition && v.speed > 0) {
        const rad = (v.heading * Math.PI) / 180;
        const delta = (v.speed / 3600) * 0.015; // rough coordinate displacement
        v.lat += delta * Math.cos(rad);
        v.lon += delta * Math.sin(rad);

        // Jitter heading slightly to simulate road curves
        v.heading = (v.heading + (Math.floor(Math.random() * 7) - 3) + 360) % 360;
      }

      const latFixed = Number(v.lat.toFixed(6));
      const lonFixed = Number(v.lon.toFixed(6));
      const speedFixed = v.speed.toFixed(1);
      const headingFixed = v.heading.toString();
      const ignitionVal = v.ignition ? '1' : '0';

      // 1. Generate Standard AIS-140 $PVT packet
      const pvtPayload = `PVT,1.0.0,VLTD01,FMW1,L,${v.imei},${latFixed},N,${lonFixed},E,${speedFixed},${headingFixed},${dateStr},${timeStr},${ignitionVal},1,12.6,4.1`;
      const pvtChecksum = computeAis140Checksum(pvtPayload);
      const pvtPacket = `$${pvtPayload}*${pvtChecksum}\r\n`;
      tcpPacketsToSend.push(pvtPacket);

      // 2. Intermittent Packet-Wise Generation:
      // If speed > 70 km/h: generate $ALT (Alert / Overspeed) packet
      if (v.speed > 70) {
        const altPayload = `ALT,1.0.0,VLTD01,FMW1,A,${v.imei},${latFixed},N,${lonFixed},E,${speedFixed},${headingFixed},${dateStr},${timeStr},1,1,12.5,4.0`;
        const altChecksum = computeAis140Checksum(altPayload);
        tcpPacketsToSend.push(`$${altPayload}*${altChecksum}\r\n`);
      }

      // If stopped: generate $HBD (Heartbeat Diagnostic) packet
      if (!v.ignition || v.speed === 0) {
        const hbdPayload = `HBD,1.0.0,VLTD01,FMW1,H,${v.imei},${latFixed},N,${lonFixed},E,0.0,0,${dateStr},${timeStr},0,1,12.8,4.2`;
        const hbdChecksum = computeAis140Checksum(hbdPayload);
        tcpPacketsToSend.push(`$${hbdPayload}*${hbdChecksum}\r\n`);
      }

      // Rare Panic SOS: 1 in 40 chance for a vehicle to simulate emergency button $EPB
      if (Math.random() < 0.025) {
        const epbPayload = `EPB,1.0.0,VLTD01,FMW1,E,${v.imei},${latFixed},N,${lonFixed},E,${speedFixed},${headingFixed},${dateStr},${timeStr},${ignitionVal},1,12.6,4.1`;
        const epbChecksum = computeAis140Checksum(epbPayload);
        tcpPacketsToSend.push(`$${epbPayload}*${epbChecksum}\r\n`);
      }

      // Fallback/parallel JSON telemetry packet for Redis stream
      const packet: TelemetryPacket = {
        schemaVersion: '1.0',
        eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        imei: v.imei,
        eventTime: now.toISOString(),
        receivedTime: now.toISOString(),
        coordinates: {
          latitude: latFixed,
          longitude: lonFixed,
          altitude: 210,
        },
        metrics: {
          speedKph: v.speed,
          headingDeg: v.heading,
          ignition: v.ignition,
          batteryVoltage: 12.6,
          satelliteCount: 14,
          gsmSignalDbm: -72,
        },
        metadata: {
          protocol: 'AIS140_TCP',
          firmware: 'v2.4.1',
        },
      };

      pipeline.xadd('vltd:telemetry:stream', '*', 'payload', JSON.stringify(packet));
    }

    // Send packets over TCP socket to Rust Gateway
    if (this.tcpConnected && this.tcpSocket && tcpPacketsToSend.length > 0) {
      this.tcpSocket.write(tcpPacketsToSend.join(''));
    }

    await pipeline.exec();
  }
}

/**
 * Standard AIS-140 / NMEA 8-bit XOR checksum calculator
 */
function computeAis140Checksum(content: string): string {
  let checksum = 0;
  for (let i = 0; i < content.length; i++) {
    checksum ^= content.charCodeAt(i);
  }
  return checksum.toString(16).toUpperCase().padStart(2, '0');
}
