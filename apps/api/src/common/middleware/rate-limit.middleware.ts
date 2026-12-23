import { HttpStatus, Injectable, NestMiddleware } from '@nestjs/common';
import { ErrorCode, getLocalizedErrorMessage, resolveLocale } from '@kaamsetu/shared';
import { NextFunction, Request, Response } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitRule {
  prefix: string;
  limit: number;
  windowMs: number;
}

const DEFAULT_RULES: RateLimitRule[] = [
  { prefix: '/api/v1/auth/otp', limit: 20, windowMs: 60_000 },
  { prefix: '/api/v1/jobs/search', limit: 60, windowMs: 60_000 },
  { prefix: '/api/v1/reports', limit: 15, windowMs: 60_000 },
];

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, Bucket>();

  use(req: Request & { requestId?: string }, res: Response, next: NextFunction): void {
    if (process.env.NODE_ENV === 'test') {
      next();
      return;
    }

    const path = req.originalUrl?.split('?')[0] ?? req.path;
    const rule = DEFAULT_RULES.find((r) => path.startsWith(r.prefix));
    if (!rule) {
      next();
      return;
    }

    const key = `${rule.prefix}:${req.ip ?? 'unknown'}`;
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
      next();
      return;
    }

    if (existing.count >= rule.limit) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      const locale = resolveLocale(
        typeof req.headers['accept-language'] === 'string'
          ? req.headers['accept-language']
          : undefined,
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(HttpStatus.TOO_MANY_REQUESTS).json({
        code: ErrorCode.OTP_RATE_LIMITED,
        message: 'Rate limit exceeded',
        localizedMessage: getLocalizedErrorMessage(ErrorCode.OTP_RATE_LIMITED, locale),
        locale,
        requestId: req.requestId ?? null,
      });
      return;
    }

    existing.count += 1;
    next();
  }
}
