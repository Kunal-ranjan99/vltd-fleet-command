import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'super-secret-vltd-jwt-key-2026-production-grade',
    });
  }

  async validate(payload: any) {
    return {
      id: payload.sub,
      email: payload.email,
      phone: payload.phone,
      fullName: payload.fullName,
      organizationId: payload.organizationId,
      branchId: payload.branchId,
      roles: payload.roles,
      permissions: payload.permissions,
    };
  }
}
