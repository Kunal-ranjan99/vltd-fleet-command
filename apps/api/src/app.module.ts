import { Module } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './common/redis.service';
import { AuthModule } from './modules/auth/auth.module';
import { MastersModule } from './modules/masters/masters.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { WhitelistModule } from './modules/whitelist/whitelist.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ExpiryModule } from './modules/expiry/expiry.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { TelemetryModule } from './modules/telemetry/telemetry.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { OutboxModule } from './modules/outbox/outbox.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    AuthModule,
    MastersModule,
    InventoryModule,
    WhitelistModule,
    CustomersModule,
    ExpiryModule,
    PaymentsModule,
    TelemetryModule,
    WebsocketModule,
    DashboardModule,
    OutboxModule,
    AdminModule,
  ],
  providers: [PrismaService, RedisService],
  exports: [PrismaService, RedisService],
})
export class AppModule {}
