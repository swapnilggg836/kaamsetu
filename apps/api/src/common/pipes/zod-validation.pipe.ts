import { HttpStatus, PipeTransform } from '@nestjs/common';
import { ErrorCode } from '@kaamsetu/shared';
import { ZodSchema } from 'zod';
import { AppException } from '../errors/app.exception';

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const hasInvalidMobile = result.error.issues.some((i) => i.message === 'INVALID_MOBILE');
      throw new AppException(
        hasInvalidMobile ? ErrorCode.INVALID_MOBILE : ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Validation failed',
        result.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      );
    }
    return result.data;
  }
}
