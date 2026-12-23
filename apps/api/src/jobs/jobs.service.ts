import { HttpStatus, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import {
  ADMIN_ROLES,
  ApplicationStatus,
  BusinessVerificationStatus,
  CreateJobDto,
  ErrorCode,
  JobStatus,
  PaymentType,
  SearchJobsQueryDto,
  resolveLocale,
  updateJobSchema,
} from '@kaamsetu/shared';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { BusinessesService } from '../businesses/businesses.service';
import { AuditService } from '../common/audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceAreaService } from '../service-area/service-area.service';

const UNSAFE_TEXT_PATTERNS = [
  /\bcaste\s+only\b/i,
  /\bonly\s+(?:hindu|muslim|christian|dalit|brahmin|maratha)\b/i,
  /\bsend\s+(?:aadhaar|pan)\s+photo\b/i,
  /\bdeposit\s+(?:money|fee)\b/i,
];

function evaluateJobRiskFlags(input: {
  title: string;
  description: string;
  paymentType: PaymentType;
  rateAmount: number;
}): string[] {
  const flags: string[] = [];
  const combined = `${input.title} ${input.description}`;

  if (UNSAFE_TEXT_PATTERNS.some((rx) => rx.test(combined))) {
    flags.push('UNSAFE_OR_DISCRIMINATORY_TEXT');
  }

  if (
    (input.paymentType === PaymentType.DAILY && input.rateAmount < 100) ||
    (input.paymentType === PaymentType.MONTHLY && input.rateAmount < 1500) ||
    input.rateAmount > 200000
  ) {
    flags.push('SUSPICIOUS_RATE');
  }

  return flags;
}

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private expiryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly businessesService: BusinessesService,
    private readonly serviceAreaService: ServiceAreaService,
    private readonly auditService: AuditService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV !== 'test') {
      this.expiryTimer = setInterval(() => {
        void this.expireOverdueJobs().catch(() => undefined);
      }, 60_000);
      this.expiryTimer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  async createJob(actor: AuthenticatedUser, businessId: string, dto: CreateJobDto, ip?: string) {
    const business = await this.businessesService.assertBusinessAccess(businessId, actor);

    const location = business.locations.find((loc) => loc.id === dto.businessLocationId);
    if (!location) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Business branch location not found',
      );
    }

    const targetVillageId = dto.villageId ?? location.villageId;
    await this.serviceAreaService.validateYeolaLocation({ villageId: targetVillageId });

    // Non-negotiable rule: only verified businesses (and verified branch locations) can publish jobs
    if (dto.publishNow !== false) {
      if (
        business.verificationStatus !== BusinessVerificationStatus.VERIFIED ||
        location.verificationStatus !== BusinessVerificationStatus.VERIFIED
      ) {
        throw new AppException(
          ErrorCode.BUSINESS_NOT_VERIFIED,
          HttpStatus.FORBIDDEN,
          'Only verified businesses and verified locations can publish active jobs',
        );
      }
    }

    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, isActive: true },
    });
    if (!category) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Invalid or inactive category',
      );
    }

    if (dto.subcategoryId) {
      const sub = await this.prisma.category.findFirst({
        where: { id: dto.subcategoryId, parentId: dto.categoryId, isActive: true },
      });
      if (!sub) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Invalid subcategory',
        );
      }
    }

    // Issue #57: Warn on duplicate active posts unless explicitly confirmed
    if (!dto.confirmDuplicate) {
      const similar = await this.prisma.job.findFirst({
        where: {
          businessId,
          status: JobStatus.ACTIVE,
          title: { equals: dto.title.trim(), mode: 'insensitive' },
        },
        select: { id: true, title: true },
      });
      if (similar) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.CONFLICT,
          'A similar active job already exists; pass confirmDuplicate=true to create anyway',
          { duplicateJobId: similar.id },
        );
      }
    }

    const riskFlags = evaluateJobRiskFlags({
      title: dto.title,
      description: dto.description,
      paymentType: dto.paymentType,
      rateAmount: dto.rateAmount,
    });

    const initialStatus =
      dto.publishNow === false
        ? JobStatus.DRAFT
        : riskFlags.includes('UNSAFE_OR_DISCRIMINATORY_TEXT')
          ? JobStatus.PENDING_REVIEW
          : JobStatus.ACTIVE;

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      const job = await tx.job.create({
        data: {
          businessId,
          businessLocationId: dto.businessLocationId,
          categoryId: dto.categoryId,
          subcategoryId: dto.subcategoryId ?? null,
          villageId: targetVillageId,
          title: dto.title.trim(),
          description: dto.description.trim(),
          instructionAudioKey: dto.instructionAudioKey ?? null,
          workerCount: dto.workerCount,
          paymentType: dto.paymentType,
          rateAmount: dto.rateAmount,
          currency: 'INR',
          paymentUnit: dto.paymentUnit.trim(),
          workMode: dto.workMode,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          deadlineAt: dto.deadlineAt ? new Date(dto.deadlineAt) : null,
          shiftDetails: dto.shiftDetails?.trim() ?? null,
          contactModes: dto.contactModes,
          status: initialStatus,
          version: 1,
          riskFlags,
          publishedAt: initialStatus === JobStatus.ACTIVE ? now : null,
        },
      });

      await tx.jobRevision.create({
        data: {
          jobId: job.id,
          version: 1,
          changedBy: actor.userId,
          changedFields: ['CREATED'],
          snapshot: {
            title: job.title,
            description: job.description,
            rateAmount: job.rateAmount.toString(),
            paymentType: job.paymentType,
            paymentUnit: job.paymentUnit,
            workerCount: job.workerCount,
            villageId: job.villageId,
            status: job.status,
          },
        },
      });

      return job;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'JOB_CREATED',
      entityType: 'job',
      entityId: created.id,
      afterSummary: {
        businessId,
        status: created.status,
        riskFlags: created.riskFlags,
      },
      ip,
    });

    return created;
  }

  async updateJob(
    actor: AuthenticatedUser,
    jobId: string,
    dto: z.infer<typeof updateJobSchema>,
    ip?: string,
  ) {
    const existing = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
    }

    const business = await this.businessesService.assertBusinessAccess(existing.businessId, actor);

    if (dto.businessLocationId) {
      const loc = business.locations.find((l) => l.id === dto.businessLocationId);
      if (!loc) {
        throw new AppException(
          ErrorCode.RESOURCE_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          'Location not found',
        );
      }
      if (
        existing.status === JobStatus.ACTIVE &&
        loc.verificationStatus !== BusinessVerificationStatus.VERIFIED
      ) {
        throw new AppException(
          ErrorCode.BUSINESS_NOT_VERIFIED,
          HttpStatus.FORBIDDEN,
          'Cannot move active job to an unverified branch location',
        );
      }
    }

    if (dto.villageId) {
      await this.serviceAreaService.validateYeolaLocation({ villageId: dto.villageId });
    }

    if (dto.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, isActive: true },
      });
      if (!cat) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Invalid category',
        );
      }
    }

    if (dto.workerCount !== undefined && dto.workerCount < existing.acceptedCount) {
      throw new AppException(
        ErrorCode.CAPACITY_EXCEEDED,
        HttpStatus.BAD_REQUEST,
        'workerCount cannot be less than already accepted workers',
      );
    }

    const nextStart =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : existing.startDate;
    const nextDeadline =
      dto.deadlineAt !== undefined
        ? dto.deadlineAt
          ? new Date(dto.deadlineAt)
          : null
        : existing.deadlineAt;
    if (nextStart && nextDeadline && nextDeadline < nextStart) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Deadline must be on or after start date',
      );
    }

    const changedFields: string[] = [];
    if (dto.title !== undefined && dto.title.trim() !== existing.title) changedFields.push('title');
    if (dto.description !== undefined && dto.description.trim() !== existing.description)
      changedFields.push('description');
    if (dto.rateAmount !== undefined && Number(dto.rateAmount) !== Number(existing.rateAmount))
      changedFields.push('rateAmount');
    if (dto.paymentType !== undefined && dto.paymentType !== existing.paymentType)
      changedFields.push('paymentType');
    if (dto.paymentUnit !== undefined && dto.paymentUnit.trim() !== existing.paymentUnit)
      changedFields.push('paymentUnit');
    if (dto.villageId !== undefined && dto.villageId !== existing.villageId)
      changedFields.push('villageId');
    if (dto.workMode !== undefined && dto.workMode !== existing.workMode)
      changedFields.push('workMode');
    if (dto.workerCount !== undefined && dto.workerCount !== existing.workerCount)
      changedFields.push('workerCount');
    if (dto.startDate !== undefined) changedFields.push('startDate');
    if (dto.deadlineAt !== undefined) changedFields.push('deadlineAt');

    const nextVersion = changedFields.length > 0 ? existing.version + 1 : existing.version;
    const riskFlags = evaluateJobRiskFlags({
      title: dto.title ?? existing.title,
      description: dto.description ?? existing.description,
      paymentType: dto.paymentType ?? (existing.paymentType as PaymentType),
      rateAmount: dto.rateAmount ?? Number(existing.rateAmount),
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      const job = await tx.job.update({
        where: { id: jobId },
        data: {
          ...(dto.businessLocationId !== undefined
            ? { businessLocationId: dto.businessLocationId }
            : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.subcategoryId !== undefined ? { subcategoryId: dto.subcategoryId } : {}),
          ...(dto.villageId !== undefined ? { villageId: dto.villageId } : {}),
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.instructionAudioKey !== undefined
            ? { instructionAudioKey: dto.instructionAudioKey }
            : {}),
          ...(dto.workerCount !== undefined ? { workerCount: dto.workerCount } : {}),
          ...(dto.paymentType !== undefined ? { paymentType: dto.paymentType } : {}),
          ...(dto.rateAmount !== undefined ? { rateAmount: dto.rateAmount } : {}),
          ...(dto.paymentUnit !== undefined ? { paymentUnit: dto.paymentUnit.trim() } : {}),
          ...(dto.workMode !== undefined ? { workMode: dto.workMode } : {}),
          ...(dto.startDate !== undefined ? { startDate: nextStart } : {}),
          ...(dto.deadlineAt !== undefined ? { deadlineAt: nextDeadline } : {}),
          ...(dto.shiftDetails !== undefined
            ? { shiftDetails: dto.shiftDetails?.trim() ?? null }
            : {}),
          ...(dto.contactModes !== undefined ? { contactModes: dto.contactModes } : {}),
          version: nextVersion,
          riskFlags,
        },
      });

      if (changedFields.length > 0) {
        await tx.jobRevision.create({
          data: {
            jobId,
            version: nextVersion,
            changedBy: actor.userId,
            changedFields,
            snapshot: {
              title: job.title,
              description: job.description,
              rateAmount: job.rateAmount.toString(),
              paymentType: job.paymentType,
              paymentUnit: job.paymentUnit,
              workerCount: job.workerCount,
              villageId: job.villageId,
              workMode: job.workMode,
              startDate: job.startDate,
              deadlineAt: job.deadlineAt,
            },
          },
        });
      }

      return job;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'JOB_UPDATED',
      entityType: 'job',
      entityId: jobId,
      beforeSummary: { version: existing.version, changedFields },
      afterSummary: { version: updated.version, riskFlags: updated.riskFlags },
      ip,
    });

    if (changedFields.length > 0 && this.notificationsService) {
      await this.notifyAffectedApplicants(jobId, 'JOB_MATERIALLY_UPDATED', {
        jobId,
        title: updated.title,
        version: updated.version,
        changedFields,
      });
    }

    return updated;
  }

  async changeStatus(
    actor: AuthenticatedUser,
    jobId: string,
    targetStatus: JobStatus.PAUSED | JobStatus.ACTIVE | JobStatus.CLOSED,
    ip?: string,
  ) {
    const existing = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
    }

    const business = await this.businessesService.assertBusinessAccess(existing.businessId, actor);

    if (
      targetStatus === JobStatus.ACTIVE &&
      business.verificationStatus !== BusinessVerificationStatus.VERIFIED
    ) {
      throw new AppException(ErrorCode.BUSINESS_NOT_VERIFIED, HttpStatus.FORBIDDEN);
    }

    const updated = await this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: targetStatus,
        ...(targetStatus === JobStatus.ACTIVE && !existing.publishedAt
          ? { publishedAt: new Date() }
          : {}),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `JOB_STATUS_${targetStatus}`,
      entityType: 'job',
      entityId: jobId,
      beforeSummary: { status: existing.status },
      afterSummary: { status: updated.status },
      ip,
    });

    if (
      (targetStatus === JobStatus.CLOSED || targetStatus === JobStatus.PAUSED) &&
      this.notificationsService
    ) {
      await this.notifyAffectedApplicants(jobId, `JOB_${targetStatus}`, {
        jobId,
        title: updated.title,
        status: updated.status,
      });
    }

    return updated;
  }

  private async notifyAffectedApplicants(
    jobId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    if (!this.notificationsService) return;
    const apps = await this.prisma.application.findMany({
      where: {
        jobId,
        status: {
          in: [ApplicationStatus.PENDING, ApplicationStatus.ACCEPTED],
        },
      },
      include: { worker: { select: { userId: true } } },
    });

    for (const app of apps) {
      const eventSuffix =
        typeof payload.version === 'number'
          ? `v${payload.version}`
          : String(payload.status ?? 'update');
      await this.notificationsService
        .notifyEvent({
          recipientUserId: app.worker.userId,
          eventId: `${type}:${jobId}:${app.worker.userId}:${eventSuffix}`,
          type,
          payload,
        })
        .catch(() => undefined);
    }
  }

  async listBusinessJobs(actor: AuthenticatedUser, businessId: string) {
    await this.businessesService.assertBusinessAccess(businessId, actor);
    return this.prisma.job.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      include: {
        village: {
          select: {
            id: true,
            canonicalName: true,
            marathiName: true,
            hindiName: true,
            isPlaceholder: true,
          },
        },
        category: {
          include: { translations: true },
        },
      },
    });
  }

  async getJobDetail(jobId: string, localeInput?: string, actor?: AuthenticatedUser) {
    const locale = resolveLocale(localeInput);
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: {
        business: {
          select: {
            id: true,
            ownerUserId: true,
            name: true,
            businessType: true,
            verificationStatus: true,
            photoKey: true,
          },
        },
        businessLocation: {
          select: {
            id: true,
            branchName: true,
            landmark: true,
            pincode: true,
            visibilityMode: true,
            addressLine: true,
          },
        },
        village: {
          include: { serviceArea: true },
        },
        category: { include: { translations: true } },
        subcategory: { include: { translations: true } },
      },
    });

    if (!job) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
    }

    const isPrivileged =
      actor &&
      (job.business.ownerUserId === actor.userId ||
        (ADMIN_ROLES as readonly string[]).includes(actor.role));

    const isExpired = job.deadlineAt !== null && job.deadlineAt <= new Date();
    const isPubliclyVisible =
      job.status === JobStatus.ACTIVE &&
      !isExpired &&
      job.business.verificationStatus === BusinessVerificationStatus.VERIFIED &&
      job.village.serviceArea.code === 'YEOLA_TALUKA' &&
      job.village.serviceArea.isActive;

    if (!isPubliclyVisible && !isPrivileged) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Job not available',
      );
    }

    const pickName = (translations: Array<{ locale: string; displayName: string }>) =>
      translations.find((t) => t.locale === locale)?.displayName ??
      translations.find((t) => t.locale === 'mr')?.displayName ??
      translations[0]?.displayName ??
      '';

    return {
      id: job.id,
      title: job.title,
      description: job.description,
      instructionAudioKey: job.instructionAudioKey,
      workerCount: job.workerCount,
      acceptedCount: job.acceptedCount,
      remainingSlots: Math.max(0, job.workerCount - job.acceptedCount),
      paymentType: job.paymentType,
      rateAmount: Number(job.rateAmount),
      currency: job.currency,
      paymentUnit: job.paymentUnit,
      workMode: job.workMode,
      startDate: job.startDate,
      deadlineAt: job.deadlineAt,
      shiftDetails: job.shiftDetails,
      contactModes: job.contactModes,
      status: job.status,
      version: job.version,
      publishedAt: job.publishedAt,
      business: {
        id: job.business.id,
        name: job.business.name,
        businessType: job.business.businessType,
        verificationStatus: job.business.verificationStatus,
        photoKey: job.business.photoKey,
      },
      location: {
        branchName: job.businessLocation.branchName,
        landmark: job.businessLocation.landmark,
        pincode: job.businessLocation.pincode,
        ...(job.businessLocation.visibilityMode === 'FULL'
          ? { addressLine: job.businessLocation.addressLine }
          : {}),
      },
      village: {
        id: job.village.id,
        canonicalName: job.village.canonicalName,
        marathiName: job.village.marathiName,
        hindiName: job.village.hindiName,
        isPlaceholder: job.village.isPlaceholder,
      },
      category: {
        id: job.category.id,
        slug: job.category.slug,
        iconKey: job.category.iconKey,
        displayName: pickName(job.category.translations),
      },
      subcategory: job.subcategory
        ? {
            id: job.subcategory.id,
            slug: job.subcategory.slug,
            displayName: pickName(job.subcategory.translations),
          }
        : null,
    };
  }

  async getJobRevisions(jobId: string) {
    return this.prisma.jobRevision.findMany({
      where: { jobId },
      orderBy: { version: 'desc' },
    });
  }

  async searchJobs(query: SearchJobsQueryDto) {
    const locale = resolveLocale(query.locale);
    const rawTerm = query.q?.trim() ?? '';
    const offset = (query.page - 1) * query.limit;

    // Expand multilingual synonyms (e.g. Marathi/Hindi/English terms in search_synonyms)
    let searchTerms: string[] = [];
    if (rawTerm.length > 0) {
      searchTerms = [rawTerm];
      const normalized = rawTerm.toLowerCase();
      const matchedSynonyms = await this.prisma.searchSynonym.findMany({
        where: {
          OR: [
            { normalizedTerm: { contains: normalized } },
            { canonicalGroup: { contains: normalized } },
          ],
        },
        take: 10,
      });

      if (matchedSynonyms.length > 0) {
        const groups = Array.from(new Set(matchedSynonyms.map((s) => s.canonicalGroup)));
        const groupTerms = await this.prisma.searchSynonym.findMany({
          where: { canonicalGroup: { in: groups } },
          take: 25,
        });
        for (const gt of groupTerms) {
          searchTerms.push(gt.term);
        }
      }
      searchTerms = Array.from(new Set(searchTerms));
    }

    const conditions: Prisma.Sql[] = [
      Prisma.sql`j.status = 'ACTIVE'`,
      Prisma.sql`(j.deadline_at IS NULL OR j.deadline_at > NOW())`,
      Prisma.sql`b.verification_status = 'VERIFIED'`,
      Prisma.sql`bl.verification_status = 'VERIFIED'`,
      Prisma.sql`sa.code = 'YEOLA_TALUKA'`,
      Prisma.sql`sa.is_active = true`,
      Prisma.sql`v.is_active = true`,
    ];

    if (query.categoryId) {
      conditions.push(Prisma.sql`j.category_id = ${query.categoryId}::uuid`);
    }
    if (query.subcategoryId) {
      conditions.push(Prisma.sql`j.subcategory_id = ${query.subcategoryId}::uuid`);
    }
    if (query.villageId) {
      conditions.push(Prisma.sql`j.village_id = ${query.villageId}::uuid`);
    }
    if (query.paymentType) {
      conditions.push(Prisma.sql`j.payment_type = ${query.paymentType}::"PaymentType"`);
    }
    if (query.workMode) {
      conditions.push(Prisma.sql`j.work_mode = ${query.workMode}::"WorkMode"`);
    }
    if (query.postedAfter) {
      conditions.push(Prisma.sql`j.published_at >= ${new Date(query.postedAfter)}`);
    }

    if (searchTerms.length > 0) {
      const termChecks = searchTerms.map((term) => {
        const likePattern = `%${term}%`;
        return Prisma.sql`(
          j.search_vector @@ plainto_tsquery('simple', ${term})
          OR j.title ILIKE ${likePattern}
          OR j.description ILIKE ${likePattern}
          OR similarity(j.title, ${term}) > 0.2
          OR b.name ILIKE ${likePattern}
          OR similarity(b.name, ${term}) > 0.2
          OR v.canonical_name ILIKE ${likePattern}
          OR COALESCE(v.marathi_name, '') ILIKE ${likePattern}
          OR COALESCE(v.hindi_name, '') ILIKE ${likePattern}
          OR EXISTS (
            SELECT 1 FROM category_translations ct2
            WHERE (ct2.category_id = j.category_id OR ct2.category_id = j.subcategory_id)
              AND ct2.display_name ILIKE ${likePattern}
          )
        )`;
      });
      conditions.push(Prisma.sql`(${Prisma.join(termChecks, ' OR ')})`);
    }

    const whereSql = Prisma.join(conditions, ' AND ');
    const orderBySql =
      rawTerm.length > 0
        ? Prisma.sql`ORDER BY (
            CASE WHEN LOWER(j.title) = LOWER(${rawTerm}) THEN 5.0 ELSE 0 END +
            CASE WHEN j.title ILIKE ${`%${rawTerm}%`} THEN 3.0 ELSE 0 END +
            similarity(j.title, ${rawTerm}) * 2.5 +
            ts_rank(j.search_vector, plainto_tsquery('simple', ${rawTerm}))
          ) DESC, j.published_at DESC NULLS LAST, j.created_at DESC`
        : Prisma.sql`ORDER BY j.published_at DESC NULLS LAST, j.created_at DESC`;

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        description: string;
        workerCount: number;
        acceptedCount: number;
        paymentType: PaymentType;
        rateAmount: string;
        currency: string;
        paymentUnit: string;
        workMode: string;
        publishedAt: Date | null;
        deadlineAt: Date | null;
        businessId: string;
        businessName: string;
        businessVerificationStatus: string;
        villageId: string;
        villageCanonicalName: string;
        villageMarathiName: string | null;
        villageHindiName: string | null;
        villageIsPlaceholder: boolean;
        categoryId: string;
        categoryIconKey: string | null;
        categoryDisplayName: string | null;
        totalCount: bigint;
      }>
    >(Prisma.sql`
      SELECT
        j.id,
        j.title,
        j.description,
        j.worker_count AS "workerCount",
        j.accepted_count AS "acceptedCount",
        j.payment_type AS "paymentType",
        j.rate_amount::text AS "rateAmount",
        j.currency,
        j.payment_unit AS "paymentUnit",
        j.work_mode AS "workMode",
        j.published_at AS "publishedAt",
        j.deadline_at AS "deadlineAt",
        b.id AS "businessId",
        b.name AS "businessName",
        b.verification_status::text AS "businessVerificationStatus",
        v.id AS "villageId",
        v.canonical_name AS "villageCanonicalName",
        v.marathi_name AS "villageMarathiName",
        v.hindi_name AS "villageHindiName",
        v.is_placeholder AS "villageIsPlaceholder",
        j.category_id AS "categoryId",
        c.icon_key AS "categoryIconKey",
        COALESCE(
          (SELECT ct.display_name FROM category_translations ct WHERE ct.category_id = j.category_id AND ct.locale = ${locale} LIMIT 1),
          (SELECT ct.display_name FROM category_translations ct WHERE ct.category_id = j.category_id AND ct.locale = 'mr' LIMIT 1),
          (SELECT ct.display_name FROM category_translations ct WHERE ct.category_id = j.category_id AND ct.locale = 'en' LIMIT 1)
        ) AS "categoryDisplayName",
        COUNT(*) OVER() AS "totalCount"
      FROM jobs j
      INNER JOIN businesses b ON b.id = j.business_id
      INNER JOIN business_locations bl ON bl.id = j.business_location_id
      INNER JOIN villages v ON v.id = j.village_id
      INNER JOIN service_areas sa ON sa.id = v.service_area_id
      LEFT JOIN categories c ON c.id = j.category_id
      WHERE ${whereSql}
      ${orderBySql}
      LIMIT ${query.limit}
      OFFSET ${offset}
    `);

    const total = rows.length > 0 ? Number(rows[0].totalCount) : 0;
    const items = rows.map(({ totalCount: _totalCount, rateAmount, ...rest }) => ({
      ...rest,
      rateAmount: Number(rateAmount),
      remainingSlots: Math.max(0, rest.workerCount - rest.acceptedCount),
    }));

    // Issue #28: Helpful fallback showing active jobs in other Yeola localities if chosen village is empty
    let nearbySuggestions: typeof items = [];
    if (items.length === 0 && query.villageId) {
      const fallback = await this.searchJobs({
        ...query,
        villageId: undefined,
        page: 1,
        limit: 3,
      });
      nearbySuggestions = fallback.items;
    }

    return {
      items,
      page: query.page,
      limit: query.limit,
      total,
      nearbySuggestions,
    };
  }

  /**
   * Issue #63: Server-side automatic expiry of jobs past deadline.
   */
  async expireOverdueJobs(now = new Date()): Promise<number> {
    const overdue = await this.prisma.job.findMany({
      where: {
        status: JobStatus.ACTIVE,
        deadlineAt: { lte: now },
      },
      select: { id: true },
      take: 200,
    });

    if (overdue.length === 0) {
      return 0;
    }

    const ids = overdue.map((j) => j.id);
    const result = await this.prisma.job.updateMany({
      where: { id: { in: ids }, status: JobStatus.ACTIVE },
      data: { status: JobStatus.EXPIRED },
    });

    for (const id of ids) {
      await this.auditService.record({
        actorUserId: null,
        actorRole: 'SYSTEM',
        action: 'JOB_AUTO_EXPIRED',
        entityType: 'job',
        entityId: id,
      });
    }

    return result.count;
  }
}
