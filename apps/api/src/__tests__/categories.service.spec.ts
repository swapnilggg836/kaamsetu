import { ErrorCode, UserRole } from '@kaamsetu/shared';
import { CategoriesService } from '../categories/categories.service';

describe('CategoriesService (dynamic taxonomy, duplicate prevention, soft-retire)', () => {
  let categories: Array<Record<string, unknown>>;
  let translations: Array<Record<string, unknown>>;
  let service: CategoriesService;

  const superAdmin = {
    userId: 'admin-1',
    sessionId: 'sess-1',
    role: UserRole.ADMIN,
    mfaVerified: true,
    preferredLanguage: 'mr',
  };

  beforeEach(() => {
    categories = [];
    translations = [];

    const prismaMock: Record<string, unknown> = {
      category: {
        findMany: jest.fn(async ({ where }) => {
          return categories
            .filter(
              (c) =>
                c.parentId === null &&
                (where.isActive === undefined || c.isActive === where.isActive),
            )
            .map((c) => ({
              ...c,
              translations: translations.filter((t) => t.categoryId === c.id),
              children: [],
            }));
        }),
        findUnique: jest.fn(async ({ where }) => {
          const found = categories.find((c) =>
            where.id ? c.id === where.id : c.slug === where.slug,
          );
          if (!found) return null;
          return { ...found, translations: translations.filter((t) => t.categoryId === found.id) };
        }),
        findUniqueOrThrow: jest.fn(async ({ where }) => {
          const found = categories.find((c) => c.id === where.id)!;
          return { ...found, translations: translations.filter((t) => t.categoryId === found.id) };
        }),
        findFirst: jest.fn(async ({ where }) => {
          return (
            categories.find(
              (c) =>
                c.parentId === (where.parentId ?? null) &&
                c.normalizedName === where.normalizedName,
            ) ?? null
          );
        }),
        create: jest.fn(async ({ data }) => {
          const cat = {
            id: `cat-${categories.length + 1}`,
            parentId: data.parentId ?? null,
            slug: data.slug,
            normalizedName: data.normalizedName,
            iconKey: data.iconKey,
            sortOrder: data.sortOrder,
            isActive: true,
            retiredAt: null,
          };
          categories.push(cat);
          const createdTrs = (data.translations.create as Array<Record<string, unknown>>).map(
            (tr) => {
              const rec = { id: `tr-${translations.length + 1}`, categoryId: cat.id, ...tr };
              translations.push(rec);
              return rec;
            },
          );
          return { ...cat, translations: createdTrs };
        }),
        update: jest.fn(async ({ where, data }) => {
          const cat = categories.find((c) => c.id === where.id)!;
          Object.assign(cat, data);
          return cat;
        }),
      },
      categoryTranslation: {
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        fn(prismaMock),
      ),
    };

    const auditMock = { record: jest.fn(async () => undefined) };
    service = new CategoriesService(prismaMock as never, auditMock as never);
  });

  it('prevents duplicate category creation by slug or normalized name', async () => {
    const created = await service.createCategory(superAdmin, {
      slug: 'saree-packing',
      canonicalName: 'Saree Packing',
      iconKey: 'package',
      sortOrder: 10,
      translations: [
        { locale: 'mr', displayName: 'साडी पॅकिंग', needsNativeReview: true },
        { locale: 'en', displayName: 'Saree Packing', needsNativeReview: false },
      ],
    });
    expect(created.slug).toBe('saree-packing');

    await expect(
      service.createCategory(superAdmin, {
        slug: 'saree-packing-2',
        canonicalName: '  saree   packing ',
        iconKey: 'package',
        sortOrder: 11,
        translations: [{ locale: 'en', displayName: 'Saree Packing', needsNativeReview: false }],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.DUPLICATE_CATEGORY });
  });

  it('soft-retires categories while preserving historic rows', async () => {
    const created = await service.createCategory(superAdmin, {
      slug: 'metal-work',
      canonicalName: 'Metal Work',
      iconKey: 'wrench',
      sortOrder: 20,
      translations: [{ locale: 'mr', displayName: 'मेटल काम', needsNativeReview: true }],
    });

    await service.updateCategory(superAdmin, created.id, { isActive: false });

    const activeOnly = await service.listCategories('mr', false);
    expect(activeOnly).toHaveLength(0);

    const withRetired = await service.listCategories('mr', true);
    expect(withRetired).toHaveLength(1);
    expect(withRetired[0].isActive).toBe(false);
    expect(withRetired[0].retiredAt).toBeInstanceOf(Date);
  });
});
