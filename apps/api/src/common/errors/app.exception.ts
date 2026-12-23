import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@kaamsetu/shared';

export class AppException extends HttpException {
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(code: ErrorCode, statusCode: HttpStatus, message?: string, details?: unknown) {
    super(message ?? code, statusCode);
    this.code = code;
    this.details = details;
  }
}
