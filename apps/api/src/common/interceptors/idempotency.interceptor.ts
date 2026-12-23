import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { ErrorCode } from '@kaamsetu/shared';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { Request, Response } from 'express';
import { Observable, from, of } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../decorators/auth.decorators';
import { AppException } from '../errors/app.exception';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const res = context.switchToHttp().getResponse<Response>();
    const keyHeader = req.headers['idempotency-key'];
    const idempotencyKey = typeof keyHeader === 'string' ? keyHeader.trim() : '';

    if (!idempotencyKey || !req.user?.userId || !['POST', 'PATCH', 'PUT'].includes(req.method)) {
      return next.handle();
    }

    const requestHash = createHash('sha256')
      .update(JSON.stringify({ method: req.method, path: req.path, body: req.body ?? {} }))
      .digest('hex');

    return from(
      this.prisma.idempotencyKey.findUnique({
        where: {
          key_userId_path: {
            key: idempotencyKey,
            userId: req.user.userId,
            path: req.path,
          },
        },
      }),
    ).pipe(
      switchMap((existing) => {
        if (existing && existing.expiresAt > new Date()) {
          if (existing.requestHash !== requestHash) {
            throw new AppException(
              ErrorCode.IDEMPOTENCY_CONFLICT,
              HttpStatus.CONFLICT,
              'Idempotency-Key reused with different payload',
            );
          }
          res.status(existing.responseStatus);
          return of(existing.responseBody);
        }

        return next.handle().pipe(
          tap((responseBody) => {
            const status = res.statusCode || HttpStatus.OK;
            const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
            void this.prisma.idempotencyKey
              .upsert({
                where: {
                  key_userId_path: {
                    key: idempotencyKey,
                    userId: req.user!.userId,
                    path: req.path,
                  },
                },
                update: {
                  requestHash,
                  responseStatus: status,
                  responseBody: (responseBody ?? {}) as Prisma.InputJsonValue,
                  expiresAt,
                },
                create: {
                  key: idempotencyKey,
                  userId: req.user!.userId,
                  method: req.method,
                  path: req.path,
                  requestHash,
                  responseStatus: status,
                  responseBody: (responseBody ?? {}) as Prisma.InputJsonValue,
                  expiresAt,
                },
              })
              .catch(() => undefined);
          }),
        );
      }),
    );
  }
}
