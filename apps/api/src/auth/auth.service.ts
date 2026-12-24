import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ADMIN_ROLES,
  ErrorCode,
  OtpPurpose,
  UserRole,
  UserStatus,
  resolveLocale,
} from '@kaamsetu/shared';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { AuditService } from '../common/audit/audit.service';
import { AppException } from '../common/errors/app.exception';
import { generateBase32Secret, verifyTotpCode } from '../common/utils/totp';
import { getEnv } from '../config/env.config';
import { PrismaService } from '../prisma/prisma.service';
import { OTP_PROVIDER, OtpProvider } from '../providers/interfaces';

function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function maskMobile(mobile: string): string {
  return `******${mobile.slice(-4)}`;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    @Inject(OTP_PROVIDER) private readonly otpProvider: OtpProvider,
  ) {}

  async requestOtp(params: {
    mobile: string;
    purpose: OtpPurpose;
    preferredLanguage?: string;
    deviceId?: string;
    ip?: string;
  }) {
    const env = getEnv();
    const now = new Date();
    const ipHash = params.ip ? hashSecret(params.ip).slice(0, 16) : null;

    // 1. Check resend cooldown for this mobile
    const latest = await this.prisma.otpChallenge.findFirst({
      where: {
        mobile: params.mobile,
        purpose: params.purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (latest && latest.cooldownUntil > now) {
      const retryAfterSeconds = Math.ceil((latest.cooldownUntil.getTime() - now.getTime()) / 1000);
      throw new AppException(
        ErrorCode.OTP_COOLDOWN,
        HttpStatus.TOO_MANY_REQUESTS,
        'OTP cooldown active',
        {
          retryAfterSeconds,
        },
      );
    }

    // 2. Check sliding window rate limit per mobile and per IP
    const windowStart = new Date(now.getTime() - env.OTP_REQUEST_WINDOW_SECONDS * 1000);
    const mobileCount = await this.prisma.otpChallenge.count({
      where: { mobile: params.mobile, createdAt: { gte: windowStart } },
    });
    if (mobileCount >= env.OTP_MAX_REQUESTS_PER_WINDOW) {
      throw new AppException(
        ErrorCode.OTP_RATE_LIMITED,
        HttpStatus.TOO_MANY_REQUESTS,
        'Too many OTP requests for this mobile number',
      );
    }

    if (ipHash) {
      const ipCount = await this.prisma.otpChallenge.count({
        where: { ipHash, createdAt: { gte: windowStart } },
      });
      if (ipCount >= env.OTP_MAX_REQUESTS_PER_WINDOW * 3) {
        throw new AppException(
          ErrorCode.OTP_RATE_LIMITED,
          HttpStatus.TOO_MANY_REQUESTS,
          'Too many OTP requests from this network',
        );
      }
    }

    // 3. Create challenge with CSPRNG 6-digit OTP
    const otp = randomInt(100000, 1000000).toString();
    const salt = randomBytes(16).toString('hex');
    const codeHash = `${salt}:${hashSecret(`${salt}:${otp}`)}`;

    const expiresAt = new Date(now.getTime() + env.OTP_EXPIRY_SECONDS * 1000);
    const cooldownUntil = new Date(now.getTime() + env.OTP_RESEND_COOLDOWN_SECONDS * 1000);

    await this.prisma.otpChallenge.create({
      data: {
        mobile: params.mobile,
        codeHash,
        purpose: params.purpose,
        attempts: 0,
        maxAttempts: env.OTP_MAX_ATTEMPTS,
        expiresAt,
        cooldownUntil,
        ipHash,
        deviceId: params.deviceId ?? null,
      },
    });

    // Never dispatch external SMS for dev demo numbers (+91900000xxxx) in non-mock environments
    const isDemoNumber = params.mobile.startsWith('+91900000');
    if (isDemoNumber && process.env.NODE_ENV === 'production') {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Demo numbers are disabled in production',
      );
    }

    await this.otpProvider.sendOtp({
      mobile: params.mobile,
      otp,
      locale: resolveLocale(params.preferredLanguage),
      purpose: params.purpose,
    });

    // Uniform response avoids revealing whether the mobile number is registered
    return {
      accepted: true,
      mobileMasked: maskMobile(params.mobile),
      expiresInSeconds: env.OTP_EXPIRY_SECONDS,
      cooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  async verifyOtp(params: {
    mobile: string;
    otp: string;
    requestedRole?: UserRole.WORKER | UserRole.BUSINESS_OWNER;
    preferredLanguage?: string;
    deviceInfo?: string;
    ip?: string;
  }) {
    const env = getEnv();
    const now = new Date();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        mobile: params.mobile,
        purpose: OtpPurpose.LOGIN,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt <= now) {
      throw new AppException(
        ErrorCode.OTP_EXPIRED,
        HttpStatus.BAD_REQUEST,
        'OTP expired or not found',
      );
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new AppException(
        ErrorCode.OTP_ATTEMPTS_EXCEEDED,
        HttpStatus.TOO_MANY_REQUESTS,
        'Maximum OTP attempts exceeded',
      );
    }

    const [salt, expectedHex] = challenge.codeHash.split(':');
    const actualHex = hashSecret(`${salt}:${params.otp}`);
    const matches =
      Boolean(salt && expectedHex) &&
      expectedHex.length === actualHex.length &&
      timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(actualHex, 'hex'));

    if (!matches) {
      const updated = await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      if (updated.attempts >= updated.maxAttempts) {
        throw new AppException(
          ErrorCode.OTP_ATTEMPTS_EXCEEDED,
          HttpStatus.TOO_MANY_REQUESTS,
          'Maximum OTP attempts exceeded',
        );
      }
      throw new AppException(ErrorCode.OTP_INVALID, HttpStatus.BAD_REQUEST, 'Invalid OTP', {
        remainingAttempts: updated.maxAttempts - updated.attempts,
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });

      let user = await tx.user.findUnique({ where: { mobile: params.mobile } });
      let isNewUser = false;

      if (!user) {
        isNewUser = true;
        // Public registration can ONLY create WORKER or BUSINESS_OWNER; never admin/staff
        const safeRole =
          params.requestedRole === UserRole.BUSINESS_OWNER
            ? UserRole.BUSINESS_OWNER
            : UserRole.WORKER;

        user = await tx.user.create({
          data: {
            mobile: params.mobile,
            role: safeRole,
            preferredLanguage: resolveLocale(params.preferredLanguage),
          },
        });
      } else if (user.status === UserStatus.SUSPENDED) {
        throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, 'Account is suspended');
      }

      const rawRefreshToken = randomBytes(48).toString('base64url');
      const refreshTokenHash = hashSecret(rawRefreshToken);
      const refreshExpiresAt = new Date(now.getTime() + env.JWT_REFRESH_TTL_SECONDS * 1000);
      const isAdminUser = (ADMIN_ROLES as readonly string[]).includes(user.role);
      const bypassDevMfa =
        isAdminUser && env.NODE_ENV !== 'production' && env.ADMIN_MFA_REQUIRED === 'false';

      const session = await tx.session.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          mfaVerified: bypassDevMfa,
          deviceInfo: params.deviceInfo ?? null,
          ipHash: params.ip ? hashSecret(params.ip).slice(0, 16) : null,
          expiresAt: refreshExpiresAt,
        },
      });

      return { user, session, rawRefreshToken, isNewUser, bypassDevMfa };
    });

    const accessToken = await this.signAccessToken(result.user.id, result.session.id);
    const isAdmin = (ADMIN_ROLES as readonly string[]).includes(result.user.role);

    if (result.isNewUser) {
      await this.auditService.record({
        actorUserId: result.user.id,
        actorRole: result.user.role,
        action: 'USER_REGISTERED_OTP',
        entityType: 'user',
        entityId: result.user.id,
        afterSummary: { role: result.user.role, preferredLanguage: result.user.preferredLanguage },
        ip: params.ip,
      });
    }

    return {
      accessToken,
      refreshToken: result.rawRefreshToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      isNewUser: result.isNewUser,
      mfaRequired: isAdmin && !result.bypassDevMfa,
      user: {
        id: result.user.id,
        mobileMasked: maskMobile(result.user.mobile),
        role: result.user.role,
        status: result.user.status,
        preferredLanguage: result.user.preferredLanguage,
        mfaEnabled: result.user.mfaEnabled,
      },
    };
  }

  async refreshTokens(refreshToken: string, ip?: string) {
    const env = getEnv();
    const tokenHash = hashSecret(refreshToken);
    const now = new Date();

    const session = await this.prisma.session.findFirst({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });

    if (!session) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Invalid refresh token',
      );
    }

    // Reuse detection: if a revoked refresh token is replayed, revoke all user sessions
    if (session.revokedAt !== null) {
      await this.prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Refresh token reuse detected; sessions revoked',
      );
    }

    if (session.expiresAt <= now || session.user.status === UserStatus.SUSPENDED) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Refresh token expired',
      );
    }

    const nextRefreshToken = randomBytes(48).toString('base64url');
    const nextRefreshHash = hashSecret(nextRefreshToken);
    const nextExpiresAt = new Date(now.getTime() + env.JWT_REFRESH_TTL_SECONDS * 1000);

    const newSession = await this.prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      return tx.session.create({
        data: {
          userId: session.userId,
          refreshTokenHash: nextRefreshHash,
          mfaVerified: session.mfaVerified,
          deviceInfo: session.deviceInfo,
          ipHash: ip ? hashSecret(ip).slice(0, 16) : session.ipHash,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const accessToken = await this.signAccessToken(session.userId, newSession.id);
    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
    };
  }

  async logout(userId: string, sessionId: string, allSessions = false) {
    const now = new Date();
    if (allSessions) {
      await this.prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
    } else {
      await this.prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: now },
      });
    }
    return { loggedOut: true };
  }

  async setupAdminMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(ADMIN_ROLES as readonly string[]).includes(user.role)) {
      throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, 'Admin role required');
    }
    if (user.mfaEnabled && user.mfaSecretEnc) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        HttpStatus.CONFLICT,
        'MFA already enrolled; contact super admin to reset',
      );
    }

    const secret = generateBase32Secret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEnc: secret },
    });

    const otpauthUrl = `otpauth://totp/KaamSetu:${encodeURIComponent(user.mobile)}?secret=${secret}&issuer=KaamSetu`;
    return {
      secret,
      otpauthUrl,
    };
  }

  async verifyAdminMfa(userId: string, sessionId: string, code: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(ADMIN_ROLES as readonly string[]).includes(user.role)) {
      throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, 'Admin role required');
    }
    if (!user.mfaSecretEnc) {
      throw new AppException(
        ErrorCode.MFA_REQUIRED,
        HttpStatus.BAD_REQUEST,
        'MFA setup not completed',
      );
    }

    const valid = verifyTotpCode(user.mfaSecretEnc, code);
    if (!valid) {
      throw new AppException(ErrorCode.MFA_INVALID, HttpStatus.UNAUTHORIZED, 'Invalid MFA code');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { mfaEnabled: true },
      }),
      this.prisma.session.update({
        where: { id: sessionId },
        data: { mfaVerified: true },
      }),
    ]);

    await this.auditService.record({
      actorUserId: userId,
      actorRole: user.role,
      action: 'ADMIN_MFA_VERIFIED',
      entityType: 'session',
      entityId: sessionId,
      ip,
    });

    return { mfaVerified: true };
  }

  async requestAccountRecovery(params: {
    oldMobile: string;
    newMobile: string;
    notes: string;
    ip?: string;
  }) {
    const existing = await this.prisma.user.findUnique({
      where: { mobile: params.oldMobile },
      select: { id: true },
    });

    const recovery = await this.prisma.accountRecoveryRequest.create({
      data: {
        oldMobile: params.oldMobile,
        newMobile: params.newMobile,
        userId: existing?.id ?? null,
        notes: params.notes,
        status: 'PENDING',
      },
    });

    await this.auditService.record({
      actorUserId: existing?.id ?? null,
      actorRole: 'ANONYMOUS',
      action: 'ACCOUNT_RECOVERY_REQUESTED',
      entityType: 'account_recovery_request',
      entityId: recovery.id,
      afterSummary: {
        oldMobileMasked: maskMobile(params.oldMobile),
        newMobileMasked: maskMobile(params.newMobile),
      },
      ip: params.ip,
    });

    return {
      requestId: recovery.id,
      status: recovery.status,
    };
  }

  private async signAccessToken(userId: string, sessionId: string): Promise<string> {
    const env = getEnv();
    return this.jwtService.signAsync(
      { sub: userId, sid: sessionId, type: 'access' },
      { secret: env.JWT_ACCESS_SECRET, expiresIn: env.JWT_ACCESS_TTL_SECONDS },
    );
  }
}
