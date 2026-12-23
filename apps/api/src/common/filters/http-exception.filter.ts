import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode, getLocalizedErrorMessage, resolveLocale } from '@kaamsetu/shared';
import { Request, Response } from 'express';
import { AppException } from '../errors/app.exception';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const acceptLanguage = request.headers['accept-language'];
    const queryLang = typeof request.query?.locale === 'string' ? request.query.locale : undefined;
    const locale = resolveLocale(
      queryLang ?? (typeof acceptLanguage === 'string' ? acceptLanguage : undefined),
    );

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode | string = ErrorCode.INTERNAL_ERROR;
    let message = 'Internal server error';
    let details: unknown;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string }).message ?? exception.message);
      if (status === HttpStatus.UNAUTHORIZED) code = ErrorCode.UNAUTHORIZED;
      else if (status === HttpStatus.FORBIDDEN) code = ErrorCode.FORBIDDEN;
      else if (status === HttpStatus.NOT_FOUND) code = ErrorCode.RESOURCE_NOT_FOUND;
      else if (status === HttpStatus.BAD_REQUEST) code = ErrorCode.VALIDATION_ERROR;
    } else {
      this.logger.error(
        'Unhandled error',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      code,
      message,
      localizedMessage: getLocalizedErrorMessage(code, locale),
      locale,
      requestId: request.requestId ?? null,
      ...(details !== undefined ? { details } : {}),
    });
  }
}
