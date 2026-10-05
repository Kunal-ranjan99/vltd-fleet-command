import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('settings')
  getSettings(@Request() req: any) {
    return this.adminService.getSettings(req.user.organizationId);
  }

  @Put('settings')
  updateSettings(@Body() body: any, @Request() req: any) {
    return this.adminService.updateSettings(body, req.user.organizationId);
  }

  @Get('users')
  getUsers(@Request() req: any) {
    return this.adminService.getUsers(req.user.organizationId);
  }

  @Post('users')
  createUser(@Body() body: any, @Request() req: any) {
    return this.adminService.createUser(body, req.user.organizationId);
  }

  @Put('users/:id/toggle-status')
  toggleUserStatus(@Param('id') id: string) {
    return this.adminService.toggleUserStatus(id);
  }

  @Get('roles')
  getRoles(@Request() req: any) {
    return this.adminService.getRoles(req.user.organizationId);
  }

  @Get('audit-logs')
  getAuditLogs(@Query() query: any, @Request() req: any) {
    return this.adminService.getAuditLogs(query, req.user.organizationId);
  }
}
