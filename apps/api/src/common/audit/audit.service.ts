import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeSummary?: unknown;
  afterSummary?: unknown;
  requestId?: string;
  ip?: string;
}

export function hashIp(ip?: string | null): string | null {
  if (!ip) return null;
  return createHash('sha256').update(ip).digest('hex').slice(0, 16);
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditLogInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        beforeSummary: (input.beforeSummary ?? undefined) as Prisma.InputJsonValue | undefined,
        afterSummary: (input.afterSummary ?? undefined) as Prisma.InputJsonValue | undefined,
        requestId: input.requestId ?? null,
        ipHash: hashIp(input.ip),
      },
    });
  }
}

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
