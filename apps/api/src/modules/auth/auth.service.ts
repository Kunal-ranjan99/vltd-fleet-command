import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async validateUser(identifier: string, pass: string): Promise<any> {
    const trimmed = (identifier || '').trim();
    const digitsOnly = trimmed.replace(/\D/g, '');
    const last10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : '';

    const whereConditions: any[] = [
      { email: { equals: trimmed, mode: 'insensitive' } },
    ];

    if (last10) {
      whereConditions.push(
        { phone: last10 },
        { phone: { contains: last10 } },
        { phone: `+91${last10}` },
        { phone: `+91 ${last10}` }
      );
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: whereConditions,
      },
      include: {
        organization: true,
        branch: true,
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials or account inactive');
    }

    const isMatch = await bcrypt.compare(pass, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const { passwordHash, ...result } = user;
    return result;
  }

  async login(user: any) {
    const roles = user.userRoles.map((ur: any) => ur.role.name);
    const permissions = new Set<string>();

    for (const ur of user.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissions.add(`${rp.permission.resource}:${rp.permission.action}`);
      }
    }

    // Default permissions for super admin
    if (roles.includes('SUPER_ADMIN')) {
      permissions.add('*');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      organizationId: user.organizationId,
      branchId: user.branchId,
      roles: roles,
      permissions: Array.from(permissions),
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
        branchId: user.branchId,
        branchName: user.branch?.name,
        roles: roles,
        permissions: Array.from(permissions),
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        organization: true,
        branch: true,
        userRoles: {
          include: {
            role: true,
          },
        },
      },
    });
    if (!user) throw new UnauthorizedException();
    const { passwordHash, ...result } = user;
    return result;
  }
}
