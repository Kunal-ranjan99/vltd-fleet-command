import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { MastersService } from './masters.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('masters')
export class MastersController {
  constructor(private readonly mastersService: MastersService) {}

  // 1. OEMs
  @Get('oems')
  getOems(@Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getOems(includeArchived !== 'false');
  }

  @Post('oems')
  createOem(@Body() body: any) {
    return this.mastersService.createOem(body);
  }

  @Put('oems/:id')
  updateOem(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateOem(id, body);
  }

  @Delete('oems/:id')
  deleteOem(@Param('id') id: string) {
    return this.mastersService.deleteOem(id);
  }

  // 2. Device Models
  @Get('models')
  getModels(@Query('oemId') oemId?: string, @Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getModels(oemId, includeArchived !== 'false');
  }

  @Post('models')
  createModel(@Body() body: any) {
    return this.mastersService.createModel(body);
  }

  @Put('models/:id')
  updateModel(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateModel(id, body);
  }

  @Delete('models/:id')
  deleteModel(@Param('id') id: string) {
    return this.mastersService.deleteModel(id);
  }

  // 3. Vendor Registrations
  @Get('vendor-registrations')
  getVendorRegistrations(
    @Query('oemId') oemId?: string,
    @Query('stateId') stateId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.mastersService.getVendorRegistrations(oemId, stateId, includeArchived !== 'false');
  }

  @Get('vendors')
  getVendors(
    @Query('oemId') oemId?: string,
    @Query('stateId') stateId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.mastersService.getVendorRegistrations(oemId, stateId, includeArchived !== 'false');
  }

  @Post('vendor-registrations')
  createVendorRegistration(@Body() body: any) {
    return this.mastersService.createVendorRegistration(body);
  }

  @Put('vendor-registrations/:id')
  updateVendorRegistration(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateVendorRegistration(id, body);
  }

  @Delete('vendor-registrations/:id')
  deleteVendorRegistration(@Param('id') id: string) {
    return this.mastersService.deleteVendorRegistration(id);
  }

  // 4. eSIM Providers
  @Get('esim-providers')
  getEsimProviders(@Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getEsimProviders(includeArchived !== 'false');
  }

  @Post('esim-providers')
  createEsimProvider(@Body() body: any) {
    return this.mastersService.createEsimProvider(body);
  }

  @Put('esim-providers/:id')
  updateEsimProvider(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateEsimProvider(id, body);
  }

  // 5. Recharge Plans
  @Get('recharge-plans')
  getRechargePlans(@Query('providerId') providerId?: string, @Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getRechargePlans(providerId, includeArchived !== 'false');
  }

  @Post('recharge-plans')
  createRechargePlan(@Body() body: any) {
    return this.mastersService.createRechargePlan(body);
  }

  @Put('recharge-plans/:id')
  updateRechargePlan(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateRechargePlan(id, body);
  }

  // 6. States, Departments & Associations
  @Get('states')
  getStates() {
    return this.mastersService.getStates();
  }

  @Get('departments')
  getDepartments() {
    return this.mastersService.getDepartments();
  }

  @Get('state-department-associations')
  getStateDepartmentAssociations(@Query('includeInactive') includeInactive?: string) {
    return this.mastersService.getStateDepartmentAssociations(includeInactive !== 'false');
  }

  @Post('state-department-associations')
  createStateDepartmentAssociation(@Body() body: any) {
    return this.mastersService.createStateDepartmentAssociation(body);
  }

  @Put('state-department-associations/:id')
  updateStateDepartmentAssociation(@Param('id') id: string, @Body() body: any) {
    return this.mastersService.updateStateDepartmentAssociation(id, body);
  }

  // 7. Service Categories
  @Get('service-categories')
  getServiceCategories(@Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getServiceCategories(includeArchived !== 'false');
  }

  @Post('service-categories')
  createServiceCategory(@Body() body: any) {
    return this.mastersService.createServiceCategory(body);
  }

  // 8. Branches
  @Get('branches')
  getBranches(@Query('organizationId') orgId: string, @Query('includeArchived') includeArchived?: string) {
    return this.mastersService.getBranches(orgId, includeArchived !== 'false');
  }

  @Post('branches')
  createBranch(@Body() body: any) {
    return this.mastersService.createBranch(body);
  }
}
