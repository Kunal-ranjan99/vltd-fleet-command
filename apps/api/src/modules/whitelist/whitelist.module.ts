import { Module } from '@nestjs/common';
import { WhitelistService } from './whitelist.service';
import { WhitelistController } from './whitelist.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

@Module({
  providers: [WhitelistService, PrismaService, RedisService],
  controllers: [WhitelistController],
  exports: [WhitelistService],
})
export class WhitelistModule {}
