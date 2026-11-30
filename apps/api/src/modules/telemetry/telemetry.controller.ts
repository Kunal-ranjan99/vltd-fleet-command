import { Controller, Get, Post, Delete, Param, Query, Body, UseGuards, Request } from '@nestjs/common';
import { TelemetryService } from './telemetry.service';
import { JwtAuthGuard, Public } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  @Get('geofences')
  getGeofences(@Request() req: any) {
    return this.telemetryService.getGeofences(req.user?.organizationId);
  }

  @Post('geofences')
  createGeofence(@Body() body: any, @Request() req: any) {
    return this.telemetryService.createGeofence({
      ...body,
      organizationId: req.user?.organizationId,
    });
  }

  @Delete('geofences/:id')
  deleteGeofence(@Param('id') id: string) {
    return this.telemetryService.deleteGeofence(id);
  }

  @Get('latest')
  getLatestPositions(@Query() query: any, @Request() req: any) {
    return this.telemetryService.getLatestPositions({ ...query, user: req.user });
  }

  @Get('reports')
  getFleetReport(@Query() query: any, @Request() req: any) {
    return this.telemetryService.getFleetReport({ ...query, user: req.user });
  }

  @Get('track/:deviceId')
  getDeviceTrack(
    @Param('deviceId') deviceId: string,
    @Query('startTime') startTime?: string,
    @Query('endTime') endTime?: string,
    @Request() req?: any,
  ) {
    return this.telemetryService.getDeviceTrackHistory(deviceId, startTime, endTime, req?.user);
  }

  // Rust TCP Gateway status and health check
  @Public()
  @Get('gateway-status')
  getGatewayStatus() {
    return this.telemetryService.getGatewayStatus();
  }

  // Packet-wise inspection for a single device (e.g. PVT, EPB, ALT, HBD packets from Rust Gateway)
  @Public()
  @Get('device-packets/:imei')
  getDevicePackets(@Param('imei') imei: string) {
    return this.telemetryService.getDevicePackets(imei);
  }

  // Historical raw packet stream for a device
  @Public()
  @Get('device-history/:imei')
  getDeviceHistory(
    @Param('imei') imei: string,
    @Query('packetType') packetType?: string,
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 50;
    return this.telemetryService.getDevicePacketHistory(imei, packetType, limitNum);
  }

  // Live TCP incoming stream (strictly latest 10 records, zero disk logging)
  @Public()
  @Get('tcp-stream')
  getTcpStream(@Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.telemetryService.getRecentTcpPackets(limitNum);
  }

  // Inject sample AIS-140 packet for live connection verification
  @Public()
  @Post('tcp-stream/test-packet')
  sendTestTcpPacket(@Body() body: { packet?: string }) {
    return this.telemetryService.injectTestPacket(body?.packet);
  }

  // Unlisted hardware queue: active transmitting devices in Redis not yet admitted in PostgreSQL
  @Public()
  @Get('unlisted-devices')
  getUnlistedDevices() {
    return this.telemetryService.getUnlistedDevices();
  }

  // Dismiss / Reject an unlisted device from hardware staging queue
  @Public()
  @Delete('unlisted-devices/:imei')
  dismissUnlistedDevice(@Param('imei') imei: string) {
    return this.telemetryService.dismissUnlistedDevice(imei);
  }

  // Benchmark endpoint
  @Get('benchmark-10k')
  get10kBenchmark() {
    return this.telemetryService.generate10kBenchmarkPoints();
  }
}
