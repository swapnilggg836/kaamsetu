import {
  ApplicationStatus,
  BusinessVerificationStatus,
  ErrorCode,
  JobStatus,
  UserRole,
} from '@kaamsetu/shared';
import { Prisma } from '@prisma/client';
import { ApplicationsService } from '../applications/applications.service';

describe('ApplicationsService (duplicate prevention, concurrent capacity lock, contact reveal)', () => {
  let jobs: Array<Record<string, unknown>>;
  let workers: Array<Record<string, unknown>>;
  let applications: Array<Record<string, unknown>>;
  let userBlocks: Array<Record<string, unknown>>;
  let audits: Array<Record<string, unknown>>;
  let notifications: Array<Record<string, unknown>>;
  let service: ApplicationsService;

  // Simulated PostgreSQL FOR UPDATE row lock mutex per jobId
  let jobLockQueue: Promise<void>;

  const owner = {
    userId: 'owner-user-1',
    sessionId: 'sess-owner',
    role: UserRole.BUSINESS_OWNER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const worker1 = {
    userId: 'worker-user-1',
    sessionId: 'sess-w1',
    role: UserRole.WORKER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const worker2 = {
    userId: 'worker-user-2',
    sessionId: 'sess-w2',
    role: UserRole.WORKER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const stranger = {
    userId: 'worker-user-3',
    sessionId: 'sess-w3',
    role: UserRole.WORKER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const admin = {
    userId: 'admin-user-1',
    sessionId: 'sess-admin',
    role: UserRole.ADMIN,
    mfaVerified: true,
    preferredLanguage: 'mr',
  };

  const jobId = '11111111-1111-4111-8111-111111111111';
  const bizId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    jobLockQueue = Promise.resolve();
    jobs = [
      {
        id: jobId,
        businessId: bizId,
        title: 'Saree Packing',
        workerCount: 1,
        acceptedCount: 0,
        status: JobStatus.ACTIVE,
        version: 1,
        deadlineAt: new Date(Date.now() + 86_400_000),
        contactModes: ['PHONE', 'WHATSAPP'],
        business: {
          id: bizId,
          ownerUserId: owner.userId,
          name: 'Patil Vastralaya',
          verificationStatus: BusinessVerificationStatus.VERIFIED,
          contactPhone: '+919876500001',
          contactWhatsapp: '+919876500001',
          owner: { id: owner.userId, mobile: '+919876500001' },
        },
      },
    ];

    workers = [
      {
        id: 'wp-1',
        userId: worker1.userId,
        displayName: 'Worker One',
        sharePhoneConsent: true,
        shareWhatsappConsent: true,
        village: { canonicalName: 'PLACEHOLDER_LOCALITY_01', marathiName: 'नमुना ०१' },
        user: { id: worker1.userId, mobile: '+919876500011' },
      },
      {
        id: 'wp-2',
        userId: worker2.userId,
        displayName: 'Worker Two',
        sharePhoneConsent: true,
        shareWhatsappConsent: true,
        village: { canonicalName: 'PLACEHOLDER_LOCALITY_01', marathiName: 'नमुना ०१' },
        user: { id: worker2.userId, mobile: '+919876500012' },
      },
    ];

    applications = [];
    userBlocks = [];
    audits = [];
    notifications = [];

    const prismaMock: Record<string, unknown> = {
      workerProfile: {
        findUnique: jest.fn(
          async ({ where }) => workers.find((w) => w.userId === where.userId) ?? null,
        ),
      },
      job: {
        findUnique: jest.fn(async ({ where }) => jobs.find((j) => j.id === where.id) ?? null),
        update: jest.fn(async ({ where, data }) => {
          const j = jobs.find((x) => x.id === where.id)!;
          Object.assign(j, data);
          return j;
        }),
      },
      application: {
        findUnique: jest.fn(async ({ where }) => {
          let app: Record<string, unknown> | undefined;
          if (where.jobId_workerId) {
            app = applications.find(
              (a) =>
                a.jobId === where.jobId_workerId.jobId &&
                a.workerId === where.jobId_workerId.workerId,
            );
          } else if (where.id) {
            app = applications.find((a) => a.id === where.id);
          }
          if (!app) return null;
          const job = jobs.find((j) => j.id === app!.jobId);
          const worker = workers.find((w) => w.id === app!.workerId);
          return { ...app, job, worker };
        }),
        findUniqueOrThrow: jest.fn(async ({ where }) => {
          const app = where.id
            ? applications.find((a) => a.id === where.id)!
            : applications.find(
                (a) =>
                  a.jobId === where.jobId_workerId.jobId &&
                  a.workerId === where.jobId_workerId.workerId,
              )!;
          return app;
        }),
        create: jest.fn(async ({ data }) => {
          const dup = applications.find(
            (a) => a.jobId === data.jobId && a.workerId === data.workerId,
          );
          if (dup) {
            throw new Prisma.PrismaClientKnownRequestError('Unique violation', {
              code: 'P2002',
              clientVersion: '6.0.0',
            });
          }
          const rec = {
            id: `app-${applications.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            decisionReasonCode: null,
            decisionNotePublic: null,
            decidedBy: null,
            decidedAt: null,
            withdrawnAt: null,
            ...data,
          };
          applications.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const app = applications.find((a) => a.id === where.id)!;
          Object.assign(app, data, { updatedAt: new Date() });
          return app;
        }),
      },
      userBlock: {
        findFirst: jest.fn(async ({ where }) => {
          return (
            userBlocks.find((b) =>
              (where.OR as Array<Record<string, string>>).some(
                (cond) =>
                  cond.blockerUserId === b.blockerUserId && cond.blockedUserId === b.blockedUserId,
              ),
            ) ?? null
          );
        }),
        upsert: jest.fn(async ({ create }) => {
          userBlocks.push(create);
          return create;
        }),
      },
      $queryRaw: jest.fn(async () => {
        // Yield briefly to expose race conditions if lock were absent
        await new Promise((r) => setTimeout(r, 15));
        const j = jobs[0];
        return [
          {
            id: j.id,
            workerCount: j.workerCount,
            acceptedCount: j.acceptedCount,
            status: j.status,
          },
        ];
      }),
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> => {
        // Serialize transactions on the locked job row just like PostgreSQL SELECT ... FOR UPDATE
        const prev = jobLockQueue;
        let release!: () => void;
        jobLockQueue = new Promise<void>((res) => {
          release = res;
        });
        await prev;
        try {
          return await fn(prismaMock);
        } finally {
          release();
        }
      }),
    };

    const businessesMock = {
      assertBusinessAccess: jest.fn(async (_bizId: string, actor: { userId: string }) => {
        if (actor.userId !== owner.userId) {
          throw { code: ErrorCode.FORBIDDEN };
        }
        return jobs[0].business;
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

    service = new ApplicationsService(
      prismaMock as never,
      businessesMock as never,
      notificationsMock as never,
      auditMock as never,
    );
  });

  it('prevents duplicate applications per worker per job and returns existing state', async () => {
    const first = await service.applyToJob(worker1, jobId, { workerContactConsent: true });
    expect(first.alreadyApplied).toBe(false);
    expect(applications).toHaveLength(1);
    expect(notifications).toHaveLength(1);

    const second = await service.applyToJob(worker1, jobId, { workerContactConsent: true });
    expect(second.alreadyApplied).toBe(true);
    expect(second.application.id).toBe(first.application.id);
    expect(applications).toHaveLength(1);
  });

  it('blocks applying to closed, paused, or expired jobs', async () => {
    jobs[0].status = JobStatus.CLOSED;
    await expect(
      service.applyToJob(worker1, jobId, { workerContactConsent: true }),
    ).rejects.toMatchObject({ code: ErrorCode.JOB_NOT_ACCEPTING_APPLICATIONS });

    jobs[0].status = JobStatus.ACTIVE;
    jobs[0].deadlineAt = new Date(Date.now() - 1000);
    await expect(
      service.applyToJob(worker1, jobId, { workerContactConsent: true }),
    ).rejects.toMatchObject({ code: ErrorCode.JOB_NOT_ACCEPTING_APPLICATIONS });
  });

  it('never exceeds job capacity under concurrent acceptance (workerCount=1)', async () => {
    const a1 = await service.applyToJob(worker1, jobId, { workerContactConsent: true });
    const a2 = await service.applyToJob(worker2, jobId, { workerContactConsent: true });

    const results = await Promise.allSettled([
      service.decideApplication(owner, a1.application.id as string, {
        decision: 'ACCEPT',
        ownerContactConsent: true,
      }),
      service.decideApplication(owner, a2.application.id as string, {
        decision: 'ACCEPT',
        ownerContactConsent: true,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({ code: ErrorCode.CAPACITY_EXCEEDED });
    expect(jobs[0].acceptedCount).toBe(1);
  });

  it('restores capacity on withdraw/cancel-acceptance and gates contact reveal on acceptance + consent + block', async () => {
    const a1 = await service.applyToJob(worker1, jobId, { workerContactConsent: false });

    // Contact blocked before acceptance
    await expect(
      service.getApprovedContact(worker1, a1.application.id as string),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    // Accept with ownerContactConsent=true
    await service.decideApplication(owner, a1.application.id as string, {
      decision: 'ACCEPT',
      ownerContactConsent: true,
    });
    expect(jobs[0].acceptedCount).toBe(1);

    // Worker can see business contact
    const bizContact = await service.getApprovedContact(worker1, a1.application.id as string);
    expect(bizContact.phone).toBe('+919876500001');
    expect(bizContact.whatsappUri).toContain('wa.me/');

    // Stranger cannot access contact
    await expect(
      service.getApprovedContact(stranger, a1.application.id as string),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    // Blocking hides contact immediately
    await service.blockUser(worker1, owner.userId, 'Unwanted calls');
    await expect(
      service.getApprovedContact(worker1, a1.application.id as string),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    // Worker withdraws -> acceptedCount restored to 0
    const withdrawn = await service.withdrawApplication(worker1, a1.application.id as string);
    expect(withdrawn.status).toBe(ApplicationStatus.WITHDRAWN);
    expect(jobs[0].acceptedCount).toBe(0);
  });

  it('allows audited admin correction of accidental rejection respecting capacity', async () => {
    const a1 = await service.applyToJob(worker1, jobId, { workerContactConsent: true });
    await service.decideApplication(owner, a1.application.id as string, {
      decision: 'REJECT',
      ownerContactConsent: false,
    });

    const restored = await service.adminCorrectApplication(admin, a1.application.id as string, {
      targetStatus: 'ACCEPTED',
      reason: 'Owner accidentally clicked reject',
    });
    expect(restored.status).toBe(ApplicationStatus.ACCEPTED);
    expect(jobs[0].acceptedCount).toBe(1);
    expect(audits.some((a) => a.action === 'ADMIN_APPLICATION_CORRECTION')).toBe(true);
  });
});
