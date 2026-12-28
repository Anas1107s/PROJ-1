import { Injectable, ForbiddenException, NotFoundException, Optional, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { In, Repository } from 'typeorm';
import { IsArray, IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';
import * as crypto from 'crypto';

import { IntegrationConnection } from '../../database/entities/integration-connection.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { Exam, ExamStatus } from '../../database/entities/exam.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Institution } from '../../database/entities/institution.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';

export class ConfigureIntegrationDto {
  @IsString() serviceName: string;
  @IsArray() @IsString({ each: true }) authorizedScopes: string[];
  @IsOptional() @IsObject() config?: Record<string, any>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

const EPHEMERAL_INTEGRATION_KEY = crypto.randomBytes(32);

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    private readonly auditService: AuditService,
    @InjectRepository(IntegrationConnection) private readonly intRepo: Repository<IntegrationConnection>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Exam) private readonly examRepo: Repository<Exam>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private resolveIntegrationKey(): Buffer {
    const raw =
      this.configService?.get<string>('INTEGRATION_ENCRYPTION_KEY') ||
      this.configService?.get<string>('FILE_ENCRYPTION_KEY') ||
      process.env.INTEGRATION_ENCRYPTION_KEY ||
      process.env.FILE_ENCRYPTION_KEY;
    const isProd =
      (this.configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV) === 'production';
    if (isProd && (!raw || raw.length < 32)) {
      throw new Error(
        'INTEGRATION_ENCRYPTION_KEY or FILE_ENCRYPTION_KEY (>=32 chars) is required in production',
      );
    }
    if (!raw || raw.length < 16) {
      return EPHEMERAL_INTEGRATION_KEY;
    }
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }

  private encryptConfig(
    config: Record<string, any> | null | undefined,
    institutionId: string,
    serviceName: string,
  ): Record<string, any> | null {
    if (!config || Object.keys(config).length === 0) return config ?? null;
    if (config.__encrypted === 'AES-256-GCM') return config;

    const key = this.resolveIntegrationKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`integration:${institutionId}:${serviceName}`, 'utf8'));
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(config), 'utf8'),
      cipher.final(),
    ]);
    return {
      __encrypted: 'AES-256-GCM',
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  private decryptConfig(
    raw: Record<string, any> | null | undefined,
    institutionId: string,
    serviceName: string,
  ): Record<string, any> | null {
    if (!raw) return null;
    if (raw.__encrypted !== 'AES-256-GCM') return raw;
    try {
      const key = this.resolveIntegrationKey();
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(raw.iv, 'base64'),
      );
      decipher.setAAD(Buffer.from(`integration:${institutionId}:${serviceName}`, 'utf8'));
      decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
      const plain = Buffer.concat([
        decipher.update(Buffer.from(raw.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      return JSON.parse(plain);
    } catch (err) {
      this.logger.warn(
        `Failed to decrypt integration config for ${serviceName}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  async listIntegrations(institutionId: string) {
    const rows = await this.intRepo.find({ where: { institutionId }, order: { createdAt: 'ASC' } });
    return rows.map((row) => ({
      ...row,
      config: this.decryptConfig(row.config, row.institutionId, row.serviceName),
    }));
  }

  async configureIntegration(user: AuthUser, dto: ConfigureIntegrationDto) {
    if (!user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Only institution administrators can configure integrations');
    }

    let conn = await this.intRepo.findOne({
      where: { institutionId: user.institutionId, serviceName: dto.serviceName },
    });
    const hasCreds = Boolean(dto.config && Object.keys(dto.config).length > 0);
    const encryptedConfig =
      dto.config !== undefined
        ? this.encryptConfig(dto.config, user.institutionId, dto.serviceName)
        : undefined;

    if (!conn) {
      conn = this.intRepo.create({
        institutionId: user.institutionId,
        serviceName: dto.serviceName,
        authorizedScopes: dto.authorizedScopes,
        config: encryptedConfig ?? null,
        isActive: dto.isActive ?? false,
        connectionStatus: hasCreds ? 'CONFIGURED' : 'REQUIRES_CREDENTIALS',
      });
    } else {
      conn.authorizedScopes = dto.authorizedScopes;
      if (encryptedConfig !== undefined) conn.config = encryptedConfig;
      if (dto.isActive !== undefined) conn.isActive = dto.isActive;
      conn.connectionStatus = hasCreds ? 'CONFIGURED' : 'REQUIRES_CREDENTIALS';
    }
    const saved = await this.intRepo.save(conn);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'INTEGRATION_CONFIGURED',
      resourceType: 'integration_connection',
      resourceId: saved.id,
      details: { serviceName: saved.serviceName, scopes: saved.authorizedScopes },
    });

    return {
      ...saved,
      config: this.decryptConfig(saved.config, saved.institutionId, saved.serviceName),
    };
  }

  /**
   * Unified Calendar Events across authorized classes (assignments, exams, scheduled posts).
   */
  async getCalendarEvents(user: AuthUser, from?: string, to?: string, courseId?: string) {
    const enrollments = await this.enrollmentRepo.find({
      where: { userId: user.id },
      relations: { course: true },
    });
    let courseIds = enrollments
      .filter((e) => e.course && e.course.institutionId === user.institutionId && e.course.status === ClassStatus.ACTIVE)
      .map((e) => e.courseId);

    if (courseId) {
      if (!courseIds.includes(courseId)) {
        throw new ForbiddenException('Not authorized for this class');
      }
      courseIds = [courseId];
    }

    if (courseIds.length === 0) return [];

    const assignQb = this.assignRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.course', 'c')
      .where('a.courseId IN (:...ids)', { ids: courseIds })
      .andWhere('a.status = :pub', { pub: AssignmentStatus.PUBLISHED })
      .andWhere('a.dueAt IS NOT NULL');

    if (from) assignQb.andWhere('a.dueAt >= :from', { from: new Date(from) });
    if (to) assignQb.andWhere('a.dueAt <= :to', { to: new Date(to) });

    const examQb = this.examRepo
      .createQueryBuilder('ex')
      .leftJoinAndSelect('ex.course', 'c')
      .where('ex.courseId IN (:...ids)', { ids: courseIds })
      .andWhere('ex.status != :draft', { draft: ExamStatus.DRAFT });

    if (from) examQb.andWhere('ex.startsAt >= :from', { from: new Date(from) });
    if (to) examQb.andWhere('ex.startsAt <= :to', { to: new Date(to) });

    const [assignments, exams] = await Promise.all([assignQb.getMany(), examQb.getMany()]);
    const inst = this.instRepo ? await this.instRepo.findOne({ where: { id: user.institutionId } }) : null;
    const holidays = ((inst?.settings?.holidays as Array<{ id: string; title: string; date: string }>) || []);

    return [
      ...assignments.map((a) => ({
        id: a.id,
        eventType: 'ASSIGNMENT_DUE',
        title: a.title,
        courseId: a.courseId,
        courseName: a.course?.name,
        startsAt: a.dueAt,
        endsAt: a.dueAt,
      })),
      ...exams.map((ex) => ({
        id: ex.id,
        eventType: 'EXAM',
        title: ex.title,
        courseId: ex.courseId,
        courseName: ex.course?.name,
        startsAt: ex.startsAt,
        endsAt: ex.endsAt,
      })),
      ...holidays.map((h) => ({
        id: h.id,
        eventType: 'HOLIDAY',
        title: `Holiday: ${h.title}`,
        courseId: courseId || '',
        courseName: inst?.name || 'Institution Calendar',
        startsAt: h.date,
        endsAt: h.date,
      })),
    ].sort((a, b) => new Date(a.startsAt!).getTime() - new Date(b.startsAt!).getTime());
  }

  /**
   * Standards-based Course Export (JSON portability package for lock-in prevention).
   */
  async exportCoursePackage(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
      relations: { topics: true, assignments: true },
    });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    if (!enrollment && !user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Access denied');
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'COURSE_DATA_EXPORTED',
      resourceType: 'course',
      resourceId: courseId,
    });

    return {
      schemaVersion: 'smartclass-export-1.0',
      exportedAt: new Date().toISOString(),
      course: {
        name: course.name,
        section: course.section,
        subject: course.subject,
        description: course.description,
      },
      topics: course.topics,
      classwork: course.assignments.map((a) => ({
        type: a.type,
        title: a.title,
        instructions: a.instructions,
        points: a.points,
        dueAt: a.dueAt,
      })),
    };
  }
}
