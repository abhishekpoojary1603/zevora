import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { redactSensitive, logSecurityEvent } from './logger';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    actorId?: string | null;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    ipHash?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const safeMeta = input.metadata
      ? (redactSensitive(input.metadata) as Prisma.InputJsonValue)
      : undefined;

    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        ipHash: input.ipHash ?? null,
        metadataRedacted: safeMeta,
      },
    });

    logSecurityEvent('info', `audit.${input.action}`, {
      actorRole: input.actorRole,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
    });
  }
}
