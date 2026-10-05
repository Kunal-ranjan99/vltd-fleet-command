import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public client: Redis;
  private readonly WHITELIST_SET_KEY = 'vltd:active_imeis';
  private readonly TELEMETRY_STREAM_KEY = 'vltd:telemetry:stream';

  constructor() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });
  }

  async onModuleInit() {
    this.client.on('connect', () => this.logger.log('Connected to Redis'));
    this.client.on('error', (err) => this.logger.error('Redis error', err));
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  // Exact Whitelist operations (used by Rust server handshake)
  async addActiveImei(imei: string): Promise<number> {
    return this.client.sadd(this.WHITELIST_SET_KEY, imei);
  }

  async removeActiveImei(imei: string): Promise<number> {
    return this.client.srem(this.WHITELIST_SET_KEY, imei);
  }

  async isImeiActive(imei: string): Promise<boolean> {
    const result = await this.client.sismember(this.WHITELIST_SET_KEY, imei);
    return result === 1;
  }

  async getAllActiveImeis(): Promise<string[]> {
    return this.client.smembers(this.WHITELIST_SET_KEY);
  }

  async getActiveImeiCount(): Promise<number> {
    return this.client.scard(this.WHITELIST_SET_KEY);
  }

  // Telemetry Stream publishing
  async publishTelemetry(packet: any): Promise<string> {
    return this.client.xadd(
      this.TELEMETRY_STREAM_KEY,
      '*',
      'payload',
      JSON.stringify(packet)
    );
  }

  // Health check
  async ping(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
