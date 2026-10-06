import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard, Public } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() body: { email?: string; phone?: string; mobile?: string; identifier?: string; pass?: string; password?: string }) {
    const identifier = body.mobile || body.phone || body.identifier || body.email || '';
    const password = body.password || body.pass || '';
    const user = await this.authService.validateUser(identifier, password);
    return this.authService.login(user);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Request() req: any) {
    return req.user;
  }
}
