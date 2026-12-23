import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  ApplicationDecisionDto,
  ApplyJobDto,
  UserRole,
  adminApplicationCorrectionSchema,
  applicationDecisionSchema,
  applyJobSchema,
  blockUserSchema,
  listBusinessApplicationsQuerySchema,
} from '@kaamsetu/shared';
import { Request } from 'express';
import { z } from 'zod';
import { BusinessesModule } from '../businesses/businesses.module';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireMfa,
  Roles,
} from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ApplicationsService } from './applications.service';

@ApiTags('applications')
@ApiBearerAuth()
@Controller()
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Roles(UserRole.WORKER)
  @Post('jobs/:id/applications')
  applyToJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') jobId: string,
    @Body(new ZodValidationPipe(applyJobSchema)) body: ApplyJobDto,
    @Req() req: Request,
  ) {
    return this.applicationsService.applyToJob(user, jobId, body, req.ip);
  }

  @Roles(UserRole.WORKER)
  @Get('me/applications')
  listMyApplications(@CurrentUser() user: AuthenticatedUser) {
    return this.applicationsService.listMyApplications(user);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Get('businesses/:id/applications')
  listBusinessApplications(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') businessId: string,
    @Query(new ZodValidationPipe(listBusinessApplicationsQuerySchema))
    query: z.infer<typeof listBusinessApplicationsQuerySchema>,
  ) {
    return this.applicationsService.listBusinessApplications(user, businessId, query);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Post('applications/:id/decision')
  @HttpCode(HttpStatus.OK)
  decideApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') applicationId: string,
    @Body(new ZodValidationPipe(applicationDecisionSchema)) body: ApplicationDecisionDto,
    @Req() req: Request,
  ) {
    return this.applicationsService.decideApplication(user, applicationId, body, req.ip);
  }

  @Roles(UserRole.WORKER)
  @Post('applications/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  withdrawApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') applicationId: string,
    @Req() req: Request,
  ) {
    return this.applicationsService.withdrawApplication(user, applicationId, req.ip);
  }

  @Get('applications/:id/contact')
  getApprovedContact(@CurrentUser() user: AuthenticatedUser, @Param('id') applicationId: string) {
    return this.applicationsService.getApprovedContact(user, applicationId);
  }

  @Roles(UserRole.ADMIN)
  @RequireMfa()
  @Post('admin/applications/:id/correction')
  @HttpCode(HttpStatus.OK)
  adminCorrectApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') applicationId: string,
    @Body(new ZodValidationPipe(adminApplicationCorrectionSchema))
    body: z.infer<typeof adminApplicationCorrectionSchema>,
    @Req() req: Request,
  ) {
    return this.applicationsService.adminCorrectApplication(user, applicationId, body, req.ip);
  }

  @Post('users/:id/block')
  @HttpCode(HttpStatus.OK)
  blockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body(new ZodValidationPipe(blockUserSchema)) body: z.infer<typeof blockUserSchema>,
  ) {
    return this.applicationsService.blockUser(user, targetUserId, body.reason);
  }

  @Delete('users/:id/block')
  unblockUser(@CurrentUser() user: AuthenticatedUser, @Param('id') targetUserId: string) {
    return this.applicationsService.unblockUser(user, targetUserId);
  }
}

@Module({
  imports: [BusinessesModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
