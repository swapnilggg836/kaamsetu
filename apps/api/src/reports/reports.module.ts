import {
  Body,
  Controller,
  Get,
  HttpStatus,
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
  CreateReportDto,
  ErrorCode,
  ReportStatus,
  createReportSchema,
  listReportsQuerySchema,
  updateReportAdminSchema,
} from '@kaamsetu/shared';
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
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const SLA_HOURS_BY_SEVERITY: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 72,
};

const SEVERITY_WEIGHT: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  async createReport(actor: AuthenticatedUser, dto: CreateReportDto, ip?: string) {
    const slaHours = SLA_HOURS_BY_SEVERITY[dto.severity] ?? 24;
    const slaDueAt = new Date(Date.now() + slaHours * 3_600_000);

    const created = await this.prisma.report.create({
      data: {
        reporterUserId: actor.userId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        category: dto.category.trim(),
        severity: dto.severity,
        description: dto.description.trim(),
        evidenceKeys: dto.evidenceKeys,
        status: ReportStatus.OPEN,
        slaDueAt,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'REPORT_CREATED',
      entityType: 'report',
      entityId: created.id,
      afterSummary: {
        targetType: created.targetType,
        targetId: created.targetId,
        severity: created.severity,
      },
      ip,
    });

    return created;
  }

  async listMyReports(actor: AuthenticatedUser) {
    const reports = await this.prisma.report.findMany({
      where: { reporterUserId: actor.userId },
      orderBy: { createdAt: 'desc' },
    });

    // Exclude confidential internal moderation assignments/notes
    return reports.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetId: r.targetId,
      category: r.category,
      severity: r.severity,
      status: r.status,
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt,
    }));
  }

  async listAdminReports(query: {
    status?: ReportStatus;
    severity?: string;
    page: number;
    limit: number;
  }) {
    const skip = (query.page - 1) * query.limit;
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.severity ? { severity: query.severity } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where,
        orderBy: [{ slaDueAt: 'asc' }, { createdAt: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.report.count({ where }),
    ]);

    const prioritized = [...items].sort((a, b) => {
      const sw = (SEVERITY_WEIGHT[b.severity] ?? 0) - (SEVERITY_WEIGHT[a.severity] ?? 0);
      if (sw !== 0) return sw;
      return (a.slaDueAt?.getTime() ?? 0) - (b.slaDueAt?.getTime() ?? 0);
    });

    return { items: prioritized, page: query.page, limit: query.limit, total };
  }

  async updateReportAdmin(
    actor: AuthenticatedUser,
    reportId: string,
    dto: z.infer<typeof updateReportAdminSchema>,
    ip?: string,
  ) {
    const existing = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!existing) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Report not found',
      );
    }

    const resolvedAt =
      dto.status === ReportStatus.RESOLVED || dto.status === ReportStatus.DISMISSED
        ? new Date()
        : existing.resolvedAt;

    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        ...(dto.assignedAdminId !== undefined ? { assignedAdminId: dto.assignedAdminId } : {}),
        ...(dto.resolutionNote !== undefined ? { resolutionNote: dto.resolutionNote.trim() } : {}),
        resolvedAt,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: `REPORT_ADMIN_${dto.status}`,
      entityType: 'report',
      entityId: reportId,
      beforeSummary: { status: existing.status },
      afterSummary: { status: updated.status, assignedAdminId: updated.assignedAdminId },
      ip,
    });

    // Notify reporter without disclosing confidential moderation notes
    await this.notificationsService
      .notifyEvent({
        recipientUserId: existing.reporterUserId,
        eventId: `REPORT_STATUS:${reportId}:${dto.status}`,
        type: 'COMPLAINT_STATUS_CHANGED',
        payload: {
          reportId,
          status: updated.status,
          category: existing.category,
        },
      })
      .catch(() => undefined);

    return updated;
  }
}

@ApiTags('reports')
@ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post('reports')
  createReport(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportDto,
    @Req() req: Request,
  ) {
    return this.reportsService.createReport(user, body, req.ip);
  }

  @Get('me/reports')
  listMyReports(@CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.listMyReports(user);
  }

  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Get('admin/reports')
  listAdminReports(
    @Query(new ZodValidationPipe(listReportsQuerySchema))
    query: z.infer<typeof listReportsQuerySchema>,
  ) {
    return this.reportsService.listAdminReports(query);
  }

  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Patch('admin/reports/:id')
  updateReportAdmin(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateReportAdminSchema))
    body: z.infer<typeof updateReportAdminSchema>,
    @Req() req: Request,
  ) {
    return this.reportsService.updateReportAdmin(user, id, body, req.ip);
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
