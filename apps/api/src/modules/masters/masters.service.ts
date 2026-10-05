import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_ORG_ID = 'org_fleetcommand_root';

@Injectable()
export class MastersService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. OEMs
  async getOems(includeArchived = true) {
    const list = await this.prisma.oem.findMany({
      where: includeArchived ? {} : { isArchived: false },
      include: {
        models: true,
        vendorRegs: { include: { state: true } },
      },
      orderBy: { name: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createOem(data: { organizationId?: string; name: string; code: string; supportContact?: string; isActive?: boolean }) {
    return this.prisma.oem.create({
      data: {
        organizationId: data.organizationId || DEFAULT_ORG_ID,
        name: data.name.trim(),
        code: data.code.trim().toUpperCase(),
        supportContact: data.supportContact,
        isArchived: data.isActive === false,
      },
    });
  }

  async updateOem(id: string, data: Partial<{ name: string; code: string; supportContact: string; isArchived: boolean; isActive: boolean }>) {
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.code !== undefined) updateData.code = data.code.trim().toUpperCase();
    if (data.supportContact !== undefined) updateData.supportContact = data.supportContact;
    if (data.isActive !== undefined) updateData.isArchived = !data.isActive;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;

    const res = await this.prisma.oem.update({ where: { id }, data: updateData });
    return { ...res, isActive: !res.isArchived };
  }

  async deleteOem(id: string) {
    const deviceCount = await this.prisma.device.count({ where: { oemId: id } });
    if (deviceCount > 0) {
      throw new BadRequestException(`Cannot permanently delete OEM referenced by ${deviceCount} devices. Toggle to Inactive instead.`);
    }
    return this.prisma.oem.delete({ where: { id } });
  }

  // 2. Device Models
  async getModels(oemId?: string, includeArchived = true) {
    const list = await this.prisma.deviceModel.findMany({
      where: {
        ...(oemId ? { oemId } : {}),
        ...(includeArchived ? {} : { isArchived: false }),
      },
      include: { oem: true },
      orderBy: { modelName: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createModel(data: { oemId: string; modelName: string; protocolType?: string; certificationNumber?: string; isActive?: boolean }) {
    return this.prisma.deviceModel.create({
      data: {
        oemId: data.oemId,
        modelName: data.modelName.trim(),
        protocolType: data.protocolType || 'AIS140',
        certificationNumber: data.certificationNumber,
        isArchived: data.isActive === false,
      },
    });
  }

  async updateModel(id: string, data: Partial<{ oemId: string; modelName: string; protocolType: string; certificationNumber: string; isArchived: boolean; isActive: boolean }>) {
    const updateData: any = {};
    if (data.oemId !== undefined) updateData.oemId = data.oemId;
    if (data.modelName !== undefined) updateData.modelName = data.modelName.trim();
    if (data.protocolType !== undefined) updateData.protocolType = data.protocolType;
    if (data.certificationNumber !== undefined) updateData.certificationNumber = data.certificationNumber;
    if (data.isActive !== undefined) updateData.isArchived = !data.isActive;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;

    const res = await this.prisma.deviceModel.update({ where: { id }, data: updateData, include: { oem: true } });
    return { ...res, isActive: !res.isArchived };
  }

  async deleteModel(id: string) {
    const deviceCount = await this.prisma.device.count({ where: { modelId: id } });
    if (deviceCount > 0) {
      throw new BadRequestException(`Cannot permanently delete model referenced by ${deviceCount} devices. Toggle to Inactive instead.`);
    }
    return this.prisma.deviceModel.delete({ where: { id } });
  }

  // 3. Vendor Registrations
  async getVendorRegistrations(oemId?: string, stateId?: string, includeArchived = true) {
    const list = await this.prisma.vendorRegistration.findMany({
      where: {
        ...(oemId ? { oemId } : {}),
        ...(stateId ? { stateId } : {}),
        ...(includeArchived ? {} : { isArchived: false }),
      },
      include: { oem: true, state: true },
      orderBy: { vendorId: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createVendorRegistration(data: { oemId: string; vendorId: string; stateId?: string; certificateRef?: string; validUntil?: Date | string; isActive?: boolean }) {
    return this.prisma.vendorRegistration.create({
      data: {
        oemId: data.oemId,
        vendorId: data.vendorId.trim(),
        stateId: data.stateId || undefined,
        certificateRef: data.certificateRef,
        validUntil: data.validUntil ? new Date(data.validUntil) : null,
        isArchived: data.isActive === false,
      },
    });
  }

  async updateVendorRegistration(id: string, data: Partial<{ oemId: string; vendorId: string; stateId: string; certificateRef: string; validUntil: Date | string; isArchived: boolean; isActive: boolean }>) {
    const updateData: any = {};
    if (data.oemId !== undefined) updateData.oemId = data.oemId;
    if (data.vendorId !== undefined) updateData.vendorId = data.vendorId.trim();
    if (data.stateId !== undefined) updateData.stateId = data.stateId || null;
    if (data.certificateRef !== undefined) updateData.certificateRef = data.certificateRef;
    if (data.validUntil !== undefined) updateData.validUntil = data.validUntil ? new Date(data.validUntil) : null;
    if (data.isActive !== undefined) updateData.isArchived = !data.isActive;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;

    const res = await this.prisma.vendorRegistration.update({ where: { id }, data: updateData, include: { oem: true, state: true } });
    return { ...res, isActive: !res.isArchived };
  }

  async deleteVendorRegistration(id: string) {
    const deviceCount = await this.prisma.device.count({ where: { vendorRegistrationId: id } });
    if (deviceCount > 0) {
      throw new BadRequestException(`Cannot permanently delete vendor registration referenced by ${deviceCount} devices. Toggle to Inactive instead.`);
    }
    return this.prisma.vendorRegistration.delete({ where: { id } });
  }

  // 4. eSIM Providers & Plans
  async getEsimProviders(includeArchived = true) {
    const list = await this.prisma.esimProvider.findMany({
      where: includeArchived ? {} : { isArchived: false },
      include: {
        rechargePlans: true,
      },
      orderBy: { name: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createEsimProvider(data: { organizationId?: string; name: string; code: string; supportEmail?: string; apiMode?: string; isActive?: boolean }) {
    return this.prisma.esimProvider.create({
      data: {
        organizationId: data.organizationId || DEFAULT_ORG_ID,
        name: data.name.trim(),
        code: data.code.trim().toUpperCase(),
        supportEmail: data.supportEmail,
        apiMode: data.apiMode || 'MOCK',
        isArchived: data.isActive === false,
      },
    });
  }

  async updateEsimProvider(id: string, data: Partial<{ name: string; code: string; supportEmail: string; apiMode: string; isArchived: boolean; isActive: boolean }>) {
    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.code !== undefined) updateData.code = data.code.trim().toUpperCase();
    if (data.supportEmail !== undefined) updateData.supportEmail = data.supportEmail;
    if (data.apiMode !== undefined) updateData.apiMode = data.apiMode;
    if (data.isActive !== undefined) updateData.isArchived = !data.isActive;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;

    const res = await this.prisma.esimProvider.update({ where: { id }, data: updateData });
    return { ...res, isActive: !res.isArchived };
  }

  async getRechargePlans(providerId?: string, includeArchived = true) {
    const list = await this.prisma.rechargePlan.findMany({
      where: {
        ...(providerId ? { providerId } : {}),
        ...(includeArchived ? {} : { isArchived: false }),
      },
      include: { provider: true },
      orderBy: { pricePaise: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived, priceInr: Math.round(Number(item.pricePaise) / 100) }));
  }

  async createRechargePlan(data: { providerId: string; planName: string; planCode: string; validityDays: number; dataLimitMb?: number; smsCount?: number; pricePaise?: number; priceInr?: number; isActive?: boolean }) {
    const pricePaise = data.pricePaise !== undefined ? data.pricePaise : Math.round((data.priceInr || 1200) * 100);
    return this.prisma.rechargePlan.create({
      data: {
        providerId: data.providerId,
        planName: data.planName.trim(),
        planCode: data.planCode.trim().toUpperCase(),
        validityDays: Number(data.validityDays) || 365,
        dataLimitMb: Number(data.dataLimitMb) || 500,
        smsCount: Number(data.smsCount) || 100,
        pricePaise,
        isArchived: data.isActive === false,
      },
    });
  }

  async updateRechargePlan(id: string, data: Partial<{ providerId: string; planName: string; planCode: string; validityDays: number; dataLimitMb: number; smsCount: number; pricePaise: number; priceInr: number; isArchived: boolean; isActive: boolean }>) {
    const updateData: any = {};
    if (data.providerId !== undefined) updateData.providerId = data.providerId;
    if (data.planName !== undefined) updateData.planName = data.planName.trim();
    if (data.planCode !== undefined) updateData.planCode = data.planCode.trim().toUpperCase();
    if (data.validityDays !== undefined) updateData.validityDays = Number(data.validityDays);
    if (data.dataLimitMb !== undefined) updateData.dataLimitMb = Number(data.dataLimitMb);
    if (data.smsCount !== undefined) updateData.smsCount = Number(data.smsCount);
    if (data.priceInr !== undefined) updateData.pricePaise = Math.round(Number(data.priceInr) * 100);
    if (data.pricePaise !== undefined) updateData.pricePaise = Number(data.pricePaise);
    if (data.isActive !== undefined) updateData.isArchived = !data.isActive;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;

    const res = await this.prisma.rechargePlan.update({ where: { id }, data: updateData, include: { provider: true } });
    return { ...res, isActive: !res.isArchived, priceInr: Math.round(Number(res.pricePaise) / 100) };
  }

  // 5. States & Departments & Associations
  async getStates() {
    return this.prisma.state.findMany({ orderBy: { name: 'asc' } });
  }

  async getDepartments() {
    return this.prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  async getStateDepartmentAssociations(includeInactive = true) {
    return this.prisma.stateDepartmentAssociation.findMany({
      include: { state: true, department: true },
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ state: { name: 'asc' } }, { department: { name: 'asc' } }],
    });
  }

  async createStateDepartmentAssociation(data: { stateId: string; departmentId: string; compliancePortalUrl?: string; isActive?: boolean }) {
    return this.prisma.stateDepartmentAssociation.create({
      data: {
        stateId: data.stateId,
        departmentId: data.departmentId,
        compliancePortalUrl: data.compliancePortalUrl,
        isActive: data.isActive ?? true,
      },
      include: { state: true, department: true },
    });
  }

  async updateStateDepartmentAssociation(id: string, data: Partial<{ stateId: string; departmentId: string; compliancePortalUrl: string; isActive: boolean }>) {
    const updateData: any = {};
    if (data.stateId !== undefined) updateData.stateId = data.stateId;
    if (data.departmentId !== undefined) updateData.departmentId = data.departmentId;
    if (data.compliancePortalUrl !== undefined) updateData.compliancePortalUrl = data.compliancePortalUrl;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    return this.prisma.stateDepartmentAssociation.update({
      where: { id },
      data: updateData,
      include: { state: true, department: true },
    });
  }

  // 6. Service Categories
  async getServiceCategories(includeArchived = true) {
    const list = await this.prisma.serviceCategory.findMany({
      where: includeArchived ? {} : { isArchived: false },
      orderBy: { name: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createServiceCategory(data: { organizationId?: string; name: string; type: string; defaultPricePaise: number; isActive?: boolean }) {
    return this.prisma.serviceCategory.create({
      data: {
        organizationId: data.organizationId || DEFAULT_ORG_ID,
        name: data.name.trim(),
        type: data.type || 'CERTIFICATE_RENEWAL',
        defaultPricePaise: data.defaultPricePaise || 50000,
        isArchived: data.isActive === false,
      },
    });
  }

  // 7. Branches
  async getBranches(orgId: string, includeArchived = true) {
    const list = await this.prisma.branch.findMany({
      where: {
        organizationId: orgId,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: { name: 'asc' },
    });
    return list.map((item) => ({ ...item, isActive: !item.isArchived }));
  }

  async createBranch(data: { organizationId: string; name: string; code: string; address?: string; phone?: string; isActive?: boolean }) {
    return this.prisma.branch.create({
      data: {
        ...data,
        isArchived: data.isActive === false,
      },
    });
  }
}
