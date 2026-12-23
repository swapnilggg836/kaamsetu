import {
  Body,
  Controller,
  Delete,
  Get,
  Global,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  deviceTokenSchema,
  notificationPrefsSchema,
  paginationQuerySchema,
} from '@kaamsetu/shared';
import { z } from 'zod';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('me')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('notifications')
  listMyNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: { page: number; limit: number },
  ) {
    return this.notificationsService.listMyNotifications(user.userId, query.page, query.limit);
  }

  @Patch('notifications/:id/read')
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.notificationsService.markRead(user.userId, id);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user.userId);
  }

  @Get('notification-preferences')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getPreferences(user.userId);
  }

  @Patch('notification-preferences')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(notificationPrefsSchema))
    body: z.infer<typeof notificationPrefsSchema>,
  ) {
    return this.notificationsService.updatePreferences(user.userId, body);
  }

  @Post('device-tokens')
  registerDeviceToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(deviceTokenSchema)) body: z.infer<typeof deviceTokenSchema>,
  ) {
    return this.notificationsService.registerDeviceToken(user.userId, body);
  }

  @Delete('device-tokens/:token')
  deactivateDeviceToken(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string) {
    return this.notificationsService.deactivateDeviceToken(user.userId, token);
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
