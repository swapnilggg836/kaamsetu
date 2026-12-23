import { Body, Controller, Get, Injectable, Module, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  UserStatus,
  accountDeletionRequestSchema,
  resolveLocale,
  updateMeSchema,
} from '@kaamsetu/shared';
import { Request } from 'express';
import { z } from 'zod';
import { AuditService } from '../common/audit/audit.service';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getMe(userId: string, mfaVerified = false) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        workerProfile: {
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
            skills: { select: { categoryId: true } },
          },
        },
        ownedBusinesses: {
          select: { id: true, name: true, verificationStatus: true },
        },
      },
    });

    return {
      id: user.id,
      mobileMasked: `******${user.mobile.slice(-4)}`,
      role: user.role,
      status: user.status,
      preferredLanguage: user.preferredLanguage,
      mfaEnabled: user.mfaEnabled,
      mfaVerified,
      workerProfile: user.workerProfile,
      ownedBusinesses: user.ownedBusinesses,
      createdAt: user.createdAt,
    };
  }

  async updateMe(userId: string, body: { preferredLanguage?: string }) {
    const data: { preferredLanguage?: string } = {};
    if (body.preferredLanguage) {
      data.preferredLanguage = resolveLocale(body.preferredLanguage);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
    });

    return {
      id: updated.id,
      preferredLanguage: updated.preferredLanguage,
      role: updated.role,
    };
  }

  /**
   * Issue #117: Account deletion request marks status DELETION_REQUESTED, revokes sessions, and audits.
   */
  async requestAccountDeletion(actor: AuthenticatedUser, reason?: string, ip?: string) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: actor.userId },
        data: { status: UserStatus.DELETION_REQUESTED },
      }),
      this.prisma.session.updateMany({
        where: { userId: actor.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    await this.auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: 'USER_DELETION_REQUESTED',
      entityType: 'user',
      entityId: actor.userId,
      afterSummary: { status: UserStatus.DELETION_REQUESTED, reason: reason ?? null },
      ip,
    });

    return { status: UserStatus.DELETION_REQUESTED };
  }
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMe(user.userId, user.mfaVerified);
  }

  @Patch()
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateMeSchema)) body: { preferredLanguage?: string },
  ) {
    return this.usersService.updateMe(user.userId, body);
  }

  @Post('deletion-request')
  requestDeletion(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(accountDeletionRequestSchema))
    body: z.infer<typeof accountDeletionRequestSchema>,
    @Req() req: Request,
  ) {
    return this.usersService.requestAccountDeletion(user, body.reason, req.ip);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
