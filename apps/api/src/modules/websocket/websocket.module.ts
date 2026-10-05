import { Module } from '@nestjs/common';
import { TelemetryGateway } from './telemetry.gateway';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  providers: [TelemetryGateway],
  exports: [TelemetryGateway],
})
export class WebsocketModule {}
