import { Controller, Post, Body, Get, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard, Public } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() body: { email?: string; phone?: string; mobile?: string; identifier?: string; pass?: string; password?: string; client?: string }) {
    const identifier = body.mobile || body.phone || body.identifier || body.email || '';
    const password = body.password || body.pass || '';
    const user = await this.authService.validateUser(identifier, password);

    const hasOperatorRole = user.userRoles?.some((ur: any) =>
      ur.role?.name === 'FLEET_OPERATOR' || ur.role?.name === 'DRIVER' || ur.role?.name === 'OPERATIONS_MANAGER'
    );
    const isStrictSuperAdminOnly = user.userRoles?.some((ur: any) => ur.role?.name === 'SUPER_ADMIN') && !hasOperatorRole;

    if (body.client === 'mobile' && isStrictSuperAdminOnly) {
      throw new ForbiddenException('Super Admin accounts are restricted to the Web Application. Please log in using a web browser.');
    }

    return this.authService.login(user);
  }

  @Public()
  @Post('otp/send')
  async sendOtp(@Body() body: { identifier?: string; phone?: string; mobile?: string; email?: string }) {
    const identifier = body.identifier || body.mobile || body.phone || body.email || '';
    return this.authService.sendOtp(identifier);
  }

  @Public()
  @Post('otp/verify')
  async verifyOtp(@Body() body: { identifier?: string; phone?: string; mobile?: string; email?: string; otp: string }) {
    const identifier = body.identifier || body.mobile || body.phone || body.email || '';
    return this.authService.verifyOtp(identifier, body.otp);
  }

  @Public()
  @Post('otp/reset-password')
  async resetPassword(@Body() body: { resetToken: string; newPassword?: string; password?: string }) {
    const newPass = body.newPassword || body.password || '';
    return this.authService.resetPasswordWithToken(body.resetToken, newPass);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Request() req: any) {
    return req.user;
  }
}
