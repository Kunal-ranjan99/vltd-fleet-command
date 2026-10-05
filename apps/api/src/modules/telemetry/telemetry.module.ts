import { Module } from '@nestjs/common';
import { TelemetryService } from './telemetry.service';
import { TelemetryController } from './telemetry.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

@Module({
  providers: [TelemetryService, PrismaService, RedisService],
  controllers: [TelemetryController],
  exports: [TelemetryService],
})
export class TelemetryModule {}
