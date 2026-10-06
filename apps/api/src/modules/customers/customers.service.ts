import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async getCustomers(params: { search?: string; type?: string; page?: number; limit?: number }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 25;
    const skip = (page - 1) * limit;

    const where: any = { isArchived: false };
    if (params.type) {
      where.type = params.type;
    }
    if (params.search) {
      const q = params.search.trim();
      where.OR = [
        { companyName: { contains: q, mode: 'insensitive' } },
        { primaryContactName: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { gstin: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        include: {
          accountOwner: { select: { id: true, fullName: true, email: true } },
          _count: {
            select: {
              vehicles: true,
              deviceAssignments: { where: { unassignedAt: null } },
              serviceTickets: { where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } },
            },
          },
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

  async getCustomerById(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        accountOwner: { select: { id: true, fullName: true, email: true } },
        vehicles: {
          include: {
            deviceAssignments: {
              where: { unassignedAt: null },
              include: {
                device: {
                  include: {
                    oem: true,
                    model: true,
                    latestPosition: true,
                    esimProfiles: {
                      where: { isActive: true },
                      include: {
                        subscriptions: { take: 1, orderBy: { createdAt: 'desc' } },
                      },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
        deviceAssignments: {
          include: {
            device: {
              include: {
                oem: true,
                model: true,
                latestPosition: true,
                esimProfiles: {
                  where: { isActive: true },
                  include: { subscriptions: { take: 1, orderBy: { createdAt: 'desc' } } },
                  take: 1,
                },
              },
            },
            vehicle: true,
          },
          orderBy: { assignedAt: 'desc' },
        },
        timelineEvents: { orderBy: { createdAt: 'desc' }, take: 50 },
        followUps: { orderBy: { dueDate: 'asc' } },
        serviceTickets: { orderBy: { createdAt: 'desc' } },
        paymentReceipts: {
          include: { rechargeOrders: true, serviceBookings: true },
          orderBy: { paymentDate: 'desc' },
          take: 20,
        },
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${id} not found`);
    }

    // Compute Customer financial summary & renewal urgency
    const activeAssignments = customer.deviceAssignments.filter((a) => !a.unassignedAt);
    let renewalsDueCount = 0;
    const now = new Date();
    const fifteenDaysAhead = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

    for (const a of activeAssignments) {
      const sub = a.device.esimProfiles[0]?.subscriptions[0];
      if (sub?.validityExpiry && new Date(sub.validityExpiry) <= fifteenDaysAhead) {
        renewalsDueCount++;
      }
    }

    const totalPaidPaise = customer.paymentReceipts
      .filter((r) => r.status === 'POSTED')
      .reduce((sum, r) => sum + Number(r.amountPaise), 0);

    return {
      ...customer,
      stats: {
        totalVehicles: customer.vehicles.length,
        activeDevicesCount: activeAssignments.length,
        renewalsDueCount,
        totalPaidInr: totalPaidPaise / 100,
        openTicketsCount: customer.serviceTickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length,
      },
    };
  }

  async createCustomer(data: any) {
    return this.prisma.customer.create({
      data: {
        organizationId: data.organizationId,
        type: data.type || 'BUSINESS',
        companyName: data.companyName,
        tradeName: data.tradeName,
        gstin: data.gstin,
        primaryContactName: data.primaryContactName,
        phone: data.phone,
        whatsappNumber: data.whatsappNumber || data.phone,
        email: data.email,
        billingAddress: data.billingAddress,
        tags: data.tags,
        accountOwnerId: data.accountOwnerId,
      },
    });
  }

  async updateCustomer(id: string, data: any) {
    return this.prisma.customer.update({
      where: { id },
      data,
    });
  }

  // Vehicles
  async addVehicle(customerId: string, data: { registrationNumber: string; chassisNumber?: string; engineNumber?: string; vehicleType?: string; makeModel?: string; year?: number }) {
    return this.prisma.customerVehicle.create({
      data: {
        customerId,
        registrationNumber: data.registrationNumber.toUpperCase(),
        chassisNumber: data.chassisNumber,
        engineNumber: data.engineNumber,
        vehicleType: data.vehicleType || 'TRUCK',
        makeModel: data.makeModel,
        year: data.year,
      },
    });
  }

  // Timeline Activity Log
  async addTimelineEvent(customerId: string, data: { eventType: string; title: string; description?: string; deviceId?: string; actorUserId?: string }) {
    return this.prisma.crmTimeline.create({
      data: {
        customerId,
        eventType: data.eventType,
        title: data.title,
        description: data.description,
        deviceId: data.deviceId,
        actorUserId: data.actorUserId,
      },
    });
  }

  // Follow-ups
  async createFollowUp(customerId: string, data: { stage: string; title: string; notes?: string; dueDate: Date; assignedUserId?: string }) {
    return this.prisma.crmFollowUp.create({
      data: {
        customerId,
        stage: data.stage || 'RENEWAL_DUE',
        title: data.title,
        notes: data.notes,
        dueDate: data.dueDate,
        assignedUserId: data.assignedUserId,
      },
    });
  }

  async completeFollowUp(id: string) {
    return this.prisma.crmFollowUp.update({
      where: { id },
      data: { isCompleted: true, completedAt: new Date() },
    });
  }

  // Service Tickets
  async getTickets(params: { status?: string; priority?: string; page?: number; limit?: number; deviceId?: string; customerId?: string }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 50;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.priority) where.priority = params.priority;
    if (params.customerId) where.customerId = params.customerId;
    if (params.deviceId) {
      where.OR = [
        { deviceId: params.deviceId },
        { device: { imei: params.deviceId } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.serviceTicket.count({ where }),
      this.prisma.serviceTicket.findMany({
        where,
        skip,
        take: limit,
        include: {
          customer: true,
          device: {
            include: {
              oem: true,
              model: true,
              customerAssignments: {
                where: { unassignedAt: null },
                include: { vehicle: true },
                take: 1,
              },
            },
          },
          assignedUser: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { items, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async createTicket(data: { customerId?: string; deviceId?: string; title: string; description: string; priority?: string; assignedUserId?: string; organizationId?: string }) {
    let customerId = data.customerId;

    // Resolve device if IMEI or deviceId was passed
    let actualDeviceId: string | undefined = undefined;
    if (data.deviceId) {
      const foundDevice = await this.prisma.device.findFirst({
        where: { OR: [{ id: data.deviceId }, { imei: data.deviceId }] },
        include: {
          customerAssignments: {
            where: { unassignedAt: null },
            take: 1,
          },
        },
      });
      if (foundDevice) {
        actualDeviceId = foundDevice.id;
        if (!customerId && foundDevice.customerAssignments.length > 0) {
          customerId = foundDevice.customerAssignments[0].customerId;
        }
      }
    }

    if (!customerId) {
      const firstCustomer = await this.prisma.customer.findFirst();
      if (firstCustomer) {
        customerId = firstCustomer.id;
      } else {
        const org = await this.prisma.organization.findFirst();
        const createdCustomer = await this.prisma.customer.create({
          data: {
            organizationId: data.organizationId || org?.id || '',
            companyName: 'Fleet Mobile User',
            primaryContactName: 'Fleet Operator',
            phone: '9876543210',
            whatsappNumber: '9876543210',
          },
        });
        customerId = createdCustomer.id;
      }
    }

    const count = await this.prisma.serviceTicket.count();
    const ticketNumber = `TCK-2026-${String(count + 1).padStart(4, '0')}`;

    return this.prisma.serviceTicket.create({
      data: {
        ticketNumber,
        customerId,
        deviceId: actualDeviceId,
        title: data.title,
        description: data.description,
        priority: data.priority || 'MEDIUM',
        assignedUserId: data.assignedUserId,
      },
      include: {
        customer: true,
        device: {
          include: {
            oem: true,
            model: true,
            customerAssignments: {
              where: { unassignedAt: null },
              include: { vehicle: true },
              take: 1,
            },
          },
        },
      },
    });
  }

  async updateTicket(id: string, data: Partial<{ status: string; priority: string; resolutionNotes: string; assignedUserId: string }>) {
    return this.prisma.serviceTicket.update({
      where: { id },
      data,
    });
  }
}
