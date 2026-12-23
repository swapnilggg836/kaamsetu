import {
  BusinessVerificationStatus,
  ErrorCode,
  ReportStatus,
  ReportTargetType,
  UserRole,
  UserStatus,
} from '@kaamsetu/shared';
import { AdminService } from '../admin/admin.module';
import { BusinessesService } from '../businesses/businesses.service';
import { MockOtpProvider, MockStorageProvider } from '../providers/mock-providers';
import { ReportsService } from '../reports/reports.module';
import { UsersService } from '../users/users.module';

describe('Reports, Appeals, Assisted Registration & Account Deletion', () => {
  let reports: Array<Record<string, unknown>>;
  let users: Array<Record<string, unknown>>;
  let sessions: Array<Record<string, unknown>>;
  let businesses: Array<Record<string, unknown>>;
  let audits: Array<Record<string, unknown>>;
  let notifications: Array<Record<string, unknown>>;

  let reportsService: ReportsService;
  let adminService: AdminService;
  let usersService: UsersService;
  let businessesService: BusinessesService;
  let otpProvider: MockOtpProvider;

  const worker = {
    userId: 'worker-1',
    sessionId: 'sess-w1',
    role: UserRole.WORKER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const owner = {
    userId: 'owner-1',
    sessionId: 'sess-o1',
    role: UserRole.BUSINESS_OWNER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const admin = {
    userId: 'admin-1',
    sessionId: 'sess-a1',
    role: UserRole.ADMIN,
    mfaVerified: true,
    preferredLanguage: 'mr',
  };

  const villageId = '11111111-1111-4111-8111-111111111111';
  const bizId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    reports = [];
    users = [
      {
        id: worker.userId,
        mobile: '+919876500001',
        role: UserRole.WORKER,
        status: UserStatus.ACTIVE,
      },
    ];
    sessions = [{ id: 'sess-w1', userId: worker.userId, revokedAt: null }];
    businesses = [
      {
        id: bizId,
        ownerUserId: owner.userId,
        name: 'Suspended Shop',
        verificationStatus: BusinessVerificationStatus.SUSPENDED,
        members: [],
        locations: [],
      },
    ];
    audits = [];
    notifications = [];
    otpProvider = new MockOtpProvider();

    const prismaMock: Record<string, unknown> = {
      report: {
        create: jest.fn(async ({ data }) => {
          const rec = {
            id: `rep-${reports.length + 1}`,
            createdAt: new Date(),
            resolvedAt: null,
            ...data,
          };
          reports.push(rec);
          return rec;
        }),
        findMany: jest.fn(async ({ where }) =>
          reports.filter((r) => !where.reporterUserId || r.reporterUserId === where.reporterUserId),
        ),
        findUnique: jest.fn(async ({ where }) => reports.find((r) => r.id === where.id) ?? null),
        update: jest.fn(async ({ where, data }) => {
          const r = reports.find((x) => x.id === where.id)!;
          Object.assign(r, data);
          return r;
        }),
        count: jest.fn(async () => reports.length),
      },
      user: {
        findUnique: jest.fn(
          async ({ where }) => users.find((u) => u.mobile === where.mobile) ?? null,
        ),
        create: jest.fn(async ({ data }) => {
          const rec = { id: `u-${users.length + 1}`, status: UserStatus.ACTIVE, ...data };
          users.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const u = users.find((x) => x.id === where.id)!;
          Object.assign(u, data);
          return u;
        }),
      },
      session: {
        updateMany: jest.fn(async ({ where, data }) => {
          sessions
            .filter((s) => s.userId === where.userId && s.revokedAt === null)
            .forEach((s) => Object.assign(s, data));
          return { count: 1 };
        }),
      },
      workerProfile: {
        upsert: jest.fn(async ({ create }) => ({ id: 'wp-assisted-1', ...create })),
      },
      workerSkill: {
        deleteMany: jest.fn(async () => undefined),
        createMany: jest.fn(async () => undefined),
      },
      business: {
        findUnique: jest.fn(async ({ where }) => businesses.find((b) => b.id === where.id) ?? null),
      },
      $transaction: jest.fn(async (arg: unknown): Promise<unknown> => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => Promise<unknown>)(prismaMock);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const notificationsMock = {
      notifyEvent: jest.fn(async (n) => {
        notifications.push(n);
        return { deduplicated: false };
      }),
    };

    const auditMock = {
      record: jest.fn(async (entry) => {
        audits.push(entry);
      }),
    };

    const serviceAreaMock = {
      validateYeolaLocation: jest.fn(async () => ({ valid: true, villageId })),
    };

    reportsService = new ReportsService(
      prismaMock as never,
      notificationsMock as never,
      auditMock as never,
    );
    adminService = new AdminService(
      prismaMock as never,
      auditMock as never,
      serviceAreaMock as never,
      otpProvider,
    );
    usersService = new UsersService(prismaMock as never, auditMock as never);
    businessesService = new BusinessesService(
      prismaMock as never,
      serviceAreaMock as never,
      auditMock as never,
      new MockStorageProvider(),
    );
  });

  it('creates report with SLA, resolves it, and notifies reporter without exposing private moderation notes', async () => {
    const rep = await reportsService.createReport(worker, {
      targetType: ReportTargetType.BUSINESS,
      targetId: '33333333-3333-4333-8333-333333333333',
      category: 'FAKE_JOB',
      severity: 'HIGH',
      description: 'Misleading wage details on the job post.',
      evidenceKeys: [],
    });

    expect(rep.status).toBe(ReportStatus.OPEN);
    expect(rep.slaDueAt).toBeInstanceOf(Date);

    await reportsService.updateReportAdmin(admin, rep.id as string, {
      status: ReportStatus.RESOLVED,
      resolutionNote: 'Internal confidential investigation details',
    });

    // Notification omits confidential internal resolutionNote
    expect(notifications).toHaveLength(1);
    const notifPayload = notifications[0].payload as Record<string, unknown>;
    expect(notifPayload.resolutionNote).toBeUndefined();
    expect(notifPayload.status).toBe(ReportStatus.RESOLVED);
  });

  it('supports assisted worker registration without exposing OTP code to admin', async () => {
    const res = await adminService.assistedWorkerRegistration(admin, {
      mobile: '+919876599999',
      displayName: 'सीता जाधव',
      villageId,
      skillCategoryIds: [],
      preferredLanguage: 'mr',
    });

    expect(res.confirmationDispatched).toBe(true);
    expect((res as Record<string, unknown>).otp).toBeUndefined();
    expect(otpProvider.sentHistory).toHaveLength(1);
    expect(audits.some((a) => a.action === 'ASSISTED_WORKER_REGISTRATION')).toBe(true);
  });

  it('revokes sessions and audits on user account deletion request', async () => {
    const res = await usersService.requestAccountDeletion(worker, 'No longer looking for work');
    expect(res.status).toBe(UserStatus.DELETION_REQUESTED);
    expect(users[0].status).toBe(UserStatus.DELETION_REQUESTED);
    expect(sessions[0].revokedAt).toBeInstanceOf(Date);
    expect(audits.some((a) => a.action === 'USER_DELETION_REQUESTED')).toBe(true);
  });

  it('allows rejected/suspended businesses to file audited verification appeals', async () => {
    const appeal = await businessesService.submitAppeal(
      owner,
      bizId,
      'Our shop documents and Yeola address are genuine; please review again.',
    );
    expect(appeal.status).toBe(ReportStatus.OPEN);
    expect(audits.some((a) => a.action === 'BUSINESS_APPEAL_SUBMITTED')).toBe(true);

    // Verified business cannot appeal
    businesses[0].verificationStatus = BusinessVerificationStatus.VERIFIED;
    await expect(
      businessesService.submitAppeal(owner, bizId, 'Already verified test'),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });
});
