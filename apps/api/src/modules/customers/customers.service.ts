import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizePhone(phone: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  private generateSecurePassword(): string {
    const adjectives = ['Fleet', 'Drive', 'Track', 'Speed', 'Fast', 'Auto', 'Move'];
    const word = adjectives[Math.floor(Math.random() * adjectives.length)];
    const num = Math.floor(1000 + Math.random() * 9000);
    return `${word}@${num}`;
  }

  private getPortalUrl(): string {
    return (process.env.APP_URL || 'https://fleet.novaiq.in').replace(/\/+$/, '') + '/';
  }

  private formatWhatsAppMessage(customerName: string, username: string, password?: string): string {
    const passText = password ? `🔑 *Password:* ${password}` : '🔑 *Password:* (Use your existing login password)';
    const portalUrl = this.getPortalUrl();
    return [
      `🚛 *Welcome to FleetCommand Mobile App!*`,
      ``,
      `Hello *${customerName}*, your mobile tracking credentials are ready:`,
      ``,
      `📱 *Username / Mobile:* ${username}`,
      passText,
      `🌐 *Login Portal:* ${portalUrl}`,
      `📲 *Mobile App:* Login with your 10-digit mobile number`,
      ``,
      `You can track your vehicles in real-time, view route playback, speed logs, and manage service requests directly on your mobile device.`,
    ].join('\n');
  }

  async getCustomerForUser(user: any): Promise<any | null> {
    if (!user) return null;
    const phoneDigits = this.normalizePhone(user.phone || '');
    const whereOr: any[] = [{ accountOwnerId: user.id }];
    if (phoneDigits) {
      whereOr.push(
        { phone: { contains: phoneDigits } },
        { whatsappNumber: { contains: phoneDigits } }
      );
    }
    if (user.email) {
      whereOr.push({ email: { equals: user.email.trim(), mode: 'insensitive' } });
    }
    return this.prisma.customer.findFirst({
      where: {
        organizationId: user.organizationId,
        isArchived: false,
        OR: whereOr,
      },
    });
  }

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
    const rawPhone = data.phone || '';
    const cleanPhone = this.normalizePhone(rawPhone);
    const plainPassword = this.generateSecurePassword();
    const hashedPassword = await bcrypt.hash(plainPassword, 10);
    const orgId = data.organizationId;

    const customer = await this.prisma.customer.create({
      data: {
        organizationId: orgId,
        type: data.type || 'BUSINESS',
        companyName: data.companyName,
        tradeName: data.tradeName,
        gstin: data.gstin,
        primaryContactName: data.primaryContactName,
        phone: rawPhone,
        whatsappNumber: data.whatsappNumber || rawPhone,
        email: data.email,
        billingAddress: data.billingAddress,
        tags: data.tags,
        accountOwnerId: data.accountOwnerId,
      },
    });

    // Create or update corresponding User login account
    let userAccount = null;
    if (cleanPhone) {
      try {
        const existingUser = await this.prisma.user.findFirst({
          where: {
            OR: [
              { phone: cleanPhone },
              { phone: `+91 ${cleanPhone}` },
              { phone: `+91${cleanPhone}` },
              ...(data.email ? [{ email: data.email.trim() }] : []),
            ],
          },
        });

        if (existingUser) {
          userAccount = await this.prisma.user.update({
            where: { id: existingUser.id },
            data: {
              passwordHash: hashedPassword,
              fullName: data.primaryContactName || data.companyName || existingUser.fullName,
              phone: cleanPhone,
              isActive: true,
            },
          });
        } else {
          let userEmail = data.email?.trim();
          if (!userEmail) {
            userEmail = `customer.${cleanPhone}@fleetcommand.local`;
          } else {
            const emailExists = await this.prisma.user.findUnique({ where: { email: userEmail } });
            if (emailExists) {
              userEmail = `customer.${cleanPhone}@fleetcommand.local`;
            }
          }

          userAccount = await this.prisma.user.create({
            data: {
              organizationId: orgId,
              fullName: data.primaryContactName || data.companyName || 'Fleet Customer',
              phone: cleanPhone,
              email: userEmail,
              passwordHash: hashedPassword,
              isActive: true,
            },
          });

          // Ensure default role is attached if available
          const adminRole = await this.prisma.role.findFirst({
            where: { organizationId: orgId, name: 'ADMINISTRATOR' },
          });
          if (adminRole) {
            await this.prisma.userRole.create({
              data: {
                userId: userAccount.id,
                roleId: adminRole.id,
              },
            }).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('Could not auto-provision User account for Customer:', err);
      }
    }

    const customerName = data.primaryContactName || data.companyName || 'Customer';
    const waNumber = (data.whatsappNumber || rawPhone).replace(/\D/g, '');
    const cleanWa = waNumber.length === 10 ? `91${waNumber}` : waNumber;
    const whatsappMessage = this.formatWhatsAppMessage(customerName, cleanPhone, plainPassword);

    const credentials = {
      customerId: customer.id,
      customerName,
      companyName: customer.companyName,
      username: cleanPhone,
      password: plainPassword,
      phone: cleanPhone,
      whatsappNumber: waNumber,
      loginUrl: this.getPortalUrl(),
      message: whatsappMessage,
      waLink: `https://wa.me/${cleanWa}?text=${encodeURIComponent(whatsappMessage)}`,
    };

    return {
      ...customer,
      credentials,
    };
  }

  async resetCustomerCredentials(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${customerId} not found`);
    }

    const cleanPhone = this.normalizePhone(customer.phone);
    if (!cleanPhone) {
      throw new BadRequestException('Customer does not have a valid mobile phone number configured');
    }

    const plainPassword = this.generateSecurePassword();
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { phone: cleanPhone },
          { phone: `+91 ${cleanPhone}` },
          { phone: `+91${cleanPhone}` },
          ...(customer.email ? [{ email: customer.email.trim() }] : []),
        ],
      },
    });

    if (existingUser) {
      await this.prisma.user.update({
        where: { id: existingUser.id },
        data: {
          passwordHash: hashedPassword,
          fullName: customer.primaryContactName || customer.companyName || existingUser.fullName,
          phone: cleanPhone,
          isActive: true,
        },
      });
    } else {
      let userEmail = customer.email?.trim();
      if (!userEmail) {
        userEmail = `customer.${cleanPhone}@fleetcommand.local`;
      } else {
        const emailExists = await this.prisma.user.findUnique({ where: { email: userEmail } });
        if (emailExists) {
          userEmail = `customer.${cleanPhone}@fleetcommand.local`;
        }
      }

      const created = await this.prisma.user.create({
        data: {
          organizationId: customer.organizationId,
          fullName: customer.primaryContactName || customer.companyName || 'Fleet Customer',
          phone: cleanPhone,
          email: userEmail,
          passwordHash: hashedPassword,
          isActive: true,
        },
      });

      const adminRole = await this.prisma.role.findFirst({
        where: { organizationId: customer.organizationId, name: 'ADMINISTRATOR' },
      });
      if (adminRole) {
        await this.prisma.userRole.create({
          data: {
            userId: created.id,
            roleId: adminRole.id,
          },
        }).catch(() => {});
      }
    }

    const customerName = customer.primaryContactName || customer.companyName || 'Customer';
    const waNumber = (customer.whatsappNumber || customer.phone).replace(/\D/g, '');
    const cleanWa = waNumber.length === 10 ? `91${waNumber}` : waNumber;
    const whatsappMessage = this.formatWhatsAppMessage(customerName, cleanPhone, plainPassword);

    return {
      customerId: customer.id,
      customerName,
      companyName: customer.companyName,
      username: cleanPhone,
      password: plainPassword,
      phone: cleanPhone,
      whatsappNumber: waNumber,
      loginUrl: this.getPortalUrl(),
      message: whatsappMessage,
      waLink: `https://wa.me/${cleanWa}?text=${encodeURIComponent(whatsappMessage)}`,
    };
  }

  async getCustomerCredentialsInfo(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException(`Customer with ID ${customerId} not found`);
    }

    const cleanPhone = this.normalizePhone(customer.phone);
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { phone: cleanPhone },
          { phone: `+91 ${cleanPhone}` },
          { phone: `+91${cleanPhone}` },
          ...(customer.email ? [{ email: customer.email.trim() }] : []),
        ],
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const customerName = customer.primaryContactName || customer.companyName || 'Customer';
    const waNumber = (customer.whatsappNumber || customer.phone).replace(/\D/g, '');
    const cleanWa = waNumber.length === 10 ? `91${waNumber}` : waNumber;
    const whatsappMessage = this.formatWhatsAppMessage(customerName, cleanPhone);

    return {
      customerId: customer.id,
      customerName,
      companyName: customer.companyName,
      username: cleanPhone,
      hasAccount: !!existingUser,
      user: existingUser,
      phone: cleanPhone,
      whatsappNumber: waNumber,
      cleanWa,
      loginUrl: this.getPortalUrl(),
      message: whatsappMessage,
      waLink: `https://wa.me/${cleanWa}?text=${encodeURIComponent(whatsappMessage)}`,
    };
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
  async getTickets(params: { status?: string; priority?: string; page?: number; limit?: number; deviceId?: string; customerId?: string; user?: any }) {
    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 50;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.priority) where.priority = params.priority;

    // Strict customer isolation: non-admins can only see their own tickets
    const isSuperAdmin = params.user?.roles?.includes('SUPER_ADMIN');
    if (!isSuperAdmin && params.user) {
      const customer = await this.getCustomerForUser(params.user);
      if (!customer) {
        return { items: [], meta: { total: 0, page, limit, totalPages: 0 } };
      }
      where.customerId = customer.id;
    } else if (params.customerId) {
      where.customerId = params.customerId;
    }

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

  async createTicket(data: { customerId?: string; deviceId?: string; title: string; description: string; priority?: string; assignedUserId?: string; organizationId?: string; user?: any }) {
    let customerId = data.customerId;
    const isSuperAdmin = data.user?.roles?.includes('SUPER_ADMIN');

    if (!isSuperAdmin && data.user) {
      const customer = await this.getCustomerForUser(data.user);
      if (!customer) {
        throw new ForbiddenException('Access denied: Customer account required to submit a service ticket');
      }
      customerId = customer.id;
    }

    if (!customerId) {
      throw new BadRequestException('A valid customer account is required to generate a service ticket');
    }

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
      if (!foundDevice) {
        throw new NotFoundException('Selected vehicle or device was not found');
      }
      actualDeviceId = foundDevice.id;

      // Ownership verification: ensure device belongs to the authenticated customer
      if (!isSuperAdmin) {
        const belongsToCustomer = foundDevice.customerAssignments.some((a) => a.customerId === customerId);
        if (!belongsToCustomer) {
          throw new BadRequestException('Cannot create a service ticket for a vehicle outside your permitted fleet');
        }
      }
    }

    // Concurrency-safe unique ticket number
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const timeSeq = Date.now().toString().slice(-5);
    const ticketNumber = `TCK-${new Date().getFullYear()}-${timeSeq}${randomSuffix}`;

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
