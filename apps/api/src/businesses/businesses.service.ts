import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ADMIN_ROLES,
  BusinessVerificationStatus,
  CreateBusinessDto,
  ErrorCode,
  ReportStatus,
  ReportTargetType,
  createBusinessLocationSchema,
  updateBusinessLocationSchema,
  updateBusinessSchema,
  uploadUrlRequestSchema,
} from '@kaamsetu/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AuditService } from '../common/audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../providers/interfaces';
import { ServiceAreaService } from '../service-area/service-area.service';

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceAreaService: ServiceAreaService,
    private readonly auditService: AuditService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: StorageProvider,
  ) {}

  async assertBusinessAccess(businessId: string, actor: AuthenticatedUser) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: {
        locations: {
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
          },
        },
      },
    });

    if (!business) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Business not found',
      );
    }

    const isAdmin = (ADMIN_ROLES as readonly string[]).includes(actor.role);
    const isOwner = business.ownerUserId === actor.userId;

    if (!isOwner && !isAdmin) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Access denied to this business',
      );
    }

    return business;
  }

  async createBusiness(actor: AuthenticatedUser, dto: CreateBusinessDto, ip?: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: dto.primaryCategoryId, isActive: true },
    });
    if (!category) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Selected business category is invalid or inactive',
      );
    }

    // Server-side Yeola Taluka restriction
    await this.serviceAreaService.validateYeolaLocation({
      villageId: dto.primaryLocation.villageId,
      taluka: dto.primaryLocation.taluka,
      district: dto.primaryLocation.district,
      state: dto.primaryLocation.state,
      lat: dto.primaryLocation.lat,
      lng: dto.primaryLocation.lng,
    });

    // Duplicate detection (same normalized name in same village, or matching contactPhone)
    const possibleDuplicate = await this.prisma.business.findFirst({
      where: {
        OR: [
          {
            name: { equals: dto.name.trim(), mode: 'insensitive' },
            locations: { some: { villageId: dto.primaryLocation.villageId } },
          },
          ...(dto.contactPhone ? [{ contactPhone: dto.contactPhone }] : []),
        ],
      },
      select: { id: true },
    });

    const riskFlags: string[] = [];
    if (possibleDuplicate) {
      riskFlags.push('POSSIBLE_DUPLICATE');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          ownerUserId: actor.userId,
          name: dto.name.trim(),
          businessType: dto.businessType.trim(),
          primaryCategoryId: dto.primaryCategoryId,
          description: dto.description?.trim() ?? null,
          gstNumber: dto.gstNumber?.trim() ?? null,
          gstRequired: false,
          photoKey: dto.photoKey ?? null,
          contactPhone: dto.contactPhone ?? null,
          contactWhatsapp: dto.contactWhatsapp ?? null,
          verificationStatus: BusinessVerificationStatus.PENDING,
          riskFlags,
          duplicateOfId: possibleDuplicate?.id ?? null,
          locations: {
            create: {
              branchName: dto.primaryLocation.branchName.trim(),
              isPrimary: true,
              villageId: dto.primaryLocation.villageId,
              addressLine: dto.primaryLocation.addressLine.trim(),
              landmark: dto.primaryLocation.landmark?.trim() ?? null,
              pincode: dto.primaryLocation.pincode ?? null,
              lat: dto.primaryLocation.lat ?? null,
              lng: dto.primaryLocation.lng ?? null,
              visibilityMode: dto.primaryLocation.visibilityMode,
              verificationStatus: BusinessVerificationStatus.PENDING,
            },
          },
        },
        include: {
          locations: {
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
            },
          },
        },
      });

      return business;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'BUSINESS_CREATED',
      entityType: 'business',
      entityId: created.id,
      afterSummary: {
        name: created.name,
        verificationStatus: created.verificationStatus,
        riskFlags: created.riskFlags,
      },
      ip,
    });

    return created;
  }

  async listMyBusinesses(actor: AuthenticatedUser) {
    return this.prisma.business.findMany({
      where: {
        ownerUserId: actor.userId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        locations: {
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
          },
        },
        _count: {
          select: { jobs: true },
        },
      },
    });
  }

  async getBusiness(id: string, actor?: AuthenticatedUser) {
    const business = await this.prisma.business.findUnique({
      where: { id },
      include: {
        locations: {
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
          },
        },
      },
    });

    if (!business) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Business not found',
      );
    }

    const isPrivileged =
      actor &&
      (business.ownerUserId === actor.userId ||
        (ADMIN_ROLES as readonly string[]).includes(actor.role));

    if (isPrivileged) {
      return business;
    }

    // Public/worker view: exclude private contact phones, GST, internal riskFlags
    return {
      id: business.id,
      name: business.name,
      businessType: business.businessType,
      primaryCategoryId: business.primaryCategoryId,
      description: business.description,
      photoKey: business.photoKey,
      verificationStatus: business.verificationStatus,
      verifiedAt: business.verifiedAt,
      locations: business.locations.map((loc) => ({
        id: loc.id,
        branchName: loc.branchName,
        isPrimary: loc.isPrimary,
        village: loc.village,
        landmark: loc.landmark,
        pincode: loc.pincode,
        visibilityMode: loc.visibilityMode,
        verificationStatus: loc.verificationStatus,
        ...(loc.visibilityMode === 'FULL' ? { addressLine: loc.addressLine } : {}),
      })),
    };
  }

  async updateBusiness(
    actor: AuthenticatedUser,
    id: string,
    dto: z.infer<typeof updateBusinessSchema>,
    ip?: string,
  ) {
    const existing = await this.assertBusinessAccess(id, actor);

    if (dto.primaryCategoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: dto.primaryCategoryId, isActive: true },
      });
      if (!cat) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Invalid category',
        );
      }
    }

    const categoryChangedPostVerify =
      existing.verificationStatus === BusinessVerificationStatus.VERIFIED &&
      dto.primaryCategoryId &&
      dto.primaryCategoryId !== existing.primaryCategoryId;

    const nameChangedPostVerify =
      existing.verificationStatus === BusinessVerificationStatus.VERIFIED &&
      dto.name &&
      dto.name.trim() !== existing.name;

    const nextRiskFlags = Array.from(
      new Set([
        ...existing.riskFlags,
        ...(nameChangedPostVerify ? ['POST_VERIFICATION_NAME_EDIT'] : []),
        ...(categoryChangedPostVerify ? ['POST_VERIFICATION_CATEGORY_EDIT'] : []),
      ]),
    );

    const updated = await this.prisma.business.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.businessType !== undefined ? { businessType: dto.businessType.trim() } : {}),
        ...(dto.primaryCategoryId !== undefined
          ? { primaryCategoryId: dto.primaryCategoryId }
          : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() ?? null } : {}),
        ...(dto.gstNumber !== undefined ? { gstNumber: dto.gstNumber?.trim() ?? null } : {}),
        ...(dto.photoKey !== undefined ? { photoKey: dto.photoKey } : {}),
        ...(dto.contactPhone !== undefined ? { contactPhone: dto.contactPhone } : {}),
        ...(dto.contactWhatsapp !== undefined ? { contactWhatsapp: dto.contactWhatsapp } : {}),
        riskFlags: nextRiskFlags,
        ...(categoryChangedPostVerify
          ? { verificationStatus: BusinessVerificationStatus.PENDING }
          : {}),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'BUSINESS_UPDATED',
      entityType: 'business',
      entityId: id,
      beforeSummary: {
        name: existing.name,
        primaryCategoryId: existing.primaryCategoryId,
        verificationStatus: existing.verificationStatus,
      },
      afterSummary: {
        name: updated.name,
        primaryCategoryId: updated.primaryCategoryId,
        verificationStatus: updated.verificationStatus,
      },
      ip,
    });

    return updated;
  }

  async addLocation(
    actor: AuthenticatedUser,
    businessId: string,
    dto: z.infer<typeof createBusinessLocationSchema>,
    ip?: string,
  ) {
    await this.assertBusinessAccess(businessId, actor);

    await this.serviceAreaService.validateYeolaLocation({
      villageId: dto.villageId,
      taluka: dto.taluka,
      district: dto.district,
      state: dto.state,
      lat: dto.lat,
      lng: dto.lng,
    });

    const created = await this.prisma.businessLocation.create({
      data: {
        businessId,
        branchName: dto.branchName.trim(),
        isPrimary: dto.isPrimary,
        villageId: dto.villageId,
        addressLine: dto.addressLine.trim(),
        landmark: dto.landmark?.trim() ?? null,
        pincode: dto.pincode ?? null,
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        visibilityMode: dto.visibilityMode,
        verificationStatus: BusinessVerificationStatus.PENDING,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'BUSINESS_LOCATION_ADDED',
      entityType: 'business_location',
      entityId: created.id,
      afterSummary: { businessId, villageId: created.villageId },
      ip,
    });

    return created;
  }

  async updateLocation(
    actor: AuthenticatedUser,
    businessId: string,
    locationId: string,
    dto: z.infer<typeof updateBusinessLocationSchema>,
    ip?: string,
  ) {
    await this.assertBusinessAccess(businessId, actor);

    const existing = await this.prisma.businessLocation.findFirst({
      where: { id: locationId, businessId },
    });
    if (!existing) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Location not found',
      );
    }

    const targetVillageId = dto.villageId ?? existing.villageId;
    await this.serviceAreaService.validateYeolaLocation({
      villageId: targetVillageId,
      taluka: dto.taluka,
      district: dto.district,
      state: dto.state,
      lat: dto.lat ?? existing.lat ?? undefined,
      lng: dto.lng ?? existing.lng ?? undefined,
    });

    // Issue #47: relocating a branch requires re-verification before publishing jobs at new location
    const relocated =
      (dto.villageId !== undefined && dto.villageId !== existing.villageId) ||
      (dto.addressLine !== undefined && dto.addressLine.trim() !== existing.addressLine);

    const updated = await this.prisma.businessLocation.update({
      where: { id: locationId },
      data: {
        ...(dto.branchName !== undefined ? { branchName: dto.branchName.trim() } : {}),
        ...(dto.villageId !== undefined ? { villageId: dto.villageId } : {}),
        ...(dto.addressLine !== undefined ? { addressLine: dto.addressLine.trim() } : {}),
        ...(dto.landmark !== undefined ? { landmark: dto.landmark?.trim() ?? null } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode ?? null } : {}),
        ...(dto.lat !== undefined ? { lat: dto.lat } : {}),
        ...(dto.lng !== undefined ? { lng: dto.lng } : {}),
        ...(dto.visibilityMode !== undefined ? { visibilityMode: dto.visibilityMode } : {}),
        ...(relocated ? { verificationStatus: BusinessVerificationStatus.PENDING } : {}),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: relocated ? 'BUSINESS_LOCATION_RELOCATED' : 'BUSINESS_LOCATION_UPDATED',
      entityType: 'business_location',
      entityId: locationId,
      beforeSummary: {
        villageId: existing.villageId,
        verificationStatus: existing.verificationStatus,
      },
      afterSummary: {
        villageId: updated.villageId,
        verificationStatus: updated.verificationStatus,
      },
      ip,
    });

    return updated;
  }

  async submitVerification(actor: AuthenticatedUser, businessId: string, ip?: string) {
    const existing = await this.assertBusinessAccess(businessId, actor);
    if (existing.verificationStatus === BusinessVerificationStatus.SUSPENDED) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Suspended businesses must use the appeal/review workflow',
      );
    }

    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: {
        verificationStatus: BusinessVerificationStatus.PENDING,
        rejectionReason: null,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'BUSINESS_VERIFICATION_SUBMITTED',
      entityType: 'business',
      entityId: businessId,
      beforeSummary: { verificationStatus: existing.verificationStatus },
      afterSummary: { verificationStatus: updated.verificationStatus },
      ip,
    });

    return updated;
  }

  async createPhotoUploadUrl(
    actor: AuthenticatedUser,
    businessId: string,
    dto: z.infer<typeof uploadUrlRequestSchema>,
  ) {
    await this.assertBusinessAccess(businessId, actor);
    const ext =
      dto.contentType === 'image/png' ? 'png' : dto.contentType === 'image/webp' ? 'webp' : 'jpg';
    const key = `businesses/${businessId}/photo-${randomUUID()}.${ext}`;
    return this.storageProvider.createSignedUploadUrl({
      key,
      contentType: dto.contentType,
      maxBytes: dto.sizeBytes,
    });
  }

  async listVerificationQueue(
    status: BusinessVerificationStatus = BusinessVerificationStatus.PENDING,
    page = 1,
    limit = 20,
  ) {
    const skip = (page - 1) * limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where: { verificationStatus: status },
        orderBy: [{ createdAt: 'asc' }],
        skip,
        take: limit,
        include: {
          locations: {
            include: {
              village: {
                select: { id: true, canonicalName: true, marathiName: true, isPlaceholder: true },
              },
            },
          },
          owner: {
            select: { id: true, mobile: true },
          },
        },
      }),
      this.prisma.business.count({ where: { verificationStatus: status } }),
    ]);

    // Prioritize risk-flagged items at top of current page while preserving oldest-first SLA order
    const prioritized = [...items].sort((a, b) => {
      const aRisk = a.riskFlags.length > 0 ? 1 : 0;
      const bRisk = b.riskFlags.length > 0 ? 1 : 0;
      if (aRisk !== bRisk) return bRisk - aRisk;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    return {
      items: prioritized.map((b) => ({
        ...b,
        owner: { id: b.owner.id, mobileMasked: `******${b.owner.mobile.slice(-4)}` },
      })),
      page,
      limit,
      total,
    };
  }

  async decideVerification(
    actor: AuthenticatedUser,
    businessId: string,
    input: {
      action: 'VERIFY' | 'REJECT' | 'REQUEST_CORRECTION' | 'SUSPEND' | 'REINSTATE';
      reason: string;
      correctionNotes?: string;
    },
    ip?: string,
  ) {
    const existing = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!existing) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Business not found',
      );
    }

    const now = new Date();
    let nextStatus: BusinessVerificationStatus;
    switch (input.action) {
      case 'VERIFY':
      case 'REINSTATE':
        nextStatus = BusinessVerificationStatus.VERIFIED;
        break;
      case 'REJECT':
      case 'REQUEST_CORRECTION':
        nextStatus = BusinessVerificationStatus.REJECTED;
        break;
      case 'SUSPEND':
        nextStatus = BusinessVerificationStatus.SUSPENDED;
        break;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const biz = await tx.business.update({
        where: { id: businessId },
        data: {
          verificationStatus: nextStatus,
          verifiedBy: actor.userId,
          verifiedAt:
            nextStatus === BusinessVerificationStatus.VERIFIED ? now : existing.verifiedAt,
          rejectionReason:
            nextStatus === BusinessVerificationStatus.REJECTED ||
            nextStatus === BusinessVerificationStatus.SUSPENDED
              ? input.reason.trim()
              : null,
          correctionNotes: input.correctionNotes?.trim() ?? null,
        },
      });

      if (nextStatus === BusinessVerificationStatus.VERIFIED) {
        await tx.businessLocation.updateMany({
          where: { businessId, verificationStatus: BusinessVerificationStatus.PENDING },
          data: { verificationStatus: BusinessVerificationStatus.VERIFIED },
        });
      }

      return biz;
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `BUSINESS_ADMIN_${input.action}`,
      entityType: 'business',
      entityId: businessId,
      beforeSummary: { verificationStatus: existing.verificationStatus },
      afterSummary: {
        verificationStatus: updated.verificationStatus,
        reason: input.reason,
        correctionNotes: input.correctionNotes,
      },
      ip,
    });

    return updated;
  }

  /**
   * Issue #100: Review/appeal workflow when a business is rejected or suspended.
   */
  async submitAppeal(actor: AuthenticatedUser, businessId: string, reason: string, ip?: string) {
    const existing = await this.assertBusinessAccess(businessId, actor);
    if (
      existing.verificationStatus !== BusinessVerificationStatus.SUSPENDED &&
      existing.verificationStatus !== BusinessVerificationStatus.REJECTED
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Appeals apply only to rejected or suspended businesses',
      );
    }

    const report = await this.prisma.report.create({
      data: {
        reporterUserId: actor.userId,
        targetType: ReportTargetType.BUSINESS,
        targetId: businessId,
        category: 'VERIFICATION_APPEAL',
        severity: 'HIGH',
        description: reason.trim(),
        status: ReportStatus.OPEN,
        slaDueAt: new Date(Date.now() + 12 * 3_600_000),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'BUSINESS_APPEAL_SUBMITTED',
      entityType: 'business',
      entityId: businessId,
      afterSummary: { reportId: report.id, reason: reason.trim() },
      ip,
    });

    return { appealId: report.id, status: report.status };
  }
}
