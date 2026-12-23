import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode, UserRole, UserStatus } from '@kaamsetu/shared';
import { Request } from 'express';
import { getEnv } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { AppException } from '../errors/app.exception';

interface AccessTokenPayload {
  sub: string;
  sid: string;
  type: 'access';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Missing access token',
      );
    }

    const token = authHeader.slice(7).trim();
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: getEnv().JWT_ACCESS_SECRET,
      });
    } catch {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Invalid or expired token',
      );
    }

    if (payload.type !== 'access' || !payload.sub || !payload.sid) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Invalid token payload',
      );
    }

    // Derive authoritative role, status, and session revocation state from the database
    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.user.status === UserStatus.SUSPENDED
    ) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        HttpStatus.UNAUTHORIZED,
        'Session revoked or expired',
      );
    }

    req.user = {
      userId: session.user.id,
      sessionId: session.id,
      role: session.user.role as UserRole,
      mfaVerified: session.mfaVerified,
      preferredLanguage: session.user.preferredLanguage,
    };
    return true;
  }
}
