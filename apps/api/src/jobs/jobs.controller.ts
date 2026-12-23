import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CreateJobDto,
  JobStatus,
  SearchJobsQueryDto,
  UserRole,
  createJobSchema,
  searchJobsQuerySchema,
  updateJobSchema,
} from '@kaamsetu/shared';
import { Request } from 'express';
import { z } from 'zod';
import { BusinessesModule } from '../businesses/businesses.module';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  Roles,
} from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ServiceAreaModule } from '../service-area/service-area.module';
import { JobsService } from './jobs.service';

@ApiTags('jobs')
@Controller()
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Public()
  @Get('jobs/search')
  searchJobs(@Query(new ZodValidationPipe(searchJobsQuerySchema)) query: SearchJobsQueryDto) {
    return this.jobsService.searchJobs(query);
  }

  @Public()
  @Get('jobs/:id')
  getJob(@Param('id') id: string, @Query('locale') locale?: string) {
    return this.jobsService.getJobDetail(id, locale);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER, UserRole.ADMIN)
  @Get('jobs/:id/manage')
  getJobManaged(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('locale') locale?: string,
  ) {
    return this.jobsService.getJobDetail(id, locale, user);
  }

  @Public()
  @Get('jobs/:id/revisions')
  getRevisions(@Param('id') id: string) {
    return this.jobsService.getJobRevisions(id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Get('businesses/:id/jobs')
  listBusinessJobs(@CurrentUser() user: AuthenticatedUser, @Param('id') businessId: string) {
    return this.jobsService.listBusinessJobs(user, businessId);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses/:id/jobs')
  createJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') businessId: string,
    @Body(new ZodValidationPipe(createJobSchema)) body: CreateJobDto,
    @Req() req: Request,
  ) {
    return this.jobsService.createJob(user, businessId, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch('jobs/:id')
  updateJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateJobSchema)) body: z.infer<typeof updateJobSchema>,
    @Req() req: Request,
  ) {
    return this.jobsService.updateJob(user, id, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('jobs/:id/pause')
  @HttpCode(HttpStatus.OK)
  pauseJob(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Req() req: Request) {
    return this.jobsService.changeStatus(user, id, JobStatus.PAUSED, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('jobs/:id/resume')
  @HttpCode(HttpStatus.OK)
  resumeJob(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Req() req: Request) {
    return this.jobsService.changeStatus(user, id, JobStatus.ACTIVE, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('jobs/:id/close')
  @HttpCode(HttpStatus.OK)
  closeJob(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Req() req: Request) {
    return this.jobsService.changeStatus(user, id, JobStatus.CLOSED, req.ip);
  }
}

@Module({
  imports: [BusinessesModule, ServiceAreaModule],
  controllers: [JobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
