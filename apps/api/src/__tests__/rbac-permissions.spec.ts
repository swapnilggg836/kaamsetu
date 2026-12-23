import { INestApplication } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ErrorCode, UserRole, UserStatus } from '@kaamsetu/shared';
import request from 'supertest';
import { AdminModule } from '../admin/admin.module';
import { CategoriesModule } from '../categories/categories.module';
import { ServiceAreaModule } from '../service-area/service-area.module';
import { WorkersModule } from '../workers/workers.module';
import { AuditModule } from '../common/audit/audit.service';
import { GlobalExceptionFilter } from '../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { resetEnvCacheForTest } from '../config/env.config';
import { PrismaModule, PrismaService } from '../prisma/prisma.service';
import { ProvidersModule } from '../providers/providers.module';
import { UsersModule } from '../users/users.module';

describe('RBAC, MFA & Permission Guards (HTTP integration)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const mockUsers: Record<
    string,
    {
      id: string;
      mobile: string;
      role: UserRole;
      status: UserStatus;
      preferredLanguage: string;
      mfaEnabled: boolean;
    }
  > = {
    worker: {
      id: '11111111-1111-4111-8111-111111111111',
      mobile: '+919000000001',
      role: UserRole.WORKER,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: false,
    },
    owner: {
      id: '22222222-2222-4222-8222-222222222222',
      mobile: '+919000000002',
      role: UserRole.BUSINESS_OWNER,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: false,
    },
    adminNoMfa: {
      id: '33333333-3333-4333-8333-333333333333',
      mobile: '+919000000003',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: true,
    },
    adminMfa: {
      id: '44444444-4444-4444-8444-444444444444',
      mobile: '+919000000004',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      preferredLanguage: 'mr',
      mfaEnabled: true,
    },
  };

  const mockSessions: Record<
    string,
    {
      id: string;
      userId: string;
      mfaVerified: boolean;
      revokedAt: Date | null;
      expiresAt: Date;
      user: (typeof mockUsers)[string];
    }
  > = {
    'sess-worker': {
      id: 'sess-worker',
      userId: mockUsers.worker.id,
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 600_000),
      user: mockUsers.worker,
    },
    'sess-owner': {
      id: 'sess-owner',
      userId: mockUsers.owner.id,
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 600_000),
      user: mockUsers.owner,
    },
    'sess-admin-nomfa': {
      id: 'sess-admin-nomfa',
      userId: mockUsers.adminNoMfa.id,
      mfaVerified: false,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 600_000),
      user: mockUsers.adminNoMfa,
    },
    'sess-admin-mfa': {
      id: 'sess-admin-mfa',
      userId: mockUsers.adminMfa.id,
      mfaVerified: true,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 600_000),
      user: mockUsers.adminMfa,
    },
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters';
    resetEnvCacheForTest();

    const prismaMock = {
      session: {
        findUnique: jest.fn(async ({ where }) => mockSessions[where.id] ?? null),
      },
      user: {
        findUniqueOrThrow: jest.fn(async ({ where }) => {
          const found = Object.values(mockUsers).find((u) => u.id === where.id);
          return { ...found, workerProfile: null, ownedBusinesses: [], createdAt: new Date() };
        }),
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
      business: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
      job: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
        groupBy: jest.fn(async () => []),
      },
      application: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
      report: { count: jest.fn(async () => 0) },
      village: { findMany: jest.fn(async () => []) },
      savedJob: {
        findMany: jest.fn(async () => []),
      },
      category: {
        findMany: jest.fn(async () => []),
      },
      auditLog: {
        create: jest.fn(async () => ({ id: 'log-1' })),
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
      $transaction: jest.fn(async (arg: unknown) => (Array.isArray(arg) ? Promise.all(arg) : null)),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PrismaModule,
        ProvidersModule,
        JwtModule.register({}),
        AuditModule,
        UsersModule,
        CategoriesModule,
        AdminModule,
        ServiceAreaModule,
        WorkersModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_FILTER, useClass: GlobalExceptionFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  const signToken = (userId: string, sessionId: string) =>
    jwtService.sign(
      { sub: userId, sid: sessionId, type: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET },
    );

  it('allows public GET /categories without token', async () => {
    await request(app.getHttpServer()).get('/api/v1/categories').expect(200);
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/me').expect(401);
    expect(res.body.code).toBe(ErrorCode.UNAUTHORIZED);
  });

  it('blocks WORKER and BUSINESS_OWNER from all admin routes (403 FORBIDDEN)', async () => {
    const workerToken = signToken(mockUsers.worker.id, 'sess-worker');
    const ownerToken = signToken(mockUsers.owner.id, 'sess-owner');
    const adminMfaToken = signToken(mockUsers.adminMfa.id, 'sess-admin-mfa');

    // Only WORKER can access /me/saved-jobs
    await request(app.getHttpServer())
      .get('/api/v1/me/saved-jobs')
      .set('Authorization', `Bearer ${workerToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/me/saved-jobs')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/me/saved-jobs')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(403);

    const adminGetRoutes = [
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/users',
      '/api/v1/admin/businesses',
      '/api/v1/admin/jobs',
      '/api/v1/admin/analytics/overview',
      '/api/v1/admin/analytics/charts',
      '/api/v1/admin/categories',
      '/api/v1/admin/villages',
    ];

    for (const path of adminGetRoutes) {
      const rw = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${workerToken}`)
        .expect(403);
      expect(rw.body.code).toBe(ErrorCode.FORBIDDEN);

      const ro = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(403);
      expect(ro.body.code).toBe(ErrorCode.FORBIDDEN);
    }

    const r2 = await request(app.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        slug: 'test-cat',
        canonicalName: 'Test Cat',
        translations: [{ locale: 'mr', displayName: 'चाचणी', needsNativeReview: true }],
      })
      .expect(403);
    expect(r2.body.code).toBe(ErrorCode.FORBIDDEN);
  });

  it('requires MFA for admin routes (403 MFA_REQUIRED when unverified, 200 when verified)', async () => {
    const adminNoMfaToken = signToken(mockUsers.adminNoMfa.id, 'sess-admin-nomfa');
    const adminMfaToken = signToken(mockUsers.adminMfa.id, 'sess-admin-mfa');

    const blocked = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminNoMfaToken}`)
      .expect(403);
    expect(blocked.body.code).toBe(ErrorCode.MFA_REQUIRED);

    await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/admin/businesses')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/admin/jobs')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/charts')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    const villagesRes = await request(app.getHttpServer())
      .get('/api/v1/admin/villages')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .expect(200);
    expect(Array.isArray(villagesRes.body)).toBe(true);
  });
});
