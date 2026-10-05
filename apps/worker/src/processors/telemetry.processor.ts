import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { validateTelemetryPacket, TelemetryPacket } from '@vltd/shared';

const STREAM_KEY = 'vltd:telemetry:stream';
const CONSUMER_GROUP = 'vltd_ingest_group';
const CONSUMER_NAME = 'worker_node_1';

export class TelemetryProcessor {
  private redis: Redis;
  private prisma: PrismaClient;
  private isRunning = false;

  constructor(redisUrl = 'redis://localhost:6379', prismaClient: PrismaClient) {
    this.redis = new Redis(redisUrl);
    this.prisma = prismaClient;
  }

  async start() {
    this.isRunning = true;
    console.log('[Worker: Telemetry Processor] Initializing Redis Stream consumer group...');

    // Create consumer group if not exists
    try {
      await this.redis.xgroup('CREATE', STREAM_KEY, CONSUMER_GROUP, '0', 'MKSTREAM');
      console.log(`[Worker: Telemetry Processor] Consumer group '${CONSUMER_GROUP}' created.`);
    } catch (err: any) {
      if (!err.message.includes('BUSYGROUP')) {
        console.warn(`[Worker: Telemetry Processor] Group check note: ${err.message}`);
      }
    }

    this.runLoop().catch(console.error);
  }

  private async runLoop() {
    while (this.isRunning) {
      try {
        // Read stream batch
        const response: any = await this.redis.xreadgroup(
          'GROUP',
          CONSUMER_GROUP,
          CONSUMER_NAME,
          'COUNT',
          50,
          'BLOCK',
          2000,
          'STREAMS',
          STREAM_KEY,
          '>',
        );

        if (!response || response.length === 0) continue;

        const streamEntries = response[0][1];
        if (!streamEntries || streamEntries.length === 0) continue;

        const ackIds: string[] = [];

        for (const [id, fields] of streamEntries) {
          ackIds.push(id);
          try {
            // Find payload field
            let payloadStr = '';
            for (let i = 0; i < fields.length; i += 2) {
              if (fields[i] === 'payload') {
                payloadStr = fields[i + 1];
                break;
              }
            }

            if (!payloadStr) continue;
            const packet: TelemetryPacket = JSON.parse(payloadStr);

            const validation = validateTelemetryPacket(packet);
            if (!validation.valid) {
              console.warn(`[Worker] Poison telemetry dropped: ${validation.error}`);
              continue;
            }

            // Find device in PostgreSQL
            const device = await this.prisma.device.findUnique({
              where: { imei: packet.imei },
              include: { latestPosition: true },
            });

            if (!device) continue;

            const packetTime = new Date(packet.eventTime);

            // Out-of-order check
            const isNewer =
              !device.latestPosition ||
              packetTime.getTime() > device.latestPosition.eventTime.getTime();

            if (isNewer) {
              await this.prisma.latestDevicePosition.upsert({
                where: { deviceId: device.id },
                create: {
                  deviceId: device.id,
                  latitude: packet.coordinates.latitude,
                  longitude: packet.coordinates.longitude,
                  speedKph: packet.metrics.speedKph || 0,
                  headingDeg: packet.metrics.headingDeg || 0,
                  ignition: packet.metrics.ignition || false,
                  batteryVoltage: packet.metrics.batteryVoltage,
                  satelliteCount: packet.metrics.satelliteCount,
                  eventTime: packetTime,
                  receivedTime: new Date(packet.receivedTime),
                  connectivityStatus: 'ONLINE',
                },
                update: {
                  latitude: packet.coordinates.latitude,
                  longitude: packet.coordinates.longitude,
                  speedKph: packet.metrics.speedKph || 0,
                  headingDeg: packet.metrics.headingDeg || 0,
                  ignition: packet.metrics.ignition || false,
                  batteryVoltage: packet.metrics.batteryVoltage,
                  satelliteCount: packet.metrics.satelliteCount,
                  eventTime: packetTime,
                  receivedTime: new Date(packet.receivedTime),
                  connectivityStatus: 'ONLINE',
                },
              });
            }

            // Archive to history for route playback
            await this.prisma.telemetryHistory.create({
              data: {
                deviceId: device.id,
                latitude: packet.coordinates.latitude,
                longitude: packet.coordinates.longitude,
                speedKph: packet.metrics.speedKph || 0,
                headingDeg: packet.metrics.headingDeg || 0,
                ignition: packet.metrics.ignition || false,
                batteryVoltage: packet.metrics.batteryVoltage,
                satelliteCount: packet.metrics.satelliteCount,
                eventTime: packetTime,
                receivedTime: new Date(packet.receivedTime),
              },
            });
          } catch (err: any) {
            console.error(`[Worker] Error processing telemetry entry ${id}:`, err.message);
          }
        }

        // Acknowledge processed stream entries
        if (ackIds.length > 0) {
          await this.redis.xack(STREAM_KEY, CONSUMER_GROUP, ...ackIds);
        }
      } catch (err: any) {
        if (this.isRunning) {
          console.error('[Worker] Stream read error:', err.message);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
    }
  }

  stop() {
    this.isRunning = false;
    this.redis.quit();
  }
}
