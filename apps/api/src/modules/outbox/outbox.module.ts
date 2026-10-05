import { Module } from '@nestjs/common';
import { OutboxService } from './outbox.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

@Module({
  providers: [OutboxService, PrismaService, RedisService],
  exports: [OutboxService],
})
export class OutboxModule {}
