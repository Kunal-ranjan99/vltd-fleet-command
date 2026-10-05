import { Module } from '@nestjs/common';
import { MastersService } from './masters.service';
import { MastersController } from './masters.controller';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  providers: [MastersService, PrismaService],
  controllers: [MastersController],
  exports: [MastersService],
})
export class MastersModule {}
