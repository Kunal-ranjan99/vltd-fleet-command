import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  getCustomers(@Query() query: any) {
    return this.customersService.getCustomers(query);
  }

  @Get('tickets')
  getTickets(@Query() query: any, @Request() req: any) {
    return this.customersService.getTickets({ ...query, user: req.user });
  }

  @Post('tickets')
  createTicket(@Body() body: any, @Request() req: any) {
    return this.customersService.createTicket({
      ...body,
      organizationId: req.user?.organizationId,
      assignedUserId: body.assignedUserId || req.user?.id,
      user: req.user,
    });
  }

  @Put('tickets/:id')
  updateTicket(@Param('id') id: string, @Body() body: any) {
    return this.customersService.updateTicket(id, body);
  }

  @Get(':id')
  getCustomerById(@Param('id') id: string) {
    return this.customersService.getCustomerById(id);
  }

  @Get(':id/credentials-info')
  getCredentialsInfo(@Param('id') id: string) {
    return this.customersService.getCustomerCredentialsInfo(id);
  }

  @Post(':id/regenerate-credentials')
  regenerateCredentials(@Param('id') id: string) {
    return this.customersService.resetCustomerCredentials(id);
  }

  @Post(':id/reset-password')
  resetPassword(@Param('id') id: string) {
    return this.customersService.resetCustomerCredentials(id);
  }

  @Post()
  createCustomer(@Body() body: any, @Request() req: any) {
    return this.customersService.createCustomer({
      ...body,
      organizationId: req.user.organizationId,
      accountOwnerId: body.accountOwnerId || req.user.id,
    });
  }

  @Put(':id')
  updateCustomer(@Param('id') id: string, @Body() body: any) {
    return this.customersService.updateCustomer(id, body);
  }

  @Post(':id/vehicles')
  addVehicle(@Param('id') id: string, @Body() body: any) {
    return this.customersService.addVehicle(id, body);
  }

  @Post(':id/timeline')
  addTimeline(@Param('id') id: string, @Body() body: any, @Request() req: any) {
    return this.customersService.addTimelineEvent(id, {
      ...body,
      actorUserId: req.user.id,
    });
  }

  @Post(':id/follow-ups')
  createFollowUp(@Param('id') id: string, @Body() body: any, @Request() req: any) {
    return this.customersService.createFollowUp(id, {
      ...body,
      assignedUserId: body.assignedUserId || req.user.id,
    });
  }

  @Put('follow-ups/:id/complete')
  completeFollowUp(@Param('id') id: string) {
    return this.customersService.completeFollowUp(id);
  }
}
