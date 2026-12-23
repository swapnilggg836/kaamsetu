import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ApplicationDecisionDto,
  ApplicationStatus,
  ApplyJobDto,
  BusinessVerificationStatus,
  ErrorCode,
  JobStatus,
} from '@kaamsetu/shared';
import { Prisma } from '@prisma/client';
import { BusinessesService } from '../businesses/businesses.service';
import { AuditService } from '../common/audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly businessesService: BusinessesService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  async applyToJob(actor: AuthenticatedUser, jobId: string, dto: ApplyJobDto, ip?: string) {
    const worker = await this.prisma.workerProfile.findUnique({
      where: { userId: actor.userId },
      include: {
        village: { select: { canonicalName: true, marathiName: true } },
      },
    });
    if (!worker) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Complete worker profile before applying',
      );
    }

    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: {
        business: { select: { id: true, ownerUserId: true, name: true, verificationStatus: true } },
      },
    });
    if (!job) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
    }

    // Issue #64: Check existing application first and return existing state (unique job_id + worker_id)
    const existing = await this.prisma.application.findUnique({
      where: {
        jobId_workerId: { jobId, workerId: worker.id },
      },
    });
    if (existing) {
      return { alreadyApplied: true, application: existing };
    }

    // Issue #70: Reject closed, paused, expired, or unverified-business jobs
    const isExpired = job.deadlineAt !== null && job.deadlineAt <= new Date();
    if (
      job.status !== JobStatus.ACTIVE ||
      isExpired ||
      job.business.verificationStatus !== BusinessVerificationStatus.VERIFIED
    ) {
      throw new AppException(
        ErrorCode.JOB_NOT_ACCEPTING_APPLICATIONS,
        HttpStatus.BAD_REQUEST,
        'Job is not accepting applications',
      );
    }

    let created;
    try {
      created = await this.prisma.application.create({
        data: {
          jobId,
          workerId: worker.id,
          jobVersionApplied: job.version,
          status: ApplicationStatus.PENDING,
          workerContactConsent: dto.workerContactConsent,
          ownerContactConsent: false,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const dup = await this.prisma.application.findUniqueOrThrow({
          where: { jobId_workerId: { jobId, workerId: worker.id } },
        });
        return { alreadyApplied: true, application: dup };
      }
      throw err;
    }

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'APPLICATION_SUBMITTED',
      entityType: 'application',
      entityId: created.id,
      afterSummary: { jobId, workerId: worker.id, status: created.status },
      ip,
    });

    // Notify business owner without leaking private worker contact data
    await this.notificationsService
      .notifyEvent({
        recipientUserId: job.business.ownerUserId,
        eventId: `APPLICATION_RECEIVED:${created.id}`,
        type: 'APPLICATION_RECEIVED',
        payload: {
          applicationId: created.id,
          jobId: job.id,
          jobTitle: job.title,
          applicantName: worker.displayName,
          applicantLocality: worker.village?.marathiName ?? worker.village?.canonicalName ?? null,
        },
      })
      .catch(() => undefined);

    return { alreadyApplied: false, application: created };
  }

  async listMyApplications(actor: AuthenticatedUser) {
    const worker = await this.prisma.workerProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!worker) {
      return [];
    }

    const apps = await this.prisma.application.findMany({
      where: { workerId: worker.id },
      orderBy: { createdAt: 'desc' },
      include: {
        job: {
          select: {
            id: true,
            title: true,
            rateAmount: true,
            paymentUnit: true,
            paymentType: true,
            status: true,
            business: { select: { id: true, name: true } },
            village: { select: { canonicalName: true, marathiName: true } },
            category: { select: { iconKey: true } },
          },
        },
      },
    });

    return apps.map((a) => ({
      id: a.id,
      jobId: a.jobId,
      status: a.status,
      jobVersionApplied: a.jobVersionApplied,
      workerContactConsent: a.workerContactConsent,
      ownerContactConsent: a.ownerContactConsent,
      decisionReasonCode: a.decisionReasonCode,
      decisionNotePublic: a.decisionNotePublic,
      contactUnlocked: a.status === ApplicationStatus.ACCEPTED,
      createdAt: a.createdAt,
      decidedAt: a.decidedAt,
      withdrawnAt: a.withdrawnAt,
      job: {
        ...a.job,
        rateAmount: Number(a.job.rateAmount),
      },
    }));
  }

  async listBusinessApplications(
    actor: AuthenticatedUser,
    businessId: string,
    query: {
      jobId?: string;
      status?: string;
      sort: 'newest' | 'oldest';
      page: number;
      limit: number;
    },
  ) {
    await this.businessesService.assertBusinessAccess(businessId, actor);

    const where: Prisma.ApplicationWhereInput = {
      job: { businessId },
      ...(query.jobId ? { jobId: query.jobId } : {}),
      ...(query.status ? { status: query.status as ApplicationStatus } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.application.findMany({
        where,
        orderBy: { createdAt: query.sort === 'oldest' ? 'asc' : 'desc' },
        skip,
        take: query.limit,
        include: {
          job: {
            select: { id: true, title: true, workerCount: true, acceptedCount: true },
          },
          worker: {
            select: {
              id: true,
              displayName: true,
              experienceLevel: true,
              availabilityStatus: true,
              village: { select: { id: true, canonicalName: true, marathiName: true } },
              skills: {
                select: {
                  category: { select: { id: true, slug: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.application.count({ where }),
    ]);

    const nowMs = Date.now();
    return {
      // Minimize worker PII: never include raw mobile or private address here
      items: items.map((a) => ({
        id: a.id,
        jobId: a.jobId,
        status: a.status,
        createdAt: a.createdAt,
        decidedAt: a.decidedAt,
        pendingDurationHours:
          a.status === ApplicationStatus.PENDING
            ? Math.max(0, Math.floor((nowMs - a.createdAt.getTime()) / 3_600_000))
            : 0,
        contactUnlocked: a.status === ApplicationStatus.ACCEPTED,
        job: a.job,
        worker: a.worker,
      })),
      page: query.page,
      limit: query.limit,
      total,
    };
  }

  /**
   * Transaction-safe decision handler using SELECT ... FOR UPDATE on jobs to prevent overbooking.
   */
  async decideApplication(
    actor: AuthenticatedUser,
    applicationId: string,
    dto: ApplicationDecisionDto,
    ip?: string,
  ) {
    const existingApp = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: { select: { id: true, businessId: true, title: true } },
        worker: { select: { id: true, userId: true } },
      },
    });
    if (!existingApp) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Application not found',
      );
    }

    await this.businessesService.assertBusinessAccess(existingApp.job.businessId, actor);

    const updated = await this.prisma.$transaction(async (tx) => {
      const lockedJobs = await tx.$queryRaw<
        Array<{ id: string; workerCount: number; acceptedCount: number; status: string }>
      >(
        Prisma.sql`SELECT id, worker_count AS "workerCount", accepted_count AS "acceptedCount", status::text FROM jobs WHERE id = ${existingApp.jobId}::uuid FOR UPDATE`,
      );
      const lockedJob = lockedJobs[0];
      if (!lockedJob) {
        throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
      }

      const app = await tx.application.findUniqueOrThrow({ where: { id: applicationId } });
      const now = new Date();

      if (dto.decision === 'ACCEPT') {
        if (app.status === ApplicationStatus.ACCEPTED) {
          return app;
        }
        if (app.status !== ApplicationStatus.PENDING) {
          throw new AppException(
            ErrorCode.VALIDATION_ERROR,
            HttpStatus.BAD_REQUEST,
            'Only pending applications can be accepted',
          );
        }
        if (lockedJob.status !== JobStatus.ACTIVE) {
          throw new AppException(
            ErrorCode.JOB_NOT_ACCEPTING_APPLICATIONS,
            HttpStatus.BAD_REQUEST,
            'Job is not active',
          );
        }
        if (lockedJob.acceptedCount >= lockedJob.workerCount) {
          throw new AppException(
            ErrorCode.CAPACITY_EXCEEDED,
            HttpStatus.CONFLICT,
            'Job worker capacity is already full',
          );
        }

        await tx.job.update({
          where: { id: lockedJob.id },
          data: { acceptedCount: lockedJob.acceptedCount + 1 },
        });

        return tx.application.update({
          where: { id: app.id },
          data: {
            status: ApplicationStatus.ACCEPTED,
            ownerContactConsent: dto.ownerContactConsent,
            decisionReasonCode: dto.reasonCode ?? null,
            decisionNotePublic: dto.publicNote?.trim() ?? null,
            decidedBy: actor.userId,
            decidedAt: now,
          },
        });
      }

      if (dto.decision === 'REJECT') {
        if (app.status !== ApplicationStatus.PENDING) {
          throw new AppException(
            ErrorCode.VALIDATION_ERROR,
            HttpStatus.BAD_REQUEST,
            'Only pending applications can be rejected',
          );
        }
        return tx.application.update({
          where: { id: app.id },
          data: {
            status: ApplicationStatus.REJECTED,
            decisionReasonCode: dto.reasonCode ?? null,
            decisionNotePublic: dto.publicNote?.trim() ?? null,
            decidedBy: actor.userId,
            decidedAt: now,
          },
        });
      }

      // CANCEL_ACCEPTANCE (Issue #73)
      if (app.status !== ApplicationStatus.ACCEPTED) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Only accepted applications can have acceptance cancelled',
        );
      }

      await tx.job.update({
        where: { id: lockedJob.id },
        data: { acceptedCount: Math.max(0, lockedJob.acceptedCount - 1) },
      });

      return tx.application.update({
        where: { id: app.id },
        data: {
          status: ApplicationStatus.REJECTED,
          decisionReasonCode: dto.reasonCode ?? 'OWNER_CANCELLED_ACCEPTANCE',
          decisionNotePublic: dto.publicNote?.trim() ?? null,
          decidedBy: actor.userId,
          decidedAt: now,
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `APPLICATION_DECISION_${dto.decision}`,
      entityType: 'application',
      entityId: applicationId,
      beforeSummary: { status: existingApp.status },
      afterSummary: { status: updated.status, reasonCode: updated.decisionReasonCode },
      ip,
    });

    await this.notificationsService
      .notifyEvent({
        recipientUserId: existingApp.worker.userId,
        eventId: `APPLICATION_DECISION:${applicationId}:${dto.decision}:${updated.updatedAt.getTime()}`,
        type: `APPLICATION_${updated.status}`,
        payload: {
          applicationId,
          jobId: existingApp.jobId,
          jobTitle: existingApp.job.title,
          status: updated.status,
          decisionNotePublic: updated.decisionNotePublic,
        },
      })
      .catch(() => undefined);

    return updated;
  }

  async withdrawApplication(actor: AuthenticatedUser, applicationId: string, ip?: string) {
    const app = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        worker: { select: { userId: true } },
        job: { select: { id: true, title: true, business: { select: { ownerUserId: true } } } },
      },
    });

    if (!app) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Application not found',
      );
    }
    if (app.worker.userId !== actor.userId) {
      throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN);
    }
    if (app.status === ApplicationStatus.WITHDRAWN || app.status === ApplicationStatus.REJECTED) {
      return app;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (app.status === ApplicationStatus.ACCEPTED) {
        const lockedJobs = await tx.$queryRaw<Array<{ id: string; acceptedCount: number }>>(
          Prisma.sql`SELECT id, accepted_count AS "acceptedCount" FROM jobs WHERE id = ${app.jobId}::uuid FOR UPDATE`,
        );
        if (lockedJobs[0]) {
          await tx.job.update({
            where: { id: app.jobId },
            data: { acceptedCount: Math.max(0, lockedJobs[0].acceptedCount - 1) },
          });
        }
      }

      return tx.application.update({
        where: { id: applicationId },
        data: { status: ApplicationStatus.WITHDRAWN, withdrawnAt: new Date() },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'APPLICATION_WITHDRAWN',
      entityType: 'application',
      entityId: applicationId,
      beforeSummary: { status: app.status },
      afterSummary: { status: updated.status },
      ip,
    });

    await this.notificationsService
      .notifyEvent({
        recipientUserId: app.job.business.ownerUserId,
        eventId: `APPLICATION_WITHDRAWN:${applicationId}`,
        type: 'APPLICATION_WITHDRAWN',
        payload: { applicationId, jobId: app.jobId, jobTitle: app.job.title },
      })
      .catch(() => undefined);

    return updated;
  }

  /**
   * Issue #69: Support/Admin correction for accidental rejection with capacity check & audit log.
   */
  async adminCorrectApplication(
    actor: AuthenticatedUser,
    applicationId: string,
    dto: { targetStatus: 'PENDING' | 'ACCEPTED'; reason: string },
    ip?: string,
  ) {
    const existing = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: { worker: { select: { userId: true } } },
    });
    if (!existing) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.targetStatus === 'ACCEPTED' && existing.status !== ApplicationStatus.ACCEPTED) {
        const lockedJobs = await tx.$queryRaw<
          Array<{ id: string; workerCount: number; acceptedCount: number }>
        >(
          Prisma.sql`SELECT id, worker_count AS "workerCount", accepted_count AS "acceptedCount" FROM jobs WHERE id = ${existing.jobId}::uuid FOR UPDATE`,
        );
        const job = lockedJobs[0];
        if (!job || job.acceptedCount >= job.workerCount) {
          throw new AppException(ErrorCode.CAPACITY_EXCEEDED, HttpStatus.CONFLICT);
        }
        await tx.job.update({
          where: { id: job.id },
          data: { acceptedCount: job.acceptedCount + 1 },
        });
      }

      return tx.application.update({
        where: { id: applicationId },
        data: {
          status: dto.targetStatus as ApplicationStatus,
          decidedBy: actor.userId,
          decidedAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'ADMIN_APPLICATION_CORRECTION',
      entityType: 'application',
      entityId: applicationId,
      beforeSummary: { status: existing.status },
      afterSummary: { status: updated.status, reason: dto.reason },
      ip,
    });

    return updated;
  }

  /**
   * Issue #75-#78, #82: Consent-gated contact reveal only after acceptance and no mutual block.
   */
  async getApprovedContact(actor: AuthenticatedUser, applicationId: string) {
    const app = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        worker: {
          include: { user: { select: { id: true, mobile: true } } },
        },
        job: {
          include: {
            business: {
              include: { owner: { select: { id: true, mobile: true } } },
            },
          },
        },
      },
    });

    if (!app) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Application not found',
      );
    }

    const isWorker = app.worker.userId === actor.userId;
    let isOwnerOrStaff = false;
    if (!isWorker) {
      await this.businessesService.assertBusinessAccess(app.job.businessId, actor);
      isOwnerOrStaff = true;
    }

    if (app.status !== ApplicationStatus.ACCEPTED) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Contact details are revealed only after acceptance',
      );
    }

    const blockExists = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerUserId: app.worker.userId, blockedUserId: app.job.business.ownerUserId },
          { blockerUserId: app.job.business.ownerUserId, blockedUserId: app.worker.userId },
        ],
      },
    });
    if (blockExists) {
      throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, 'Contact blocked by user');
    }

    if (isWorker) {
      if (!app.ownerContactConsent) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          HttpStatus.FORBIDDEN,
          'Business has not consented to share direct contact',
        );
      }
      const phone = app.job.business.contactPhone ?? app.job.business.owner.mobile;
      const whatsapp = app.job.business.contactWhatsapp ?? phone;
      const allowPhone = app.job.contactModes.includes('PHONE');
      const allowWhatsapp = app.job.contactModes.includes('WHATSAPP');
      const digitsOnly = whatsapp.replace(/\D/g, '');

      return {
        targetRole: 'BUSINESS',
        displayName: app.job.business.name,
        phone: allowPhone ? phone : null,
        telUri: allowPhone ? `tel:${phone}` : null,
        whatsappUri: allowWhatsapp ? `https://wa.me/${digitsOnly}` : null,
        copyNumber: allowPhone || allowWhatsapp ? phone : null,
      };
    }

    if (isOwnerOrStaff) {
      const workerConsented =
        app.workerContactConsent || app.worker.sharePhoneConsent || app.worker.shareWhatsappConsent;
      if (!workerConsented) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          HttpStatus.FORBIDDEN,
          'Worker has not consented to share direct phone/WhatsApp',
        );
      }
      const phone = app.worker.user.mobile;
      const digitsOnly = phone.replace(/\D/g, '');
      return {
        targetRole: 'WORKER',
        displayName: app.worker.displayName,
        phone,
        telUri: `tel:${phone}`,
        whatsappUri: `https://wa.me/${digitsOnly}`,
        copyNumber: phone,
      };
    }

    throw new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN);
  }

  async blockUser(actor: AuthenticatedUser, targetUserId: string, reason?: string) {
    if (actor.userId === targetUserId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Cannot block self',
      );
    }
    return this.prisma.userBlock.upsert({
      where: {
        blockerUserId_blockedUserId: { blockerUserId: actor.userId, blockedUserId: targetUserId },
      },
      update: { reason: reason?.trim() ?? null },
      create: {
        blockerUserId: actor.userId,
        blockedUserId: targetUserId,
        reason: reason?.trim() ?? null,
      },
    });
  }

  async unblockUser(actor: AuthenticatedUser, targetUserId: string) {
    await this.prisma.userBlock.deleteMany({
      where: { blockerUserId: actor.userId, blockedUserId: targetUserId },
    });
    return { unblocked: true };
  }
}
