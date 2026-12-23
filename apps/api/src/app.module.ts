import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { AdminModule } from './admin/admin.module';
import { ApplicationsModule } from './applications/applications.controller';
import { AuthModule } from './auth/auth.module';
import { BusinessesModule } from './businesses/businesses.module';
import { CategoriesModule } from './categories/categories.module';
import { AuditModule } from './common/audit/audit.service';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { RequestLoggerMiddleware } from './common/logging/redaction';
import { RateLimitMiddleware } from './common/middleware/rate-limit.middleware';
import { HealthModule } from './health/health.controller';
import { JobsModule } from './jobs/jobs.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.service';
import { ProvidersModule } from './providers/providers.module';
import { ReportsModule } from './reports/reports.module';
import { ServiceAreaModule } from './service-area/service-area.module';
import { UsersModule } from './users/users.module';
import { WorkersModule } from './workers/workers.module';

@Module({
  imports: [
    PrismaModule,
    ProvidersModule,
    AuditModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    ServiceAreaModule,
    WorkersModule,
    BusinessesModule,
    JobsModule,
    ApplicationsModule,
    ReportsModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
        const incoming = req.headers['x-request-id'];
        const requestId = typeof incoming === 'string' && incoming.trim() ? incoming : randomUUID();
        req.requestId = requestId;
        res.setHeader('x-request-id', requestId);
        next();
      })
      .forRoutes('*');
    consumer.apply(RequestLoggerMiddleware, RateLimitMiddleware).forRoutes('*');
  }
}
