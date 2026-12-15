import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditEvent } from '../../database/entities/audit-event.entity';

export interface LogAuditParams {
  institutionId: string;
  actorId?: string | null;
  actorEmail?: string | null;
  eventType: string;
  resourceType?: string | null;
  resourceId?: string | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditEvent)
    private readonly auditRepo: Repository<AuditEvent>,
  ) {}

  /**
   * Append-only tamper-evident audit logger with SHA-256 hash chaining per institution.
   */
  async log(params: LogAuditParams): Promise<AuditEvent> {
    const lastEvent = await this.auditRepo.findOne({
      where: { institutionId: params.institutionId },
      order: { createdAt: 'DESC' },
    });

    const prevHash = lastEvent?.eventHash ?? '0'.repeat(64);
    const payload = JSON.stringify({
      prevHash,
      institutionId: params.institutionId,
      actorId: params.actorId ?? null,
      eventType: params.eventType,
      resourceType: params.resourceType ?? null,
      resourceId: params.resourceId ?? null,
      details: params.details ?? null,
      ts: new Date().toISOString(),
    });
    const eventHash = crypto.createHash('sha256').update(payload).digest('hex');

    const event = this.auditRepo.create({
      institutionId: params.institutionId,
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail ?? null,
      eventType: params.eventType,
      resourceType: params.resourceType ?? null,
      resourceId: params.resourceId ?? null,
      details: params.details ?? null,
      ipAddress: params.ipAddress ?? null,
      prevHash,
      eventHash,
    });

    return this.auditRepo.save(event);
  }

  async findByInstitution(
    institutionId: string,
    filters: { eventType?: string; actorId?: string; limit?: number; offset?: number },
  ) {
    const qb = this.auditRepo
      .createQueryBuilder('ae')
      .where('ae.institutionId = :institutionId', { institutionId })
      .orderBy('ae.createdAt', 'DESC');

    if (filters.eventType) {
      qb.andWhere('ae.eventType = :eventType', { eventType: filters.eventType });
    }
    if (filters.actorId) {
      qb.andWhere('ae.actorId = :actorId', { actorId: filters.actorId });
    }

    const limit = Math.min(filters.limit ?? 50, 200);
    const offset = filters.offset ?? 0;
    const [items, total] = await qb.take(limit).skip(offset).getManyAndCount();
    return { items, total, limit, offset };
  }
}
