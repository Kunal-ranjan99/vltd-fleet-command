import { Module } from '@nestjs/common';
import { ExpiryService } from './expiry.service';
import { ExpiryController } from './expiry.controller';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  providers: [ExpiryService, PrismaService],
  controllers: [ExpiryController],
  exports: [ExpiryService],
})
export class ExpiryModule {}
