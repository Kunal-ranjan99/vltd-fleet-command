import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { isValidImei, sanitizeImei } from '@vltd/shared';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async getDevices(params: {
    search?: string;
    status?: string;
    oemId?: string;
    modelId?: string;
    branchId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;
    const skip = (page - 1) * limit;

    const where: any = { isArchived: false };

    if (params.status) {
      where.status = params.status;
    }
    if (params.oemId) {
      where.oemId = params.oemId;
    }
    if (params.modelId) {
      where.modelId = params.modelId;
    }
    if (params.branchId) {
      where.inventoryLocationId = params.branchId;
    }

    if (params.search) {
      const q = params.search.trim();
      where.OR = [
        { imei: { contains: q, mode: 'insensitive' } },
        { serialNumber: { contains: q, mode: 'insensitive' } },
        {
          customerAssignments: {
            some: {
              customer: {
                OR: [
                  { companyName: { contains: q, mode: 'insensitive' } },
                  { primaryContactName: { contains: q, mode: 'insensitive' } },
                ],
              },
            },
          },
        },
        {
          customerAssignments: {
            some: {
              vehicle: {
                registrationNumber: { contains: q, mode: 'insensitive' },
              },
            },
          },
        },
        {
          esimProfiles: {
            some: {
              OR: [
                { iccid: { contains: q, mode: 'insensitive' } },
                { msisdn: { contains: q, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.device.count({ where }),
      this.prisma.device.findMany({
        where,
        skip,
        take: limit,
        include: {
          oem: true,
          model: true,
          vendorRegistration: true,
          branch: true,
          customerAssignments: {
            where: { unassignedAt: null },
            include: { customer: true, vehicle: true },
            take: 1,
          },
          esimProfiles: {
            where: { isActive: true },
            include: { provider: true, subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
            take: 1,
          },
          whitelistRequests: {
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
          latestPosition: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getDeviceById(id: string) {
    const device = await this.prisma.device.findUnique({
      where: { id },
      include: {
        oem: true,
        model: true,
        vendorRegistration: true,
        branch: true,
        corrections: { orderBy: { createdAt: 'desc' } },
        movements: { orderBy: { createdAt: 'desc' } },
        customerAssignments: {
          include: { customer: true, vehicle: true },
          orderBy: { assignedAt: 'desc' },
        },
        esimProfiles: {
          include: {
            provider: true,
            subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' } },
            syncHistories: { take: 5, orderBy: { attemptedAt: 'desc' } },
          },
        },
        whitelistRequests: { orderBy: { createdAt: 'desc' } },
        whitelistHistories: { orderBy: { timestamp: 'desc' } },
        latestPosition: true,
        rechargeOrders: { include: { plan: true }, orderBy: { createdAt: 'desc' }, take: 10 },
        serviceBookings: { include: { serviceCategory: true }, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!device) {
      throw new NotFoundException(`Device with ID ${id} not found`);
    }
    return device;
  }

  async createDevice(data: {
    imei: string;
    serialNumber: string;
    oemId: string;
    modelId: string;
    vendorRegistrationId: string;
    inventoryLocationId?: string;
    batchNumber?: string;
    supplierName?: string;
    notes?: string;
  }) {
    const cleanImei = sanitizeImei(data.imei);
    if (!isValidImei(cleanImei)) {
      throw new BadRequestException(`Invalid IMEI ${cleanImei}. Must be 15 numeric digits passing Luhn checksum.`);
    }

    const existing = await this.prisma.device.findUnique({ where: { imei: cleanImei } });
    if (existing) {
      throw new BadRequestException(`Device with IMEI ${cleanImei} already registered.`);
    }

    return this.prisma.device.create({
      data: {
        ...data,
        imei: cleanImei,
        status: (data as any).status || 'RECEIVED',
      },
      include: { oem: true, model: true },
    });
  }

  async correctDeviceIdentifiers(
    deviceId: string,
    data: { newImei: string; newSerialNumber: string; reason: string; userId: string },
  ) {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    const cleanNewImei = sanitizeImei(data.newImei);
    if (!isValidImei(cleanNewImei)) {
      throw new BadRequestException(`New IMEI ${cleanNewImei} is invalid.`);
    }

    return this.prisma.$transaction(async (tx) => {
      // Record audit correction
      await tx.deviceCorrection.create({
        data: {
          deviceId,
          previousImei: device.imei,
          newImei: cleanNewImei,
          previousSerial: device.serialNumber,
          newSerial: data.newSerialNumber,
          correctedByUserId: data.userId,
          reason: data.reason,
        },
      });

      // Update device
      return tx.device.update({
        where: { id: deviceId },
        data: {
          imei: cleanNewImei,
          serialNumber: data.newSerialNumber,
        },
      });
    });
  }

  async updateDevice(
    id: string,
    data: {
      status?: string;
      notes?: string;
      batchNumber?: string;
      supplierName?: string;
      isArchived?: boolean;
      inventoryLocationId?: string;
    },
  ) {
    const device = await this.prisma.device.findUnique({ where: { id } });
    if (!device) {
      throw new NotFoundException(`Device with ID ${id} not found`);
    }

    return this.prisma.device.update({
      where: { id },
      data: {
        ...(data.status !== undefined && { status: data.status }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.batchNumber !== undefined && { batchNumber: data.batchNumber }),
        ...(data.supplierName !== undefined && { supplierName: data.supplierName }),
        ...(data.isArchived !== undefined && { isArchived: data.isArchived }),
        ...(data.inventoryLocationId !== undefined && { inventoryLocationId: data.inventoryLocationId }),
      },
      include: {
        oem: true,
        model: true,
        vendorRegistration: true,
        branch: true,
        customerAssignments: {
          where: { unassignedAt: null },
          include: { customer: true, vehicle: true },
          take: 1,
        },
        esimProfiles: {
          where: { isActive: true },
          include: { provider: true, subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
          take: 1,
        },
        whitelistRequests: {
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  // Bulk CSV Import with validation, row errors, and duplicate detection
  async processBulkImport(rows: Array<{
    imei: string;
    serialNumber: string;
    oemCode: string;
    modelName: string;
    vendorId: string;
    batchNumber?: string;
  }>) {
    const results = {
      totalRows: rows.length,
      successCount: 0,
      errorCount: 0,
      errors: [] as Array<{ row: number; imei: string; error: string }>,
      createdIds: [] as string[],
    };

    const seenImeis = new Set<string>();

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const rowNum = index + 1;
      const imei = sanitizeImei(row.imei || '');

      // Check format
      if (!isValidImei(imei)) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: 'Invalid 15-digit Luhn checksum' });
        continue;
      }

      // Check intra-batch duplicate
      if (seenImeis.has(imei)) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: 'Duplicate IMEI within import file' });
        continue;
      }
      seenImeis.add(imei);

      // Check DB duplicate
      const existing = await this.prisma.device.findUnique({ where: { imei } });
      if (existing) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: 'IMEI already exists in database' });
        continue;
      }

      // Resolve OEM & Model
      const oem = await this.prisma.oem.findFirst({ where: { code: row.oemCode, isArchived: false } });
      if (!oem) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: `OEM code '${row.oemCode}' not found` });
        continue;
      }

      const model = await this.prisma.deviceModel.findFirst({
        where: { oemId: oem.id, modelName: row.modelName, isArchived: false },
      });
      if (!model) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: `Model '${row.modelName}' not found for OEM` });
        continue;
      }

      const vr = await this.prisma.vendorRegistration.findFirst({
        where: { oemId: oem.id, vendorId: row.vendorId, isArchived: false },
      });
      if (!vr) {
        results.errorCount++;
        results.errors.push({ row: rowNum, imei, error: `Vendor registration '${row.vendorId}' not found` });
        continue;
      }

      // Create valid device
      const dev = await this.prisma.device.create({
        data: {
          imei,
          serialNumber: row.serialNumber,
          oemId: oem.id,
          modelId: model.id,
          vendorRegistrationId: vr.id,
          batchNumber: row.batchNumber || 'BULK_IMPORT',
          status: 'RECEIVED',
        },
      });

      results.successCount++;
      results.createdIds.push(dev.id);
    }

    return results;
  }

  // Formula-injection-safe CSV export
  async exportDevicesCsv(filters: any): Promise<string> {
    const devices = await this.prisma.device.findMany({
      where: { isArchived: false },
      include: {
        oem: true,
        model: true,
        vendorRegistration: true,
        customerAssignments: {
          where: { unassignedAt: null },
          include: { customer: true, vehicle: true },
          take: 1,
        },
        esimProfiles: {
          where: { isActive: true },
          include: { provider: true, subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });

    const sanitizeCsvField = (val: any): string => {
      if (val === null || val === undefined) return '';
      let str = String(val).replace(/"/g, '""');
      // Prevent spreadsheet formula injection: prepend single quote if starts with =, +, -, @
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'` + str;
      }
      return `"${str}"`;
    };

    const headers = [
      'IMEI',
      'Serial Number',
      'OEM',
      'Model',
      'Vendor Reg ID',
      'Status',
      'Customer',
      'Vehicle Reg',
      'SIM MSISDN',
      'SIM Provider',
      'Validity Expiry',
      'Created At',
    ];

    const lines = [headers.join(',')];

    for (const d of devices) {
      const cust = d.customerAssignments[0]?.customer?.companyName || d.customerAssignments[0]?.customer?.primaryContactName || '';
      const vehicle = d.customerAssignments[0]?.vehicle?.registrationNumber || '';
      const sim = d.esimProfiles[0]?.msisdn || '';
      const provider = d.esimProfiles[0]?.provider?.name || '';
      const expiry = d.esimProfiles[0]?.subscriptions[0]?.validityExpiry?.toISOString() || '';

      lines.push(
        [
          sanitizeCsvField(d.imei),
          sanitizeCsvField(d.serialNumber),
          sanitizeCsvField(d.oem.name),
          sanitizeCsvField(d.model.modelName),
          sanitizeCsvField(d.vendorRegistration.vendorId),
          sanitizeCsvField(d.status),
          sanitizeCsvField(cust),
          sanitizeCsvField(vehicle),
          sanitizeCsvField(sim),
          sanitizeCsvField(provider),
          sanitizeCsvField(expiry),
          sanitizeCsvField(d.createdAt.toISOString()),
        ].join(','),
      );
    }

    return lines.join('\n');
  }
}
