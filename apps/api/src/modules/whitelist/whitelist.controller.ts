import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { WhitelistService } from './whitelist.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('whitelist')
export class WhitelistController {
  constructor(private readonly whitelistService: WhitelistService) {}

  @Get('requests')
  getRequests(@Query() query: any) {
    return this.whitelistService.getRequests(query);
  }

  @Post('draft')
  saveDraft(@Body() body: any, @Request() req: any) {
    return this.whitelistService.saveDraft({
      deviceId: body.deviceId,
      step: body.step || 1,
      draftData: body.draftData,
      idempotencyKey: body.idempotencyKey,
      userId: req.user.id,
    });
  }

  @Post('submit')
  submitStepper(@Body() body: any, @Request() req: any) {
    return this.whitelistService.submitStepper({
      requestId: body.requestId,
      idempotencyKey: body.idempotencyKey,
      userId: req.user.id,
      autoApprove: body.autoApprove ?? true,
      approvalReason: body.approvalReason,
    });
  }

  @Put('requests/:id/reject')
  rejectRequest(@Param('id') id: string, @Body() body: { reason: string }, @Request() req: any) {
    return this.whitelistService.rejectRequest(id, body.reason, req.user.id);
  }

  @Put('revoke/:deviceId')
  revokeDevice(@Param('deviceId') deviceId: string, @Body() body: { reason: string }, @Request() req: any) {
    return this.whitelistService.revokeDevice(deviceId, body.reason, req.user.id);
  }

  @Post('reconcile')
  reconcileRedis() {
    return this.whitelistService.reconcileRedisWhitelist();
  }

  @Get('certificate/:deviceId')
  getCertificateData(@Param('deviceId') deviceId: string) {
    return this.whitelistService.getCertificateData(deviceId);
  }
}

