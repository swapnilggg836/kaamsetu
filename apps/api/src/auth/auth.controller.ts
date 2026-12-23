import { Body, Controller, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ADMIN_ROLES,
  OtpPurpose,
  UserRole,
  accountRecoveryRequestSchema,
  mfaVerifySchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshTokenSchema,
} from '@kaamsetu/shared';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  Roles,
} from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  requestOtp(
    @Body(new ZodValidationPipe(otpRequestSchema))
    body: { mobile: string; purpose: OtpPurpose; preferredLanguage?: string; deviceId?: string },
    @Req() req: Request,
  ) {
    return this.authService.requestOtp({
      ...body,
      ip: req.ip,
    });
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  verifyOtp(
    @Body(new ZodValidationPipe(otpVerifySchema))
    body: {
      mobile: string;
      otp: string;
      requestedRole?: UserRole.WORKER | UserRole.BUSINESS_OWNER;
      preferredLanguage?: string;
      deviceInfo?: string;
    },
    @Req() req: Request,
  ) {
    return this.authService.verifyOtp({
      ...body,
      ip: req.ip,
    });
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: { refreshToken: string },
    @Req() req: Request,
  ) {
    return this.authService.refreshTokens(body.refreshToken, req.ip);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@CurrentUser() user: AuthenticatedUser, @Query('all') all?: string) {
    return this.authService.logout(user.userId, user.sessionId, all === 'true');
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @Post('mfa/setup')
  setupMfa(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.setupAdminMfa(user.userId);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  verifyMfa(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(mfaVerifySchema)) body: { code: string },
    @Req() req: Request,
  ) {
    return this.authService.verifyAdminMfa(user.userId, user.sessionId, body.code, req.ip);
  }

  @Public()
  @Post('recovery/request')
  requestRecovery(
    @Body(new ZodValidationPipe(accountRecoveryRequestSchema))
    body: { oldMobile: string; newMobile: string; notes: string },
    @Req() req: Request,
  ) {
    return this.authService.requestAccountRecovery({ ...body, ip: req.ip });
  }
}
