import { CallHandler, ExecutionContext } from '@nestjs/common';
import { ErrorCode, otpVerifySchema, uploadUrlRequestSchema } from '@kaamsetu/shared';
import { lastValueFrom, of } from 'rxjs';
import { IdempotencyInterceptor } from '../common/interceptors/idempotency.interceptor';
import { redactSensitive } from '../common/logging/redaction';

describe('Security hardening (redaction, upload validation, role injection, idempotency)', () => {
  it('redacts sensitive secrets and masks mobile numbers in structured logs', () => {
    const redacted = redactSensitive({
      authorization: 'Bearer super-secret-jwt',
      otp: '123456',
      refreshToken: 'rt-secret',
      mfaSecretEnc: 'JBSWY3DPEHPK3PXP',
      mobile: '+919876543210',
      nested: { codeHash: 'abc', oldMobile: '9876500001' },
    }) as Record<string, unknown>;

    expect(redacted.authorization).toBe('[REDACTED]');
    expect(redacted.otp).toBe('[REDACTED]');
    expect(redacted.refreshToken).toBe('[REDACTED]');
    expect(redacted.mfaSecretEnc).toBe('[REDACTED]');
    expect(redacted.mobile).toBe('******3210');
    expect((redacted.nested as Record<string, unknown>).codeHash).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).oldMobile).toBe('******0001');
  });

  it('rejects unsafe upload MIME types, oversized files, and path-traversal filenames', () => {
    expect(
      uploadUrlRequestSchema.safeParse({
        contentType: 'image/svg+xml',
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      uploadUrlRequestSchema.safeParse({
        contentType: 'image/jpeg',
        sizeBytes: 5 * 1024 * 1024,
      }).success,
    ).toBe(false);

    expect(
      uploadUrlRequestSchema.safeParse({
        contentType: 'image/jpeg',
        sizeBytes: 1024,
        fileName: '../../secret.jpg',
      }).success,
    ).toBe(false);

    expect(
      uploadUrlRequestSchema.safeParse({
        contentType: 'image/webp',
        sizeBytes: 500_000,
        fileName: 'shop-front.webp',
      }).success,
    ).toBe(true);
  });

  it('rejects client attempts to self-assign admin or removed roles via OTP verification DTO', () => {
    for (const invalidRole of ['ADMIN', 'SUPER_ADMIN', 'BUSINESS_STAFF']) {
      const attempt = otpVerifySchema.safeParse({
        mobile: '9876543210',
        otp: '123456',
        requestedRole: invalidRole,
      });
      expect(attempt.success).toBe(false);
    }
  });

  it('replays matching Idempotency-Key and rejects conflicting payload reuse', async () => {
    const records: Array<Record<string, unknown>> = [];
    const prismaMock = {
      idempotencyKey: {
        findUnique: jest.fn(async ({ where }) => {
          const k = where.key_userId_path;
          return (
            records.find((r) => r.key === k.key && r.userId === k.userId && r.path === k.path) ??
            null
          );
        }),
        upsert: jest.fn(async ({ where, create }) => {
          const k = where.key_userId_path;
          const idx = records.findIndex(
            (r) => r.key === k.key && r.userId === k.userId && r.path === k.path,
          );
          if (idx >= 0) {
            records[idx] = create;
          } else {
            records.push(create);
          }
          return create;
        }),
      },
    };

    const interceptor = new IdempotencyInterceptor(prismaMock as never);

    const makeCtx = (body: unknown): ExecutionContext =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            path: '/api/v1/jobs/1/applications',
            headers: { 'idempotency-key': 'idem-1' },
            user: { userId: 'u-1' },
            body,
          }),
          getResponse: () => ({ statusCode: 201, status: jest.fn() }),
        }),
      }) as unknown as ExecutionContext;

    let handlerCalls = 0;
    const handler: CallHandler = {
      handle: () => {
        handlerCalls++;
        return of({ id: 'app-1' });
      },
    };

    const r1 = await lastValueFrom(interceptor.intercept(makeCtx({ consent: true }), handler));
    expect(r1).toEqual({ id: 'app-1' });
    expect(handlerCalls).toBe(1);

    // Same key + same payload replays stored result without calling handler again
    const r2 = await lastValueFrom(interceptor.intercept(makeCtx({ consent: true }), handler));
    expect(r2).toEqual({ id: 'app-1' });
    expect(handlerCalls).toBe(1);

    // Same key + different payload throws IDEMPOTENCY_CONFLICT
    await expect(
      lastValueFrom(interceptor.intercept(makeCtx({ consent: false }), handler)),
    ).rejects.toMatchObject({ code: ErrorCode.IDEMPOTENCY_CONFLICT });
  });
});
