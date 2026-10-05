import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Res, Request } from '@nestjs/common';
import { Response } from 'express';
import { InventoryService } from './inventory.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('devices')
  getDevices(@Query() query: any) {
    return this.inventoryService.getDevices(query);
  }

  @Get('devices/:id')
  getDeviceById(@Param('id') id: string) {
    return this.inventoryService.getDeviceById(id);
  }

  @Post('devices')
  createDevice(@Body() body: any) {
    return this.inventoryService.createDevice(body);
  }

  @Put('devices/:id/correct')
  correctDeviceIdentifiers(@Param('id') id: string, @Body() body: any, @Request() req: any) {
    return this.inventoryService.correctDeviceIdentifiers(id, {
      newImei: body.newImei,
      newSerialNumber: body.newSerialNumber,
      reason: body.reason,
      userId: req.user.id,
    });
  }

  @Put('devices/:id')
  updateDevice(@Param('id') id: string, @Body() body: any) {
    return this.inventoryService.updateDevice(id, body);
  }

  @Post('devices/bulk-import')
  processBulkImport(@Body() body: { rows: any[] }) {
    return this.inventoryService.processBulkImport(body.rows);
  }

  @Get('devices/export/csv')
  async exportCsv(@Query() query: any, @Res() res: Response) {
    const csvData = await this.inventoryService.exportDevicesCsv(query);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="vltd-device-inventory.csv"');
    res.send(csvData);
  }
}
