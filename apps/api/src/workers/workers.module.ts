import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  BusinessVerificationStatus,
  ErrorCode,
  JobStatus,
  UpsertWorkerProfileDto,
  UserRole,
  resolveLocale,
  uploadUrlRequestSchema,
  upsertWorkerProfileSchema,
} from '@kaamsetu/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AuthenticatedUser, CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { AppException } from '../common/errors/app.exception';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../providers/interfaces';
import { ServiceAreaModule } from '../service-area/service-area.module';
import { ServiceAreaService } from '../service-area/service-area.service';

@Injectable()
export class WorkersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceAreaService: ServiceAreaService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: StorageProvider,
  ) {}

  async getMyProfile(userId: string) {
    const profile = await this.prisma.workerProfile.findUnique({
      where: { userId },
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
        skills: {
          include: {
            category: {
              select: { id: true, slug: true, iconKey: true, isActive: true },
            },
          },
        },
      },
    });

    if (!profile) {
      return null;
    }

    return {
      id: profile.id,
      displayName: profile.displayName,
      villageId: profile.villageId,
      village: profile.village,
      experienceLevel: profile.experienceLevel,
      availabilityStatus: profile.availabilityStatus,
      photoKey: profile.photoKey,
      isAdultConfirmed: profile.isAdultConfirmed,
      sharePhoneConsent: profile.sharePhoneConsent,
      shareWhatsappConsent: profile.shareWhatsappConsent,
      skillCategoryIds: profile.skills.map((s) => s.categoryId),
      skills: profile.skills.map((s) => s.category),
      profileCompletedAt: profile.profileCompletedAt,
      lastReviewedAt: profile.lastReviewedAt,
    };
  }

  async upsertMyProfile(userId: string, dto: UpsertWorkerProfileDto) {
    await this.serviceAreaService.validateYeolaLocation({ villageId: dto.villageId });

    const uniqueSkills = Array.from(new Set(dto.skillCategoryIds));
    if (uniqueSkills.length > 0) {
      const validCats = await this.prisma.category.findMany({
        where: { id: { in: uniqueSkills }, isActive: true },
        select: { id: true },
      });
      if (validCats.length !== uniqueSkills.length) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'One or more selected skills are invalid or inactive',
        );
      }
    }

    const now = new Date();
    const profile = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.workerProfile.upsert({
        where: { userId },
        update: {
          displayName: dto.displayName.trim(),
          villageId: dto.villageId,
          experienceLevel: dto.experienceLevel,
          availabilityStatus: dto.availabilityStatus,
          ...(dto.photoKey !== undefined ? { photoKey: dto.photoKey } : {}),
          isAdultConfirmed: dto.isAdultConfirmed,
          sharePhoneConsent: dto.sharePhoneConsent,
          shareWhatsappConsent: dto.shareWhatsappConsent,
          lastReviewedAt: now,
        },
        create: {
          userId,
          displayName: dto.displayName.trim(),
          villageId: dto.villageId,
          experienceLevel: dto.experienceLevel,
          availabilityStatus: dto.availabilityStatus,
          photoKey: dto.photoKey ?? null,
          isAdultConfirmed: dto.isAdultConfirmed,
          sharePhoneConsent: dto.sharePhoneConsent,
          shareWhatsappConsent: dto.shareWhatsappConsent,
          profileCompletedAt: now,
          lastReviewedAt: now,
        },
      });

      await tx.workerSkill.deleteMany({ where: { workerId: saved.id } });
      if (uniqueSkills.length > 0) {
        await tx.workerSkill.createMany({
          data: uniqueSkills.map((categoryId) => ({
            workerId: saved.id,
            categoryId,
          })),
        });
      }

      return saved;
    });

    return this.getMyProfile(profile.userId);
  }

  async createPhotoUploadUrl(userId: string, dto: z.infer<typeof uploadUrlRequestSchema>) {
    const ext =
      dto.contentType === 'image/png' ? 'png' : dto.contentType === 'image/webp' ? 'webp' : 'jpg';
    const key = `workers/${userId}/avatar-${randomUUID()}.${ext}`;
    return this.storageProvider.createSignedUploadUrl({
      key,
      contentType: dto.contentType,
      maxBytes: dto.sizeBytes,
    });
  }

  async listSavedJobs(userId: string, localeInput?: string) {
    const locale = resolveLocale(localeInput);
    const saved = await this.prisma.savedJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        job: {
          include: {
            business: { select: { name: true, verificationStatus: true } },
            village: {
              select: { canonicalName: true, marathiName: true, hindiName: true },
            },
            category: { include: { translations: true } },
          },
        },
      },
    });

    return saved
      .filter(
        (row) =>
          row.job.status === JobStatus.ACTIVE &&
          row.job.business.verificationStatus === BusinessVerificationStatus.VERIFIED,
      )
      .map((row) => {
        const j = row.job;
        const categoryDisplayName =
          j.category.translations.find((tr) => tr.locale === locale)?.displayName ??
          j.category.translations.find((tr) => tr.locale === 'mr')?.displayName ??
          j.category.translations[0]?.displayName ??
          null;

        return {
          id: j.id,
          savedAt: row.createdAt,
          title: j.title,
          workerCount: j.workerCount,
          acceptedCount: j.acceptedCount,
          remainingSlots: Math.max(0, j.workerCount - j.acceptedCount),
          paymentType: j.paymentType,
          rateAmount: Number(j.rateAmount),
          paymentUnit: j.paymentUnit,
          workMode: j.workMode,
          publishedAt: j.publishedAt,
          deadlineAt: j.deadlineAt,
          businessName: j.business.name,
          businessVerificationStatus: j.business.verificationStatus,
          villageCanonicalName: j.village.canonicalName,
          villageMarathiName: j.village.marathiName,
          villageHindiName: j.village.hindiName,
          categoryDisplayName,
          categoryIconKey: j.category.iconKey,
        };
      });
  }

  async saveJob(userId: string, jobId: string) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });
    if (!job) {
      throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, 'Job not found');
    }

    await this.prisma.savedJob.upsert({
      where: { userId_jobId: { userId, jobId } },
      update: {},
      create: { userId, jobId },
    });

    return { saved: true, jobId };
  }

  async unsaveJob(userId: string, jobId: string) {
    await this.prisma.savedJob.deleteMany({
      where: { userId, jobId },
    });
    return { saved: false, jobId };
  }
}

@ApiTags('workers')
@ApiBearerAuth()
@Roles(UserRole.WORKER)
@Controller('me')
export class WorkersController {
  constructor(private readonly workersService: WorkersService) {}

  @Get('worker-profile')
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.workersService.getMyProfile(user.userId);
  }

  @Put('worker-profile')
  upsertMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(upsertWorkerProfileSchema)) body: UpsertWorkerProfileDto,
  ) {
    return this.workersService.upsertMyProfile(user.userId, body);
  }

  @Post('photo/upload-url')
  createPhotoUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(uploadUrlRequestSchema))
    body: z.infer<typeof uploadUrlRequestSchema>,
  ) {
    return this.workersService.createPhotoUploadUrl(user.userId, body);
  }

  @Get('saved-jobs')
  listSavedJobs(@CurrentUser() user: AuthenticatedUser, @Query('locale') locale?: string) {
    return this.workersService.listSavedJobs(user.userId, locale);
  }

  @Post('saved-jobs/:jobId')
  @HttpCode(HttpStatus.OK)
  saveJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.workersService.saveJob(user.userId, jobId);
  }

  @Delete('saved-jobs/:jobId')
  @HttpCode(HttpStatus.OK)
  unsaveJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.workersService.unsaveJob(user.userId, jobId);
  }
}

@Module({
  imports: [ServiceAreaModule],
  controllers: [WorkersController],
  providers: [WorkersService],
  exports: [WorkersService],
})
export class WorkersModule {}
