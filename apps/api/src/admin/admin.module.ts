import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ADMIN_ROLES,
  BusinessVerificationStatus,
  ErrorCode,
  JobStatus,
  OtpPurpose,
  ReportStatus,
  UserRole,
  UserStatus,
  adminCreateVillageSchema,
  adminUpdateVillageSchema,
  assistedWorkerRegistrationSchema,
  paginationQuerySchema,
} from '@kaamsetu/shared';
import { randomInt } from 'node:crypto';
import { Request } from 'express';
import { z } from 'zod';
import { AuditService } from '../common/audit/audit.service';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireMfa,
  Roles,
} from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { OTP_PROVIDER, OtpProvider } from '../providers/interfaces';
import { ServiceAreaModule } from '../service-area/service-area.module';
import { ServiceAreaService } from '../service-area/service-area.service';

const reviewRecoverySchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

const updateUserStatusSchema = z.object({
  status: z.enum([UserStatus.ACTIVE, UserStatus.SUSPENDED]),
});

const moderateJobSchema = z.object({
  status: z.enum([JobStatus.ACTIVE, JobStatus.PAUSED, JobStatus.CLOSED]),
});

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly serviceAreaService: ServiceAreaService,
    @Inject(OTP_PROVIDER) private readonly otpProvider: OtpProvider,
  ) {}

  async listAuditLogs(page: number, limit: number, entityType?: string) {
    const skip = (page - 1) * limit;
    const where = entityType ? { entityType } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, page, limit, total };
  }

  async listRecoveryRequests(status?: string) {
    return this.prisma.accountRecoveryRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewRecoveryRequest(
    actor: AuthenticatedUser,
    id: string,
    decision: 'APPROVED' | 'REJECTED',
    ip?: string,
  ) {
    const existing = await this.prisma.accountRecoveryRequest.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (existing.status !== 'PENDING') {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Already reviewed',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (decision === 'APPROVED' && existing.userId) {
        await tx.session.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.user.update({
          where: { id: existing.userId },
          data: { mobile: existing.newMobile },
        });
      }

      return tx.accountRecoveryRequest.update({
        where: { id },
        data: {
          status: decision,
          reviewedBy: actor.userId,
          reviewedAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `ACCOUNT_RECOVERY_${decision}`,
      entityType: 'account_recovery_request',
      entityId: id,
      afterSummary: { decision },
      ip,
    });

    return updated;
  }

  /**
   * Issue #9: Support-assisted worker onboarding without ever exposing OTPs or passwords to staff.
   */
  async assistedWorkerRegistration(
    actor: AuthenticatedUser,
    dto: z.infer<typeof assistedWorkerRegistrationSchema>,
    ip?: string,
  ) {
    await this.serviceAreaService.validateYeolaLocation({ villageId: dto.villageId });

    const uniqueSkills = Array.from(new Set(dto.skillCategoryIds));
    if (uniqueSkills.length > 0) {
      const valid = await this.prisma.category.findMany({
        where: { id: { in: uniqueSkills }, isActive: true },
        select: { id: true },
      });
      if (valid.length !== uniqueSkills.length) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Invalid skill category',
        );
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { mobile: dto.mobile } });
      if (!user) {
        user = await tx.user.create({
          data: {
            mobile: dto.mobile,
            role: UserRole.WORKER,
            preferredLanguage: dto.preferredLanguage,
          },
        });
      }

      const profile = await tx.workerProfile.upsert({
        where: { userId: user.id },
        update: {
          displayName: dto.displayName.trim(),
          villageId: dto.villageId,
          isAdultConfirmed: true,
          lastReviewedAt: new Date(),
        },
        create: {
          userId: user.id,
          displayName: dto.displayName.trim(),
          villageId: dto.villageId,
          isAdultConfirmed: true,
          experienceLevel: 'FRESHER',
          availabilityStatus: 'AVAILABLE',
          profileCompletedAt: new Date(),
          lastReviewedAt: new Date(),
        },
      });

      await tx.workerSkill.deleteMany({ where: { workerId: profile.id } });
      if (uniqueSkills.length > 0) {
        await tx.workerSkill.createMany({
          data: uniqueSkills.map((categoryId) => ({ workerId: profile.id, categoryId })),
        });
      }

      return { userId: user.id, workerProfileId: profile.id };
    });

    // Send verification notice directly to worker mobile; NEVER return OTP code to admin
    const confirmationCode = randomInt(100000, 1000000).toString();
    await this.otpProvider.sendOtp({
      mobile: dto.mobile,
      otp: confirmationCode,
      locale: dto.preferredLanguage,
      purpose: OtpPurpose.ASSISTED,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'ASSISTED_WORKER_REGISTRATION',
      entityType: 'worker_profile',
      entityId: result.workerProfileId,
      afterSummary: {
        userId: result.userId,
        mobileMasked: `******${dto.mobile.slice(-4)}`,
      },
      ip,
    });

    return {
      userId: result.userId,
      workerProfileId: result.workerProfileId,
      confirmationDispatched: true,
    };
  }

  async getAnalyticsOverview() {
    const [
      totalUsers,
      totalWorkers,
      totalOwners,
      verifiedBusinesses,
      pendingVerifications,
      activeJobs,
      totalApplications,
      openReports,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: UserRole.WORKER } }),
      this.prisma.user.count({ where: { role: UserRole.BUSINESS_OWNER } }),
      this.prisma.business.count({
        where: { verificationStatus: BusinessVerificationStatus.VERIFIED },
      }),
      this.prisma.business.count({
        where: { verificationStatus: BusinessVerificationStatus.PENDING },
      }),
      this.prisma.job.count({ where: { status: JobStatus.ACTIVE } }),
      this.prisma.application.count(),
      this.prisma.report.count({
        where: { status: { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] } },
      }),
    ]);

    return {
      totalUsers,
      totalWorkers,
      totalOwners,
      verifiedBusinesses,
      pendingVerifications,
      activeJobs,
      totalApplications,
      openReports,
    };
  }

  async listUsers(page: number, limit: number, role?: UserRole) {
    const skip = (page - 1) * limit;
    const where = role ? { role } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          mobile: true,
          role: true,
          status: true,
          preferredLanguage: true,
          mfaEnabled: true,
          createdAt: true,
          workerProfile: { select: { displayName: true } },
          _count: { select: { ownedBusinesses: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((u) => ({
        id: u.id,
        mobileMasked: `******${u.mobile.slice(-4)}`,
        role: u.role,
        status: u.status,
        preferredLanguage: u.preferredLanguage,
        mfaEnabled: u.mfaEnabled,
        createdAt: u.createdAt,
        displayName: u.workerProfile?.displayName ?? null,
        businessCount: u._count.ownedBusinesses,
      })),
      page,
      limit,
      total,
    };
  }

  async updateUserStatus(
    actor: AuthenticatedUser,
    id: string,
    status: UserStatus.ACTIVE | UserStatus.SUSPENDED,
    ip?: string,
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (status === UserStatus.SUSPENDED) {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return tx.user.update({ where: { id }, data: { status } });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `ADMIN_USER_${status}`,
      entityType: 'user',
      entityId: id,
      beforeSummary: { status: existing.status },
      afterSummary: { status: updated.status },
      ip,
    });

    return { id: updated.id, status: updated.status };
  }

  async listBusinesses(page: number, limit: number, status?: BusinessVerificationStatus) {
    const skip = (page - 1) * limit;
    const where = status ? { verificationStatus: status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.business.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          businessType: true,
          verificationStatus: true,
          riskFlags: true,
          createdAt: true,
          _count: { select: { jobs: true, locations: true } },
        },
      }),
      this.prisma.business.count({ where }),
    ]);

    return { items, page, limit, total };
  }

  async listJobs(page: number, limit: number, status?: JobStatus) {
    const skip = (page - 1) * limit;
    const where = status ? { status } : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          title: true,
          status: true,
          workerCount: true,
          acceptedCount: true,
          rateAmount: true,
          paymentUnit: true,
          createdAt: true,
          business: { select: { id: true, name: true } },
          village: { select: { canonicalName: true, marathiName: true } },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    return {
      items: rows.map((j) => ({
        ...j,
        rateAmount: Number(j.rateAmount),
      })),
      page,
      limit,
      total,
    };
  }

  async moderateJobStatus(
    actor: AuthenticatedUser,
    id: string,
    status: JobStatus.ACTIVE | JobStatus.PAUSED | JobStatus.CLOSED,
    ip?: string,
  ) {
    const existing = await this.prisma.job.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.job.update({
      where: { id },
      data: { status },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `ADMIN_JOB_${status}`,
      entityType: 'job',
      entityId: id,
      beforeSummary: { status: existing.status },
      afterSummary: { status: updated.status },
      ip,
    });

    return { id: updated.id, status: updated.status };
  }

  async getAnalyticsCharts() {
    const since = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000);
    since.setUTCHours(0, 0, 0, 0);

    const [recentJobs, recentApps, activeJobsByCat] = await Promise.all([
      this.prisma.job.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      this.prisma.application.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      this.prisma.job.groupBy({
        by: ['categoryId'],
        where: { status: JobStatus.ACTIVE },
        _count: { id: true },
      }),
    ]);

    const days: Array<{ date: string; jobs: number; applications: number }> = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date(since.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      days.push({
        date: key,
        jobs: recentJobs.filter((j) => j.createdAt.toISOString().slice(0, 10) === key).length,
        applications: recentApps.filter((a) => a.createdAt.toISOString().slice(0, 10) === key)
          .length,
      });
    }

    const catIds = activeJobsByCat.map((c) => c.categoryId);
    const categories =
      catIds.length > 0
        ? await this.prisma.category.findMany({
            where: { id: { in: catIds } },
            include: { translations: true },
          })
        : [];

    const categoryBreakdown = activeJobsByCat.map((row) => {
      const cat = categories.find((c) => c.id === row.categoryId);
      return {
        categoryId: row.categoryId,
        slug: cat?.slug ?? 'unknown',
        translations:
          cat?.translations.map((tr) => ({ locale: tr.locale, displayName: tr.displayName })) ?? [],
        activeJobs: row._count.id,
      };
    });

    return { dailyActivity: days, categoryBreakdown };
  }

  async listAdminVillages(query?: string) {
    const q = query?.trim();
    return this.prisma.village.findMany({
      where: {
        serviceArea: { code: 'YEOLA_TALUKA', isActive: true },
        ...(q
          ? {
              OR: [
                { canonicalName: { contains: q, mode: 'insensitive' } },
                { marathiName: { contains: q, mode: 'insensitive' } },
                { hindiName: { contains: q, mode: 'insensitive' } },
                { pincode: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { canonicalName: 'asc' },
    });
  }

  async createVillage(
    actor: AuthenticatedUser,
    dto: z.infer<typeof adminCreateVillageSchema>,
    ip?: string,
  ) {
    const area = await this.prisma.serviceArea.findFirst({
      where: { code: 'YEOLA_TALUKA', isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!area) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Active Yeola Taluka service area not configured',
      );
    }

    const created = await this.prisma.village.create({
      data: {
        serviceAreaId: area.id,
        canonicalName: dto.canonicalName.trim(),
        marathiName: dto.marathiName?.trim() || null,
        hindiName: dto.hindiName?.trim() || null,
        pincode: dto.pincode ?? null,
        aliases: dto.aliases,
        isPlaceholder: dto.isPlaceholder,
        isActive: true,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'ADMIN_VILLAGE_CREATED',
      entityType: 'village',
      entityId: created.id,
      afterSummary: {
        canonicalName: created.canonicalName,
        isPlaceholder: created.isPlaceholder,
      },
      ip,
    });

    return created;
  }

  async updateVillage(
    actor: AuthenticatedUser,
    id: string,
    dto: z.infer<typeof adminUpdateVillageSchema>,
    ip?: string,
  ) {
    const existing = await this.prisma.village.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Village not found',
      );
    }

    const updated = await this.prisma.village.update({
      where: { id },
      data: {
        ...(dto.canonicalName !== undefined ? { canonicalName: dto.canonicalName.trim() } : {}),
        ...(dto.marathiName !== undefined ? { marathiName: dto.marathiName?.trim() || null } : {}),
        ...(dto.hindiName !== undefined ? { hindiName: dto.hindiName?.trim() || null } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode ?? null } : {}),
        ...(dto.aliases !== undefined ? { aliases: dto.aliases } : {}),
        ...(dto.isPlaceholder !== undefined ? { isPlaceholder: dto.isPlaceholder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'ADMIN_VILLAGE_UPDATED',
      entityType: 'village',
      entityId: id,
      beforeSummary: {
        canonicalName: existing.canonicalName,
        isActive: existing.isActive,
      },
      afterSummary: {
        canonicalName: updated.canonicalName,
        isActive: updated.isActive,
      },
      ip,
    });

    return updated;
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@RequireMfa()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('analytics/overview')
  getAnalyticsOverview() {
    return this.adminService.getAnalyticsOverview();
  }

  @Get('analytics/charts')
  getAnalyticsCharts() {
    return this.adminService.getAnalyticsCharts();
  }

  @Get('users')
  listUsers(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: { page: number; limit: number },
    @Query('role') role?: UserRole,
  ) {
    return this.adminService.listUsers(query.page, query.limit, role);
  }

  @Patch('users/:id/status')
  updateUserStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUserStatusSchema))
    body: { status: UserStatus.ACTIVE | UserStatus.SUSPENDED },
    @Req() req: Request,
  ) {
    return this.adminService.updateUserStatus(user, id, body.status, req.ip);
  }

  @Get('businesses')
  listBusinesses(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: { page: number; limit: number },
    @Query('status') status?: BusinessVerificationStatus,
  ) {
    return this.adminService.listBusinesses(query.page, query.limit, status);
  }

  @Get('jobs')
  listJobs(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: { page: number; limit: number },
    @Query('status') status?: JobStatus,
  ) {
    return this.adminService.listJobs(query.page, query.limit, status);
  }

  @Patch('jobs/:id/status')
  moderateJobStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(moderateJobSchema))
    body: { status: JobStatus.ACTIVE | JobStatus.PAUSED | JobStatus.CLOSED },
    @Req() req: Request,
  ) {
    return this.adminService.moderateJobStatus(user, id, body.status, req.ip);
  }

  @Get('audit-logs')
  listAuditLogs(
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: { page: number; limit: number },
    @Query('entityType') entityType?: string,
  ) {
    return this.adminService.listAuditLogs(query.page, query.limit, entityType);
  }

  @Get('villages')
  listVillages(@Query('q') q?: string) {
    return this.adminService.listAdminVillages(q);
  }

  @Post('villages')
  createVillage(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(adminCreateVillageSchema))
    body: z.infer<typeof adminCreateVillageSchema>,
    @Req() req: Request,
  ) {
    return this.adminService.createVillage(user, body, req.ip);
  }

  @Patch('villages/:id')
  updateVillage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateVillageSchema))
    body: z.infer<typeof adminUpdateVillageSchema>,
    @Req() req: Request,
  ) {
    return this.adminService.updateVillage(user, id, body, req.ip);
  }

  @Get('recovery-requests')
  listRecoveryRequests(@Query('status') status?: string) {
    return this.adminService.listRecoveryRequests(status);
  }

  @Patch('recovery-requests/:id')
  reviewRecoveryRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewRecoverySchema)) body: { decision: 'APPROVED' | 'REJECTED' },
    @Req() req: Request,
  ) {
    return this.adminService.reviewRecoveryRequest(user, id, body.decision, req.ip);
  }

  @Post('workers/assisted-registration')
  assistedRegistration(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(assistedWorkerRegistrationSchema))
    body: z.infer<typeof assistedWorkerRegistrationSchema>,
    @Req() req: Request,
  ) {
    return this.adminService.assistedWorkerRegistration(user, body, req.ip);
  }
}

@Module({
  imports: [ServiceAreaModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
