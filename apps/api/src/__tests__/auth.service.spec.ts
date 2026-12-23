import { HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, OtpPurpose, UserRole, UserStatus } from '@kaamsetu/shared';
import { AuthService } from '../auth/auth.service';
import { AppException } from '../common/errors/app.exception';
import { generateTotpCode } from '../common/utils/totp';
import { resetEnvCacheForTest } from '../config/env.config';
import { MockOtpProvider } from '../providers/mock-providers';

describe('AuthService (OTP limits, cooldown, expiry, role safety, refresh rotation, MFA)', () => {
  let challenges: Array<Record<string, unknown>>;
  let users: Array<Record<string, unknown>>;
  let sessions: Array<Record<string, unknown>>;
  let audits: Array<Record<string, unknown>>;
  let otpProvider: MockOtpProvider;
  let authService: AuthService;

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters';
    process.env.OTP_EXPIRY_SECONDS = '300';
    process.env.OTP_RESEND_COOLDOWN_SECONDS = '45';
    process.env.OTP_MAX_ATTEMPTS = '3';
    process.env.OTP_REQUEST_WINDOW_SECONDS = '900';
    process.env.OTP_MAX_REQUESTS_PER_WINDOW = '3';
    resetEnvCacheForTest();

    challenges = [];
    users = [];
    sessions = [];
    audits = [];

    const prismaMock: Record<string, unknown> = {
      otpChallenge: {
        findFirst: jest.fn(async ({ where }) => {
          const filtered = challenges
            .filter(
              (c) =>
                c.mobile === where.mobile &&
                (where.purpose === undefined || c.purpose === where.purpose) &&
                (where.consumedAt === undefined || c.consumedAt === where.consumedAt),
            )
            .sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime());
          return filtered[0] ?? null;
        }),
        count: jest.fn(async ({ where }) => {
          return challenges.filter((c) => {
            if (where.mobile && c.mobile !== where.mobile) return false;
            if (where.ipHash && c.ipHash !== where.ipHash) return false;
            if (where.createdAt?.gte && (c.createdAt as Date) < where.createdAt.gte) return false;
            return true;
          }).length;
        }),
        create: jest.fn(async ({ data }) => {
          const rec = {
            id: `chal-${challenges.length + 1}`,
            createdAt: new Date(),
            consumedAt: null,
            ...data,
          };
          challenges.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const rec = challenges.find((c) => c.id === where.id)!;
          if (data.attempts?.increment) {
            rec.attempts = (rec.attempts as number) + data.attempts.increment;
          }
          if (data.consumedAt) {
            rec.consumedAt = data.consumedAt;
          }
          return rec;
        }),
      },
      user: {
        findUnique: jest.fn(async ({ where }) => {
          return (
            users.find((u) => (where.mobile ? u.mobile === where.mobile : u.id === where.id)) ??
            null
          );
        }),
        create: jest.fn(async ({ data }) => {
          const rec = {
            id: `user-${users.length + 1}`,
            status: UserStatus.ACTIVE,
            mfaEnabled: false,
            mfaSecretEnc: null,
            ...data,
          };
          users.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const rec = users.find((u) => u.id === where.id)!;
          Object.assign(rec, data);
          return rec;
        }),
      },
      session: {
        create: jest.fn(async ({ data }) => {
          const rec = {
            id: `sess-${sessions.length + 1}`,
            revokedAt: null,
            createdAt: new Date(),
            ...data,
          };
          sessions.push(rec);
          return rec;
        }),
        findFirst: jest.fn(async ({ where }) => {
          const sess = sessions.find((s) => s.refreshTokenHash === where.refreshTokenHash);
          if (!sess) return null;
          const user = users.find((u) => u.id === sess.userId);
          return { ...sess, user };
        }),
        update: jest.fn(async ({ where, data }) => {
          const sess = sessions.find((s) => s.id === where.id)!;
          Object.assign(sess, data);
          return sess;
        }),
        updateMany: jest.fn(async ({ where, data }) => {
          sessions
            .filter(
              (s) =>
                (!where.userId || s.userId === where.userId) &&
                (where.revokedAt === undefined || s.revokedAt === where.revokedAt),
            )
            .forEach((s) => Object.assign(s, data));
          return { count: 1 };
        }),
      },
      $transaction: jest.fn(async (arg: unknown): Promise<unknown> => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => Promise<unknown>)(prismaMock);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const auditMock = {
      record: jest.fn(async (entry) => {
        audits.push(entry);
      }),
    };

    otpProvider = new MockOtpProvider();
    authService = new AuthService(
      prismaMock as never,
      new JwtService({}),
      auditMock as never,
      otpProvider,
    );
  });

  it('enforces resend cooldown and sliding-window OTP rate limits', async () => {
    const res1 = await authService.requestOtp({
      mobile: '+919876543210',
      purpose: OtpPurpose.LOGIN,
      ip: '127.0.0.1',
    });
    expect(res1.accepted).toBe(true);
    expect(otpProvider.sentHistory).toHaveLength(1);

    // Immediate resend hits cooldown
    await expect(
      authService.requestOtp({
        mobile: '+919876543210',
        purpose: OtpPurpose.LOGIN,
        ip: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_COOLDOWN });

    // Simulate cooldown expiry for 2 more requests, then 4th hits window limit (max=3)
    challenges.forEach((c) => {
      c.cooldownUntil = new Date(Date.now() - 1000);
    });
    await authService.requestOtp({
      mobile: '+919876543210',
      purpose: OtpPurpose.LOGIN,
      ip: '127.0.0.1',
    });

    challenges.forEach((c) => {
      c.cooldownUntil = new Date(Date.now() - 1000);
    });
    await authService.requestOtp({
      mobile: '+919876543210',
      purpose: OtpPurpose.LOGIN,
      ip: '127.0.0.1',
    });

    challenges.forEach((c) => {
      c.cooldownUntil = new Date(Date.now() - 1000);
    });
    await expect(
      authService.requestOtp({
        mobile: '+919876543210',
        purpose: OtpPurpose.LOGIN,
        ip: '127.0.0.1',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_RATE_LIMITED });
  });

  it('locks OTP after max wrong attempts and rejects expired OTPs', async () => {
    await authService.requestOtp({ mobile: '+919876543210', purpose: OtpPurpose.LOGIN });

    await expect(
      authService.verifyOtp({ mobile: '+919876543210', otp: '000000' }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_INVALID });

    await expect(
      authService.verifyOtp({ mobile: '+919876543210', otp: '000000' }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_INVALID });

    // 3rd wrong attempt triggers OTP_ATTEMPTS_EXCEEDED
    await expect(
      authService.verifyOtp({ mobile: '+919876543210', otp: '000000' }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_ATTEMPTS_EXCEEDED });

    // Even real OTP cannot succeed once attempts exceeded
    const realOtp = otpProvider.sentHistory[0].otp;
    await expect(
      authService.verifyOtp({ mobile: '+919876543210', otp: realOtp }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_ATTEMPTS_EXCEEDED });

    // Expired OTP check
    challenges[0].attempts = 0;
    challenges[0].expiresAt = new Date(Date.now() - 1000);
    await expect(
      authService.verifyOtp({ mobile: '+919876543210', otp: realOtp }),
    ).rejects.toMatchObject({ code: ErrorCode.OTP_EXPIRED });
  });

  it('derives existing user role from DB and rotates/revokes refresh tokens on reuse', async () => {
    users.push({
      id: 'admin-1',
      mobile: '+919876543211',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: false,
      mfaSecretEnc: null,
    });

    await authService.requestOtp({ mobile: '+919876543211', purpose: OtpPurpose.LOGIN });
    const otp = otpProvider.sentHistory[0].otp;

    // Even if client sends requestedRole=WORKER, DB role ADMIN is preserved
    const verified = await authService.verifyOtp({
      mobile: '+919876543211',
      otp,
      requestedRole: UserRole.WORKER,
    });
    expect(verified.user.role).toBe(UserRole.ADMIN);
    expect(verified.mfaRequired).toBe(true);

    // Refresh token rotation
    const rotated = await authService.refreshTokens(verified.refreshToken);
    expect(rotated.refreshToken).not.toBe(verified.refreshToken);

    // Replaying old refresh token revokes all sessions
    await expect(authService.refreshTokens(verified.refreshToken)).rejects.toBeInstanceOf(
      AppException,
    );
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
  });

  it('enrolls and verifies admin TOTP MFA', async () => {
    users.push({
      id: 'admin-2',
      mobile: '+919876543212',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: false,
      mfaSecretEnc: null,
    });
    sessions.push({
      id: 'sess-admin-2',
      userId: 'admin-2',
      refreshTokenHash: 'x',
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const { secret } = await authService.setupAdminMfa('admin-2');
    const code = generateTotpCode(secret);

    const res = await authService.verifyAdminMfa('admin-2', 'sess-admin-2', code);
    expect(res.mfaVerified).toBe(true);
    expect(sessions[0].mfaVerified).toBe(true);
    expect(audits.some((a) => a.action === 'ADMIN_MFA_VERIFIED')).toBe(true);

    await expect(
      authService.verifyAdminMfa('admin-2', 'sess-admin-2', '000000'),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED, code: ErrorCode.MFA_INVALID });
  });
});
