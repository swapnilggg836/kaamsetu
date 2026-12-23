import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  BusinessVerificationStatus,
  CreateBusinessDto,
  UserRole,
  businessAppealSchema,
  businessVerificationDecisionSchema,
  createBusinessLocationSchema,
  createBusinessSchema,
  updateBusinessLocationSchema,
  updateBusinessSchema,
  uploadUrlRequestSchema,
  verificationQueueQuerySchema,
} from '@kaamsetu/shared';
import { Request } from 'express';
import { z } from 'zod';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  RequireMfa,
  Roles,
} from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { BusinessesService } from './businesses.service';

@ApiTags('businesses')
@Controller()
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses')
  createBusiness(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createBusinessSchema)) body: CreateBusinessDto,
    @Req() req: Request,
  ) {
    return this.businessesService.createBusiness(user, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Get('businesses/mine')
  listMyBusinesses(@CurrentUser() user: AuthenticatedUser) {
    return this.businessesService.listMyBusinesses(user);
  }

  @Public()
  @Get('businesses/:id')
  getBusinessPublic(@Param('id') id: string) {
    return this.businessesService.getBusiness(id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER, UserRole.ADMIN)
  @Get('businesses/:id/manage')
  getBusinessManaged(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.businessesService.getBusiness(id, user);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch('businesses/:id')
  updateBusiness(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateBusinessSchema)) body: z.infer<typeof updateBusinessSchema>,
    @Req() req: Request,
  ) {
    return this.businessesService.updateBusiness(user, id, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses/:id/locations')
  addLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createBusinessLocationSchema))
    body: z.infer<typeof createBusinessLocationSchema>,
    @Req() req: Request,
  ) {
    return this.businessesService.addLocation(user, id, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch('businesses/:id/locations/:locationId')
  updateLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('locationId') locationId: string,
    @Body(new ZodValidationPipe(updateBusinessLocationSchema))
    body: z.infer<typeof updateBusinessLocationSchema>,
    @Req() req: Request,
  ) {
    return this.businessesService.updateLocation(user, id, locationId, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses/:id/verification')
  submitVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.businessesService.submitVerification(user, id, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses/:id/appeal')
  submitAppeal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(businessAppealSchema)) body: z.infer<typeof businessAppealSchema>,
    @Req() req: Request,
  ) {
    return this.businessesService.submitAppeal(user, id, body.reason, req.ip);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post('businesses/:id/photo/upload-url')
  createPhotoUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(uploadUrlRequestSchema))
    body: z.infer<typeof uploadUrlRequestSchema>,
  ) {
    return this.businessesService.createPhotoUploadUrl(user, id, body);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @RequireMfa()
  @Get('admin/businesses/verification-queue')
  listVerificationQueue(
    @Query(new ZodValidationPipe(verificationQueueQuerySchema))
    query: {
      status?: BusinessVerificationStatus;
      page: number;
      limit: number;
    },
  ) {
    return this.businessesService.listVerificationQueue(query.status, query.page, query.limit);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @RequireMfa()
  @Post('admin/businesses/:id/decision')
  decideVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(businessVerificationDecisionSchema))
    body: z.infer<typeof businessVerificationDecisionSchema>,
    @Req() req: Request,
  ) {
    return this.businessesService.decideVerification(user, id, body, req.ip);
  }
}
