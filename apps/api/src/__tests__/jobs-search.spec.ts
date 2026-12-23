import {
  BusinessVerificationStatus,
  JobStatus,
  PaymentType,
  UserRole,
  WorkMode,
} from '@kaamsetu/shared';
import { JobsService } from '../jobs/jobs.service';

describe('JobsService (revisions, risk flags, expiry, and Yeola-restricted search)', () => {
  let jobs: Array<Record<string, unknown>>;
  let revisions: Array<Record<string, unknown>>;
  let audits: Array<Record<string, unknown>>;
  let rawQueries: Array<{ sqlText: string; values: unknown[] }>;
  let jobsService: JobsService;

  const owner = {
    userId: 'owner-1',
    sessionId: 'sess-1',
    role: UserRole.BUSINESS_OWNER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const bizId = '11111111-1111-4111-8111-111111111111';
  const locId = '22222222-2222-4222-8222-222222222222';
  const catId = '33333333-3333-4333-8333-333333333333';
  const villageId = '44444444-4444-4444-8444-444444444444';

  beforeEach(() => {
    jobs = [];
    revisions = [];
    audits = [];
    rawQueries = [];

    const prismaMock: Record<string, unknown> = {
      category: {
        findFirst: jest.fn(async ({ where }) =>
          where.id === catId ? { id: catId, isActive: true } : null,
        ),
      },
      searchSynonym: {
        findMany: jest.fn(async ({ where }) => {
          if (where.OR) {
            return [{ canonicalGroup: 'packing' }];
          }
          if (where.canonicalGroup) {
            return [
              { term: 'packing', canonicalGroup: 'packing' },
              { term: 'पॅकिंग', canonicalGroup: 'packing' },
            ];
          }
          return [];
        }),
      },
      job: {
        findFirst: jest.fn(async ({ where }) => {
          return (
            jobs.find(
              (j) =>
                j.businessId === where.businessId &&
                j.status === where.status &&
                (j.title as string).toLowerCase() === (where.title?.equals as string).toLowerCase(),
            ) ?? null
          );
        }),
        findUnique: jest.fn(async ({ where }) => jobs.find((j) => j.id === where.id) ?? null),
        findMany: jest.fn(async ({ where }) => {
          if (where.deadlineAt?.lte) {
            return jobs
              .filter(
                (j) =>
                  j.status === JobStatus.ACTIVE &&
                  j.deadlineAt &&
                  (j.deadlineAt as Date) <= where.deadlineAt.lte,
              )
              .map((j) => ({ id: j.id }));
          }
          return jobs;
        }),
        create: jest.fn(async ({ data }) => {
          const rec = { id: `job-${jobs.length + 1}`, acceptedCount: 0, ...data };
          jobs.push(rec);
          return rec;
        }),
        update: jest.fn(async ({ where, data }) => {
          const rec = jobs.find((j) => j.id === where.id)!;
          Object.assign(rec, data);
          return rec;
        }),
        updateMany: jest.fn(async ({ where, data }) => {
          let count = 0;
          jobs
            .filter((j) => (where.id.in as string[]).includes(j.id as string))
            .forEach((j) => {
              Object.assign(j, data);
              count++;
            });
          return { count };
        }),
      },
      jobRevision: {
        create: jest.fn(async ({ data }) => {
          const rec = { id: `rev-${revisions.length + 1}`, ...data };
          revisions.push(rec);
          return rec;
        }),
      },
      $queryRaw: jest.fn(async (sqlObj: { strings?: string[]; values?: unknown[] }) => {
        const sqlText = Array.isArray(sqlObj.strings) ? sqlObj.strings.join(' ? ') : String(sqlObj);
        rawQueries.push({ sqlText, values: sqlObj.values ?? [] });
        return [];
      }),
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(prismaMock),
      ),
    };

    const businessesMock = {
      assertBusinessAccess: jest.fn(async () => ({
        id: bizId,
        ownerUserId: owner.userId,
        verificationStatus: BusinessVerificationStatus.VERIFIED,
        locations: [
          { id: locId, villageId, verificationStatus: BusinessVerificationStatus.VERIFIED },
        ],
      })),
    };

    const serviceAreaMock = {
      validateYeolaLocation: jest.fn(async () => ({ valid: true, villageId })),
    };

    const auditMock = {
      record: jest.fn(async (entry) => {
        audits.push(entry);
      }),
    };

    jobsService = new JobsService(
      prismaMock as never,
      businessesMock as never,
      serviceAreaMock as never,
      auditMock as never,
    );
  });

  it('creates job revision on material edit and preserves owner rate with risk flag', async () => {
    const created = await jobsService.createJob(owner, bizId, {
      businessLocationId: locId,
      categoryId: catId,
      title: 'Shop Helper',
      description: 'Assist customers and arrange stock in shop.',
      workerCount: 2,
      paymentType: PaymentType.DAILY,
      rateAmount: 50, // suspiciously low daily rate triggers flag without silent mutation
      paymentUnit: 'per day',
      workMode: WorkMode.ONSITE,
      contactModes: ['PHONE'],
      publishNow: true,
      confirmDuplicate: false,
    });

    expect(Number(created.rateAmount)).toBe(50);
    expect(created.riskFlags).toContain('SUSPICIOUS_RATE');
    expect(revisions).toHaveLength(1);

    // Duplicate active title blocked unless confirmDuplicate=true
    await expect(
      jobsService.createJob(owner, bizId, {
        businessLocationId: locId,
        categoryId: catId,
        title: 'Shop Helper',
        description: 'Duplicate active job description test.',
        workerCount: 1,
        paymentType: PaymentType.DAILY,
        rateAmount: 300,
        paymentUnit: 'per day',
        workMode: WorkMode.ONSITE,
        contactModes: ['PHONE'],
        publishNow: true,
        confirmDuplicate: false,
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Material edit increments version and records JobRevision
    const updated = await jobsService.updateJob(owner, created.id as string, {
      rateAmount: 350,
    });
    expect(updated.version).toBe(2);
    expect(revisions).toHaveLength(2);
    expect(revisions[1].changedFields).toContain('rateAmount');
  });

  it('pauses, closes, and expires overdue jobs on server', async () => {
    const created = await jobsService.createJob(owner, bizId, {
      businessLocationId: locId,
      categoryId: catId,
      title: 'Packing Job',
      description: 'Pack sarees and prepare boxes for dispatch.',
      workerCount: 3,
      paymentType: PaymentType.PER_PIECE,
      rateAmount: 150,
      paymentUnit: 'per 100 pieces',
      workMode: WorkMode.ONSITE,
      deadlineAt: new Date(Date.now() - 10_000).toISOString(),
      contactModes: ['WHATSAPP'],
      publishNow: true,
      confirmDuplicate: false,
    });

    const paused = await jobsService.changeStatus(owner, created.id as string, JobStatus.PAUSED);
    expect(paused.status).toBe(JobStatus.PAUSED);

    const resumed = await jobsService.changeStatus(owner, created.id as string, JobStatus.ACTIVE);
    expect(resumed.status).toBe(JobStatus.ACTIVE);

    const expiredCount = await jobsService.expireOverdueJobs(new Date());
    expect(expiredCount).toBe(1);
    expect(jobs[0].status).toBe(JobStatus.EXPIRED);
    expect(audits.some((a) => a.action === 'JOB_AUTO_EXPIRED')).toBe(true);
  });

  it('enforces active, unexpired, verified business, and YEOLA_TALUKA in search SQL and expands synonyms', async () => {
    const res = await jobsService.searchJobs({
      q: 'packing',
      villageId,
      locale: 'mr',
      page: 1,
      limit: 20,
    });

    // Triggered primary search + nearbySuggestions fallback when villageId returned 0
    expect(rawQueries.length).toBe(2);
    const primarySql = rawQueries[0].sqlText;
    expect(primarySql).toContain("j.status = 'ACTIVE'");
    expect(primarySql).toContain('j.deadline_at IS NULL OR j.deadline_at > NOW()');
    expect(primarySql).toContain("b.verification_status = 'VERIFIED'");
    expect(primarySql).toContain("sa.code = 'YEOLA_TALUKA'");
    // Expanded synonym from Marathi/English dictionary
    expect(rawQueries[0].values).toContain('पॅकिंग');
    expect(res.nearbySuggestions).toEqual([]);

    // Regression: empty search query must not emit non-integer constant ORDER BY 1.0
    rawQueries = [];
    await jobsService.searchJobs({ locale: 'mr', page: 1, limit: 20 });
    expect(rawQueries[0].sqlText).not.toContain('1.0');
    expect(rawQueries[0].sqlText).toContain('ORDER BY j.published_at DESC NULLS LAST');
  });
});
