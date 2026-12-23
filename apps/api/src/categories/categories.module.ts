import {
  Body,
  Controller,
  Get,
  Headers,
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
  createCategoryRequestSchema,
  createCategorySchema,
  createSynonymSchema,
  updateCategorySchema,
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
import { CategoriesService } from './categories.service';

const reviewRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  resolvedCategoryId: z.string().uuid().optional(),
});

@ApiTags('categories')
@Controller()
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get('categories')
  listCategories(
    @Query('locale') locale?: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.categoriesService.listCategories(locale ?? acceptLanguage, false);
  }

  @ApiBearerAuth()
  @Post('category-requests')
  createRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCategoryRequestSchema))
    body: { requestedName: string; parentCategoryId?: string | null; contextNotes?: string },
  ) {
    return this.categoriesService.submitCategoryRequest(user, body);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Get('admin/categories')
  listAllCategories(
    @Query('locale') locale?: string,
    @Query('includeRetired') includeRetired?: string,
  ) {
    return this.categoriesService.listCategories(locale, includeRetired === 'true');
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Post('admin/categories')
  createCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCategorySchema))
    body: z.infer<typeof createCategorySchema>,
    @Req() req: Request,
  ) {
    return this.categoriesService.createCategory(user, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Patch('admin/categories/:id')
  updateCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCategorySchema))
    body: z.infer<typeof updateCategorySchema>,
    @Req() req: Request,
  ) {
    return this.categoriesService.updateCategory(user, id, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Get('admin/synonyms')
  listSynonyms() {
    return this.categoriesService.listSynonyms();
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Post('admin/synonyms')
  createSynonym(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSynonymSchema))
    body: z.infer<typeof createSynonymSchema>,
    @Req() req: Request,
  ) {
    return this.categoriesService.createSynonym(user, body, req.ip);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Get('admin/category-requests')
  listRequests(@Query('status') status?: string) {
    return this.categoriesService.listCategoryRequests(status);
  }

  @ApiBearerAuth()
  @Roles(...ADMIN_ROLES)
  @RequireMfa()
  @Patch('admin/category-requests/:id')
  reviewRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewRequestSchema))
    body: z.infer<typeof reviewRequestSchema>,
    @Req() req: Request,
  ) {
    return this.categoriesService.reviewCategoryRequest(
      user,
      id,
      body.decision,
      body.resolvedCategoryId,
      req.ip,
    );
  }
}

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
