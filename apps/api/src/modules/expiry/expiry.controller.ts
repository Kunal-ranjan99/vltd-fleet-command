import { Controller, Get, Post, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ExpiryService } from './expiry.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('expiry')
export class ExpiryController {
  constructor(private readonly expiryService: ExpiryService) {}

  @Get('center')
  getExpiryCenterData(@Query() query: any) {
    return this.expiryService.getExpiryCenterData(query);
  }

  @Get('whatsapp-preview/:deviceId')
  prepareWhatsAppReminder(@Param('deviceId') deviceId: string, @Request() req: any) {
    return this.expiryService.prepareWhatsAppReminder(deviceId, req.user?.id);
  }

  @Post('whatsapp-share-log')
  logWhatsAppShareOpened(@Body() body: any, @Request() req: any) {
    return this.expiryService.logWhatsAppShareOpened({
      ...body,
      userId: req.user.id,
    });
  }

  @Post('whatsapp-automated-campaign')
  runAutomatedCampaign(@Body() body: any, @Request() req: any) {
    return this.expiryService.runAutomatedWhatsAppCampaign({
      ...body,
      userId: req.user?.id,
    });
  }

  @Get('whatsapp-campaign-stats')
  getCampaignStats() {
    return this.expiryService.getWhatsAppCampaignStats();
  }

  @Post('call-logs')
  logCall(@Body() body: any, @Request() req: any) {
    return this.expiryService.logCall(body, req.user);
  }

  @Get('call-logs/:customerId')
  getCallHistory(@Param('customerId') customerId: string) {
    return this.expiryService.getCallHistory(customerId);
  }
}

