import { ErrorCode, upsertWorkerProfileSchema } from '@kaamsetu/shared';
import { MockStorageProvider } from '../providers/mock-providers';
import { WorkersService } from '../workers/workers.module';

describe('WorkersService (minimal profile, Yeola village, active skills, privacy)', () => {
  let profiles: Array<Record<string, unknown>>;
  let skills: Array<Record<string, unknown>>;
  let service: WorkersService;

  const yeolaVillageId = '11111111-1111-4111-8111-111111111111';
  const activeCatId = '22222222-2222-4222-8222-222222222222';
  const retiredCatId = '33333333-3333-4333-8333-333333333333';

  beforeEach(() => {
    profiles = [];
    skills = [];

    const prismaMock: Record<string, unknown> = {
      category: {
        findMany: jest.fn(async ({ where }) => {
          const ids = where.id.in as string[];
          return ids.filter((id) => id === activeCatId).map((id) => ({ id }));
        }),
      },
      workerProfile: {
        findUnique: jest.fn(async ({ where }) => {
          const p = profiles.find((x) => x.userId === where.userId);
          if (!p) return null;
          return {
            ...p,
            village: {
              id: yeolaVillageId,
              canonicalName: 'PLACEHOLDER_LOCALITY_01',
              marathiName: 'नमुना ठिकाण ०१',
              hindiName: null,
              isPlaceholder: true,
            },
            skills: skills
              .filter((s) => s.workerId === p.id)
              .map((s) => ({
                categoryId: s.categoryId,
                category: {
                  id: s.categoryId,
                  slug: 'saree-packing',
                  iconKey: 'package',
                  isActive: true,
                },
              })),
          };
        }),
        upsert: jest.fn(async ({ where, create, update }) => {
          const existing = profiles.find((x) => x.userId === where.userId);
          if (!existing) {
            const created = { id: `wp-${profiles.length + 1}`, ...create };
            profiles.push(created);
            return created;
          }
          Object.assign(existing, update);
          return existing;
        }),
      },
      workerSkill: {
        deleteMany: jest.fn(async ({ where }) => {
          skills = skills.filter((s) => s.workerId !== where.workerId);
        }),
        createMany: jest.fn(async ({ data }) => {
          skills.push(...(data as Array<Record<string, unknown>>));
        }),
      },
      job: {
        findUnique: jest.fn(async ({ where }) =>
          where.id === activeCatId ? { id: activeCatId } : null,
        ),
      },
      savedJob: {
        upsert: jest.fn(async ({ create }) => create),
        deleteMany: jest.fn(async () => ({ count: 1 })),
        findMany: jest.fn(async () => []),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(prismaMock),
      ),
    };

    const serviceAreaMock = {
      validateYeolaLocation: jest.fn(async ({ villageId }: { villageId: string }) => {
        if (villageId !== yeolaVillageId) {
          throw { code: ErrorCode.OUT_OF_SERVICE_AREA };
        }
        return { valid: true, villageId };
      }),
    };

    service = new WorkersService(
      prismaMock as never,
      serviceAreaMock as never,
      new MockStorageProvider(),
    );
  });

  it('requires worker age 18+ confirmation and saves profile without email/resume', async () => {
    const underage = upsertWorkerProfileSchema.safeParse({
      displayName: 'राजेश पाटील',
      villageId: yeolaVillageId,
      skillCategoryIds: [activeCatId],
      experienceLevel: 'FRESHER',
      availabilityStatus: 'AVAILABLE',
      isAdultConfirmed: false,
      sharePhoneConsent: false,
      shareWhatsappConsent: false,
    });
    expect(underage.success).toBe(false);

    const saved = await service.upsertMyProfile('worker-user-1', {
      displayName: 'राजेश पाटील',
      villageId: yeolaVillageId,
      skillCategoryIds: [activeCatId],
      experienceLevel: 'FRESHER',
      availabilityStatus: 'AVAILABLE',
      isAdultConfirmed: true,
      sharePhoneConsent: false,
      shareWhatsappConsent: false,
    });

    expect(saved).not.toBeNull();
    expect(saved!.displayName).toBe('राजेश पाटील');
    expect(saved!.isAdultConfirmed).toBe(true);
    expect(saved!.skillCategoryIds).toEqual([activeCatId]);
    expect((saved as Record<string, unknown>).mobile).toBeUndefined();
  });

  it('rejects inactive/retired skill categories and out-of-area villages', async () => {
    await expect(
      service.upsertMyProfile('worker-user-1', {
        displayName: 'Worker',
        villageId: yeolaVillageId,
        skillCategoryIds: [retiredCatId],
        experienceLevel: 'FRESHER',
        availabilityStatus: 'AVAILABLE',
        isAdultConfirmed: true,
        sharePhoneConsent: false,
        shareWhatsappConsent: false,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });

    await expect(
      service.upsertMyProfile('worker-user-1', {
        displayName: 'Worker',
        villageId: '99999999-9999-4999-8999-999999999999',
        skillCategoryIds: [],
        experienceLevel: 'FRESHER',
        availabilityStatus: 'AVAILABLE',
        isAdultConfirmed: true,
        sharePhoneConsent: false,
        shareWhatsappConsent: false,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.OUT_OF_SERVICE_AREA });
  });

  it('saves, lists, and unsaves jobs scoped to the current worker', async () => {
    const saved = await service.saveJob('worker-user-1', activeCatId);
    expect(saved).toEqual({ saved: true, jobId: activeCatId });

    const list = await service.listSavedJobs('worker-user-1', 'mr');
    expect(list).toEqual([]);

    const unsaved = await service.unsaveJob('worker-user-1', activeCatId);
    expect(unsaved).toEqual({ saved: false, jobId: activeCatId });
  });
});
