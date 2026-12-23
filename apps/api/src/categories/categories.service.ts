import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, UserRole, normalizeTaxonomyText, resolveLocale } from '@kaamsetu/shared';
import { AuditService } from '../common/audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listCategories(localeInput?: string, includeRetired = false) {
    const locale = resolveLocale(localeInput);
    const whereClause = includeRetired ? {} : { isActive: true };

    const categories = await this.prisma.category.findMany({
      where: { parentId: null, ...whereClause },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        translations: true,
        children: {
          where: whereClause,
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: { translations: true },
        },
      },
    });

    const pickTranslation = (
      translations: Array<{
        locale: string;
        displayName: string;
        description: string | null;
        needsNativeReview: boolean;
      }>,
    ) => {
      return (
        translations.find((t) => t.locale === locale) ??
        translations.find((t) => t.locale === 'mr') ??
        translations.find((t) => t.locale === 'en') ??
        translations[0]
      );
    };

    return categories.map((cat) => {
      const tr = pickTranslation(cat.translations);
      return {
        id: cat.id,
        slug: cat.slug,
        iconKey: cat.iconKey,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        retiredAt: cat.retiredAt,
        displayName: tr?.displayName ?? cat.normalizedName,
        description: tr?.description ?? null,
        needsNativeReview: tr?.needsNativeReview ?? true,
        translations: cat.translations,
        children: cat.children.map((sub) => {
          const subTr = pickTranslation(sub.translations);
          return {
            id: sub.id,
            parentId: sub.parentId,
            slug: sub.slug,
            iconKey: sub.iconKey,
            sortOrder: sub.sortOrder,
            isActive: sub.isActive,
            retiredAt: sub.retiredAt,
            displayName: subTr?.displayName ?? sub.normalizedName,
            description: subTr?.description ?? null,
            needsNativeReview: subTr?.needsNativeReview ?? true,
            translations: sub.translations,
          };
        }),
      };
    });
  }

  async createCategory(
    actor: AuthenticatedUser,
    input: {
      parentId?: string | null;
      slug: string;
      canonicalName: string;
      iconKey: string;
      sortOrder: number;
      translations: Array<{
        locale: string;
        displayName: string;
        description?: string;
        needsNativeReview: boolean;
      }>;
    },
    ip?: string,
  ) {
    const normalizedName = normalizeTaxonomyText(input.canonicalName);

    if (input.parentId) {
      const parent = await this.prisma.category.findUnique({ where: { id: input.parentId } });
      if (!parent) {
        throw new AppException(
          ErrorCode.RESOURCE_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'Parent category not found',
        );
      }
    }

    const existingSlug = await this.prisma.category.findUnique({ where: { slug: input.slug } });
    if (existingSlug) {
      throw new AppException(
        ErrorCode.DUPLICATE_CATEGORY,
        HttpStatus.CONFLICT,
        'Category slug already exists',
      );
    }

    const existingNormalized = await this.prisma.category.findFirst({
      where: {
        parentId: input.parentId ?? null,
        normalizedName,
      },
    });
    if (existingNormalized) {
      throw new AppException(
        ErrorCode.DUPLICATE_CATEGORY,
        HttpStatus.CONFLICT,
        'Category with same normalized name already exists under this parent',
      );
    }

    const created = await this.prisma.category.create({
      data: {
        parentId: input.parentId ?? null,
        slug: input.slug,
        normalizedName,
        iconKey: input.iconKey,
        sortOrder: input.sortOrder,
        translations: {
          create: input.translations.map((t) => ({
            locale: t.locale,
            displayName: t.displayName.trim(),
            description: t.description?.trim() ?? null,
            needsNativeReview: t.needsNativeReview,
          })),
        },
      },
      include: { translations: true },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'CATEGORY_CREATED',
      entityType: 'category',
      entityId: created.id,
      afterSummary: { slug: created.slug, normalizedName: created.normalizedName },
      ip,
    });

    return created;
  }

  async updateCategory(
    actor: AuthenticatedUser,
    id: string,
    input: {
      iconKey?: string;
      sortOrder?: number;
      isActive?: boolean;
      translations?: Array<{
        locale: string;
        displayName: string;
        description?: string;
        needsNativeReview: boolean;
      }>;
    },
    ip?: string,
  ) {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: { translations: true },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Category not found',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id },
        data: {
          ...(input.iconKey !== undefined ? { iconKey: input.iconKey } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.isActive !== undefined
            ? {
                isActive: input.isActive,
                retiredAt: input.isActive ? null : new Date(),
              }
            : {}),
        },
      });

      if (input.translations) {
        for (const tr of input.translations) {
          await tx.categoryTranslation.upsert({
            where: { categoryId_locale: { categoryId: id, locale: tr.locale } },
            update: {
              displayName: tr.displayName.trim(),
              description: tr.description?.trim() ?? null,
              needsNativeReview: tr.needsNativeReview,
            },
            create: {
              categoryId: id,
              locale: tr.locale,
              displayName: tr.displayName.trim(),
              description: tr.description?.trim() ?? null,
              needsNativeReview: tr.needsNativeReview,
            },
          });
        }
      }

      return tx.category.findUniqueOrThrow({
        where: { id: cat.id },
        include: { translations: true },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: input.isActive === false ? 'CATEGORY_RETIRED' : 'CATEGORY_UPDATED',
      entityType: 'category',
      entityId: id,
      beforeSummary: { isActive: existing.isActive, sortOrder: existing.sortOrder },
      afterSummary: { isActive: updated.isActive, sortOrder: updated.sortOrder },
      ip,
    });

    return updated;
  }

  async listSynonyms() {
    return this.prisma.searchSynonym.findMany({
      orderBy: [{ canonicalGroup: 'asc' }, { locale: 'asc' }],
    });
  }

  async createSynonym(
    actor: AuthenticatedUser,
    input: {
      categoryId?: string | null;
      locale: string;
      term: string;
      canonicalGroup: string;
      needsNativeReview: boolean;
    },
    ip?: string,
  ) {
    const normalizedTerm = normalizeTaxonomyText(input.term);
    const existing = await this.prisma.searchSynonym.findUnique({
      where: { locale_normalizedTerm: { locale: input.locale, normalizedTerm } },
    });
    if (existing) {
      throw new AppException(
        ErrorCode.DUPLICATE_CATEGORY,
        HttpStatus.CONFLICT,
        'Synonym already exists',
      );
    }

    const created = await this.prisma.searchSynonym.create({
      data: {
        categoryId: input.categoryId ?? null,
        locale: input.locale,
        term: input.term.trim(),
        normalizedTerm,
        canonicalGroup: normalizeTaxonomyText(input.canonicalGroup),
        needsNativeReview: input.needsNativeReview,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'SYNONYM_CREATED',
      entityType: 'search_synonym',
      entityId: created.id,
      afterSummary: { locale: created.locale, normalizedTerm: created.normalizedTerm },
      ip,
    });

    return created;
  }

  async submitCategoryRequest(
    actor: AuthenticatedUser,
    input: { requestedName: string; parentCategoryId?: string | null; contextNotes?: string },
  ) {
    return this.prisma.categoryRequest.create({
      data: {
        requesterUserId: actor.userId,
        requesterRole: actor.role as UserRole,
        requestedName: input.requestedName.trim(),
        parentCategoryId: input.parentCategoryId ?? null,
        contextNotes: input.contextNotes?.trim() ?? null,
        status: 'PENDING',
      },
    });
  }

  async listCategoryRequests(status?: string) {
    return this.prisma.categoryRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewCategoryRequest(
    actor: AuthenticatedUser,
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    resolvedCategoryId?: string,
    ip?: string,
  ) {
    const existing = await this.prisma.categoryRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.categoryRequest.update({
      where: { id },
      data: {
        status: decision,
        reviewedBy: actor.userId,
        reviewedAt: new Date(),
        resolvedCategoryId: resolvedCategoryId ?? null,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `CATEGORY_REQUEST_${decision}`,
      entityType: 'category_request',
      entityId: id,
      afterSummary: { status: decision, resolvedCategoryId },
      ip,
    });

    return updated;
  }
}
