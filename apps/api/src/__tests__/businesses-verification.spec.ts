import {
  BusinessVerificationStatus,
  ErrorCode,
  PaymentType,
  UserRole,
  WorkMode,
} from '@kaamsetu/shared';
import { BusinessesService } from '../businesses/businesses.service';
import { AppException } from '../common/errors/app.exception';
import { JobsService } from '../jobs/jobs.service';
import { MockStorageProvider } from '../providers/mock-providers';

describe('BusinessesService & verification gate (IDOR, Yeola restriction, relocation, publishing gate)', () => {
  let businesses: Array<Record<string, unknown>>;
  let locations: Array<Record<string, unknown>>;
  let audits: Array<Record<string, unknown>>;
  let businessesService: BusinessesService;
  let jobsService: JobsService;

  const ownerA = {
    userId: 'owner-a',
    sessionId: 'sess-a',
    role: UserRole.BUSINESS_OWNER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const ownerB = {
    userId: 'owner-b',
    sessionId: 'sess-b',
    role: UserRole.BUSINESS_OWNER,
    mfaVerified: false,
    preferredLanguage: 'mr',
  };

  const admin = {
    userId: 'admin-1',
    sessionId: 'sess-admin',
    role: UserRole.ADMIN,
    mfaVerified: true,
    preferredLanguage: 'mr',
  };

  const catId = '11111111-1111-4111-8111-111111111111';
  const yeolaVillage1 = '22222222-2222-4222-8222-222222222222';
  const yeolaVillage2 = '33333333-3333-4333-8333-333333333333';
  const outsideVillage = '44444444-4444-4444-8444-444444444444';

  beforeEach(() => {
    businesses = [];
    locations = [];
    audits = [];

    const prismaMock: Record<string, unknown> = {
      category: {
        findFirst: jest.fn(async ({ where }) =>
          where.id === catId ? { id: catId, isActive: true } : null,
        ),
      },
      business: {
        findFirst: jest.fn(async ({ where }) => {
          if (where.OR) {
            return (
              businesses.find(
                (b) =>
                  (b.name as string).toLowerCase() ===
                  ((where.OR[0]?.name?.equals as string) ?? '').toLowerCase(),
              ) ?? null
            );
          }
          return null;
        }),
        findUnique: jest.fn(async ({ where }) => {
          const b = businesses.find((x) => x.id === where.id);
          if (!b) return null;
          return {
            ...b,
            members: [],
            locations: locations.filter((l) => l.businessId === b.id),
          };
        }),
        create: jest.fn(async ({ data }) => {
          const id = `biz-${businesses.length + 1}`;
          const biz = {
            id,
            ownerUserId: data.ownerUserId,
            name: data.name,
            businessType: data.businessType,
            primaryCategoryId: data.primaryCategoryId,
            verificationStatus: data.verificationStatus,
            riskFlags: data.riskFlags,
            duplicateOfId: data.duplicateOfId,
            verifiedAt: null,
            createdAt: new Date(),
          };
          businesses.push(biz);
          const loc = {
            id: `loc-${locations.length + 1}`,
            businessId: id,
            ...data.locations.create,
          };
          locations.push(loc);
          return { ...biz, locations: [loc] };
        }),
        update: jest.fn(async ({ where, data }) => {
          const b = businesses.find((x) => x.id === where.id)!;
          Object.assign(b, data);
          return b;
        }),
      },
      businessLocation: {
        findFirst: jest.fn(async ({ where }) => {
          return (
            locations.find((l) => l.id === where.id && l.businessId === where.businessId) ?? null
          );
        }),
        update: jest.fn(async ({ where, data }) => {
          const loc = locations.find((l) => l.id === where.id)!;
          Object.assign(loc, data);
          return loc;
        }),
        updateMany: jest.fn(async ({ where, data }) => {
          locations
            .filter(
              (l) =>
                l.businessId === where.businessId &&
                l.verificationStatus === where.verificationStatus,
            )
            .forEach((l) => Object.assign(l, data));
          return { count: 1 };
        }),
      },
      job: {
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }) => ({ id: 'job-1', acceptedCount: 0, ...data })),
      },
      jobRevision: {
        create: jest.fn(async () => ({ id: 'rev-1' })),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(prismaMock),
      ),
    };

    const serviceAreaMock = {
      validateYeolaLocation: jest.fn(async ({ villageId }: { villageId: string }) => {
        if (villageId !== yeolaVillage1 && villageId !== yeolaVillage2) {
          throw new AppException(ErrorCode.OUT_OF_SERVICE_AREA, 400, 'Out of Yeola Taluka');
        }
        return { valid: true, villageId };
      }),
    };

    const auditMock = {
      record: jest.fn(async (entry) => {
        audits.push(entry);
      }),
    };

    businessesService = new BusinessesService(
      prismaMock as never,
      serviceAreaMock as never,
      auditMock as never,
      new MockStorageProvider(),
    );
    jobsService = new JobsService(
      prismaMock as never,
      businessesService,
      serviceAreaMock as never,
      auditMock as never,
    );
  });

  it('blocks unverified businesses from publishing jobs and allows verified businesses', async () => {
    const biz = await businessesService.createBusiness(ownerA, {
      name: 'Patil Vastralaya',
      businessType: 'Textile Shop',
      primaryCategoryId: catId,
      primaryLocation: {
        branchName: 'Main',
        villageId: yeolaVillage1,
        addressLine: 'Station Road, Yeola',
        visibilityMode: 'LOCALITY_ONLY',
      },
    });

    const locId = (biz.locations as Array<{ id: string }>)[0].id;

    // Pending business cannot publish active job
    await expect(
      jobsService.createJob(ownerA, biz.id, {
        businessLocationId: locId,
        categoryId: catId,
        title: 'Saree Packing Work',
        description: 'Fold and pack Paithani sarees carefully.',
        workerCount: 2,
        paymentType: PaymentType.PER_PIECE,
        rateAmount: 150,
        paymentUnit: 'per 100 sarees',
        workMode: WorkMode.ONSITE,
        contactModes: ['PHONE', 'WHATSAPP'],
        publishNow: true,
        confirmDuplicate: false,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.BUSINESS_NOT_VERIFIED });

    // Admin verifies business
    const verified = await businessesService.decideVerification(admin, biz.id, {
      action: 'VERIFY',
      reason: 'Shop details checked',
    });
    expect(verified.verificationStatus).toBe(BusinessVerificationStatus.VERIFIED);

    // Verified business can now publish active job
    const job = await jobsService.createJob(ownerA, biz.id, {
      businessLocationId: locId,
      categoryId: catId,
      title: 'Saree Packing Work',
      description: 'Fold and pack Paithani sarees carefully.',
      workerCount: 2,
      paymentType: PaymentType.PER_PIECE,
      rateAmount: 150,
      paymentUnit: 'per 100 sarees',
      workMode: WorkMode.ONSITE,
      contactModes: ['PHONE', 'WHATSAPP'],
      publishNow: true,
      confirmDuplicate: false,
    });
    expect(job.status).toBe('ACTIVE');
    expect(audits.some((a) => a.action === 'BUSINESS_ADMIN_VERIFY')).toBe(true);
  });

  it('prevents IDOR across owners and resets verification when relocating branch', async () => {
    const biz = await businessesService.createBusiness(ownerA, {
      name: 'Yeola Looms',
      businessType: 'Weaving',
      primaryCategoryId: catId,
      primaryLocation: {
        branchName: 'Main',
        villageId: yeolaVillage1,
        addressLine: 'Main Bazaar',
        visibilityMode: 'LOCALITY_ONLY',
      },
    });
    const locId = (biz.locations as Array<{ id: string }>)[0].id;

    // Owner B cannot mutate Owner A's business
    await expect(
      businessesService.updateBusiness(ownerB, biz.id, { name: 'Hijacked Name' }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    // Out-of-area business rejected
    await expect(
      businessesService.createBusiness(ownerB, {
        name: 'Pune Shop',
        businessType: 'Shop',
        primaryCategoryId: catId,
        primaryLocation: {
          branchName: 'Main',
          villageId: outsideVillage,
          addressLine: 'Outside Yeola',
          visibilityMode: 'LOCALITY_ONLY',
        },
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });

    // Admin verifies, then Owner A relocates branch -> branch resets to PENDING
    await businessesService.decideVerification(admin, biz.id, {
      action: 'VERIFY',
      reason: 'Verified',
    });
    const relocated = await businessesService.updateLocation(ownerA, biz.id, locId, {
      villageId: yeolaVillage2,
      addressLine: 'New Address',
    });
    expect(relocated.verificationStatus).toBe(BusinessVerificationStatus.PENDING);
  });

  it('flags duplicate business registrations for admin review', async () => {
    await businessesService.createBusiness(ownerA, {
      name: 'Shree Saree Center',
      businessType: 'Shop',
      primaryCategoryId: catId,
      primaryLocation: {
        branchName: 'Main',
        villageId: yeolaVillage1,
        addressLine: 'Market Lane',
        visibilityMode: 'LOCALITY_ONLY',
      },
    });

    const dup = await businessesService.createBusiness(ownerB, {
      name: 'shree saree center',
      businessType: 'Shop',
      primaryCategoryId: catId,
      primaryLocation: {
        branchName: 'Main',
        villageId: yeolaVillage1,
        addressLine: 'Market Lane 2',
        visibilityMode: 'LOCALITY_ONLY',
      },
    });

    expect(dup.riskFlags).toContain('POSSIBLE_DUPLICATE');
  });
});
