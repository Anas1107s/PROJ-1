import {
  Controller, Post, Get, Delete, Body, Param, Req, Res,
  UseGuards, HttpCode, HttpStatus
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  RegisterDto, BootstrapInstitutionDto, LoginDto,
  RefreshTokenDto, ForgotPasswordDto, ResetPasswordDto,
  VerifyMfaDto, ChangePasswordDto, FirebaseAuthDto,
  SendEmailOtpDto, VerifyEmailOtpDto, EmailOtpLoginDto
} from './dto/auth.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(res: Response, token: string) {
    res.cookie('refreshToken', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/v1/auth',
    });
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  @Post('bootstrap-institution')
  async bootstrapInstitution(
    @Body() dto: BootstrapInstitutionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.bootstrapInstitution(dto, req.ip);
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 6, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('email-otp/send')
  async sendEmailOtp(@Body() dto: SendEmailOtpDto, @Req() req: Request) {
    return this.authService.sendEmailOtp(dto, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('email-otp/verify')
  async verifyEmailOtp(@Body() dto: VerifyEmailOtpDto, @Req() req: Request) {
    return this.authService.verifyEmailOtp(dto, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('email-otp/login')
  async loginWithEmailOtp(
    @Body() dto: EmailOtpLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginWithEmailOtp(dto, req.ip);
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto, req.ip);
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, req.ip);
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('firebase')
  async firebaseAuth(
    @Body() dto: FirebaseAuthDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.firebaseAuth(dto, req.ip);
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result;
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || req.cookies?.refreshToken;
    const result = await this.authService.refreshTokens(token, req.ip);
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(user.id, user.sessionId, user.institutionId, req.ip);
    res.clearCookie('refreshToken', { path: '/api/v1/auth' });
    return { message: 'Logged out successfully' };
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('security.sessions.manage')
  @Get('sessions')
  async listSessions(@CurrentUser() user: AuthUser) {
    return this.authService.listSessions(user.id);
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('security.sessions.manage')
  @Delete('sessions/:id')
  async revokeSession(@CurrentUser() user: AuthUser, @Param('id') sessionId: string) {
    await this.authService.revokeSession(user.id, sessionId);
    return { message: 'Session revoked' };
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('security.mfa.manage')
  @Post('mfa/setup')
  async setupMfa(@CurrentUser() user: AuthUser) {
    return this.authService.setupMfa(user.id);
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('security.mfa.manage')
  @Post('mfa/verify')
  async activateMfa(@CurrentUser() user: AuthUser, @Body() dto: VerifyMfaDto) {
    return this.authService.activateMfa(user.id, user.institutionId, dto.code);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(dto.email, req.ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(dto, req.ip);
  }

  @ApiBearerAuth('JWT-auth')
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, user.institutionId, dto);
  }
}
