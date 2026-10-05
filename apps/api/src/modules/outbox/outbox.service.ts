import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

@Injectable()
export class OutboxService implements OnModuleInit {
  private readonly logger = new Logger(OutboxService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  onModuleInit() {
    // Run outbox polling every 5 seconds
    this.timer = setInterval(() => {
      this.processOutboxBatch().catch((err) => {
        this.logger.error('Error processing transactional outbox batch', err);
      });
    }, 5000);
  }

  async processOutboxBatch(): Promise<number> {
    const pendingEvents = await this.prisma.transactionalOutbox.findMany({
      where: { status: 'PENDING' },
      take: 50,
      orderBy: { createdAt: 'asc' },
    });

    if (pendingEvents.length === 0) return 0;

    let processedCount = 0;
    for (const evt of pendingEvents) {
      try {
        if (evt.aggregateType === 'WHITELIST') {
          const imei = evt.aggregateId;
          if (evt.eventType === 'ADMIT') {
            await this.redisService.addActiveImei(imei);
            await this.prisma.whitelistRequest.updateMany({
              where: { device: { imei } },
              data: { redisSyncStatus: 'SYNCHRONIZED' },
            });
          } else if (evt.eventType === 'REVOKE') {
            await this.redisService.removeActiveImei(imei);
            await this.prisma.whitelistRequest.updateMany({
              where: { device: { imei } },
              data: { redisSyncStatus: 'SYNCHRONIZED' },
            });
          }
        }

        await this.prisma.transactionalOutbox.update({
          where: { id: evt.id },
          data: { status: 'PROCESSED', processedAt: new Date() },
        });
        processedCount++;
      } catch (err: any) {
        this.logger.error(`Failed to process outbox event ${evt.id}: ${err.message}`);
        await this.prisma.transactionalOutbox.update({
          where: { id: evt.id },
          data: {
            retryCount: { increment: 1 },
            error: err.message,
            status: evt.retryCount >= 5 ? 'FAILED' : 'PENDING',
          },
        });
      }
    }

    return processedCount;
  }
}
