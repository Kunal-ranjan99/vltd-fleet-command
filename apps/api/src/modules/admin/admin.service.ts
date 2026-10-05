import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. Organization Settings
  async getSettings(organizationId = 'org_fleetcommand_root') {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });
    if (!org) {
      return {
        id: organizationId,
        name: 'FleetCommand India Pvt Ltd',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        expiryReminderWindowDays: 15,
        onlineThresholdSeconds: 120,
        staleThresholdSeconds: 600,
      };
    }
    return org;
  }

  async updateSettings(data: {
    name?: string;
    timezone?: string;
    currency?: string;
    expiryReminderWindowDays?: number;
    onlineThresholdSeconds?: number;
    staleThresholdSeconds?: number;
  }, organizationId = 'org_fleetcommand_root') {
    return this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        name: data.name,
        timezone: data.timezone,
        currency: data.currency,
        expiryReminderWindowDays: data.expiryReminderWindowDays ? Number(data.expiryReminderWindowDays) : undefined,
        onlineThresholdSeconds: data.onlineThresholdSeconds ? Number(data.onlineThresholdSeconds) : undefined,
        staleThresholdSeconds: data.staleThresholdSeconds ? Number(data.staleThresholdSeconds) : undefined,
      },
    });
  }

  // 2. Users & Operators Management
  async getUsers(organizationId = 'org_fleetcommand_root') {
    return this.prisma.user.findMany({
      where: { organizationId },
      include: {
        branch: true,
        userRoles: {
          include: { role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(data: {
    fullName: string;
    email: string;
    phone?: string;
    roleName: string;
    password?: string;
    branchId?: string;
  }, organizationId = 'org_fleetcommand_root') {
    const passwordHash = await bcrypt.hash(data.password || 'Fleet@1234', 10);

    const user = await this.prisma.user.create({
      data: {
        organizationId,
        branchId: data.branchId || null,
        fullName: data.fullName,
        email: data.email.toLowerCase(),
        phone: data.phone,
        passwordHash,
        isActive: true,
      },
    });

    // Find role or default to OPERATIONS_MANAGER
    const role = await this.prisma.role.findFirst({
      where: { organizationId, name: data.roleName },
    });

    if (role) {
      await this.prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: role.id,
        },
      });
    }

    return this.prisma.user.findUnique({
      where: { id: user.id },
      include: { branch: true, userRoles: { include: { role: true } } },
    });
  }

  async toggleUserStatus(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    return this.prisma.user.update({
      where: { id: userId },
      data: { isActive: !user.isActive },
      include: { branch: true, userRoles: { include: { role: true } } },
    });
  }

  // 3. Roles & Permissions Matrix
  async getRoles(organizationId = 'org_fleetcommand_root') {
    const roles = await this.prisma.role.findMany({
      where: { organizationId },
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: { select: { userRoles: true } },
      },
    });

    return roles;
  }

  // 4. Audit History
  async getAuditLogs(params: { limit?: number; action?: string; resource?: string }, organizationId = 'org_fleetcommand_root') {
    const limit = Number(params.limit) || 50;
    const where: any = { organizationId };
    if (params.action) where.action = params.action;
    if (params.resource) where.resource = params.resource;

    return this.prisma.auditLog.findMany({
      where,
      take: limit,
      include: { user: { select: { id: true, fullName: true, email: true } } },
      orderBy: { timestamp: 'desc' },
    });
  }
}
