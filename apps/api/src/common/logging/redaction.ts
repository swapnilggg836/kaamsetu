import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'otp',
  'code',
  'password',
  'refreshtoken',
  'refresh_token',
  'accesstoken',
  'access_token',
  'mfasecretenc',
  'mfa_secret_enc',
  'secret',
  'codehash',
  'code_hash',
  'refreshtokenhash',
  'refresh_token_hash',
]);

export function maskMobileValue(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `******${digits.slice(-4)}`;
}

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.startsWith('Bearer ')) {
      return 'Bearer [REDACTED]';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (SENSITIVE_KEYS.has(lower)) {
        out[k] = '[REDACTED]';
      } else if (
        (lower === 'mobile' || lower === 'oldmobile' || lower === 'newmobile') &&
        typeof v === 'string'
      ) {
        out[k] = maskMobileValue(v);
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request & { requestId?: string }, res: Response, next: NextFunction): void {
    const start = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test') return;
      const logLine = {
        requestId: req.requestId ?? null,
        method: req.method,
        path: req.originalUrl?.split('?')[0] ?? req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      };
      this.logger.log(JSON.stringify(logLine));
    });
    next();
  }
}
