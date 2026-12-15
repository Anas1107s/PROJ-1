import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { DataSource, LessThanOrEqual, Repository } from 'typeorm';
import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID, ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';

import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { AnnouncementAttachment, AttachmentType } from '../../database/entities/announcement-attachment.entity';
import { Comment } from '../../database/entities/comment.entity';
import { Course, StreamPermission } from '../../database/entities/course.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { NotificationCategory, NotificationPriority } from '../../database/entities/notification.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { StreamGateway } from './stream.gateway';

export class AttachmentInputDto {
  @IsOptional() @IsUUID() fileObjectId?: string;
  @IsOptional() @IsString() url?: string;
  @IsEnum(AttachmentType) attachmentType: AttachmentType;
  @IsOptional() @IsString() displayName?: string;
}

export class CreateAnnouncementDto {
  @IsString() content: string;
  @IsOptional() @IsEnum(PostStatus) status?: PostStatus;
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @IsBoolean() isImportant?: boolean;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AttachmentInputDto)
  attachments?: AttachmentInputDto[];
}

export class UpdateAnnouncementDto {
  @IsOptional() @IsString() content?: string;
  @IsOptional() @IsEnum(PostStatus) status?: PostStatus;
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @IsBoolean() isImportant?: boolean;
  @IsOptional() @IsDateString() scheduledAt?: string;
}

export class CreateCommentDto {
  @IsString() content: string;
}

export class ReportMessageDto {
  @IsOptional() @IsString() reason?: string;
}

@Injectable()
export class StreamService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
    private readonly streamGateway: StreamGateway,
    @InjectRepository(Announcement) private readonly annRepo: Repository<Announcement>,
    @InjectRepository(AnnouncementAttachment) private readonly attRepo: Repository<AnnouncementAttachment>,
    @InjectRepository(Comment) private readonly commentRepo: Repository<Comment>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Assignment) private readonly assignmentRepo: Repository<Assignment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
  ) {}

  async listStream(
    courseId: string,
    user: AuthUser,
    filter?: 'all' | 'announcements' | 'deadlines' | 'important' | 'pinned' | 'drafts',
    limit = 30,
    offset = 0,
  ) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (filter === 'deadlines') {
      const items = await this.assignmentRepo
        .createQueryBuilder('a')
        .where('a.courseId = :courseId', { courseId })
        .andWhere('a.status = :status', { status: AssignmentStatus.PUBLISHED })
        .andWhere('a.dueAt IS NOT NULL')
        .orderBy('a.dueAt', 'ASC')
        .take(limit)
        .skip(offset)
        .getMany();
      return { filter: 'deadlines', items };
    }

    const qb = this.annRepo
      .createQueryBuilder('an')
      .leftJoinAndSelect('an.author', 'author')
      .leftJoinAndSelect('an.attachments', 'attachments')
      .leftJoinAndSelect('attachments.fileObject', 'fileObject')
      .leftJoinAndSelect('an.comments', 'comments')
      .leftJoinAndSelect('comments.author', 'commentAuthor')
      .where('an.courseId = :courseId', { courseId })
      .orderBy('an.isPinned', 'DESC')
      .addOrderBy('an.publishedAt', 'DESC')
      .addOrderBy('an.createdAt', 'DESC');

    if (filter === 'drafts') {
      if (!isTeacher) throw new ForbiddenException('Only teachers can view drafts');
      qb.andWhere('an.status IN (:...statuses)', { statuses: [PostStatus.DRAFT, PostStatus.SCHEDULED] });
    } else {
      qb.andWhere('an.status = :status', { status: PostStatus.PUBLISHED });
    }

    if (filter === 'important') {
      qb.andWhere('an.isImportant = true');
    } else if (filter === 'pinned') {
      qb.andWhere('an.isPinned = true');
    }

    const [items, total] = await qb.take(Math.min(limit, 100)).skip(offset).getManyAndCount();
    return {
      items: items.map((a) => ({
        ...a,
        authorName: a.author?.displayName,
        attachments: a.attachments?.map((att) => ({
          id: att.id,
          attachmentType: att.attachmentType,
          url: att.url,
          displayName: att.displayName || att.fileObject?.originalName,
          fileObjectId: att.fileObjectId,
        })),
        comments: a.comments?.map((c) => ({
          id: c.id,
          content: c.content,
          authorId: c.authorId,
          authorName: c.author?.displayName,
          createdAt: c.createdAt,
        })),
      })),
      total,
    };
  }

  async createAnnouncement(courseId: string, user: AuthUser, dto: CreateAnnouncementDto) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (!isTeacher) {
      if (enrollment?.isMuted) {
        throw new ForbiddenException('You are muted in this class');
      }
      if (course.streamPermission !== StreamPermission.STUDENTS_CAN_POST) {
        throw new ForbiddenException('Students cannot create posts in this class Stream');
      }
      const inst = typeof this.instRepo?.findOne === 'function'
        ? await this.instRepo.findOne({ where: { id: user.institutionId } })
        : null;
      const commPolicies = inst?.settings?.communicationPolicies || {};
      if (commPolicies.studentMessagingEnabled === false || commPolicies.groupDiscussionsEnabled === false) {
        throw new ForbiddenException('Student stream discussions are disabled by School Administrator');
      }
      const classPerms = course.settings?.classroomPermissions || {};
      if (
        classPerms.groupMessaging === false ||
        classPerms.classroomDiscussions === false ||
        classPerms.discussionParticipation === false
      ) {
        throw new ForbiddenException('Classroom discussions are disabled by your teacher');
      }
      if (dto.attachments?.length && classPerms.fileSharing === false) {
        throw new ForbiddenException('File sharing in stream posts is disabled for students');
      }
      if (dto.isPinned || dto.isImportant || dto.status === PostStatus.SCHEDULED || dto.status === PostStatus.DRAFT) {
        throw new ForbiddenException('Only teachers can pin, mark important, schedule, or draft posts');
      }
    }

    const status = dto.status ?? PostStatus.PUBLISHED;
    const trimmedContent = dto.content?.trim();
    if (!trimmedContent) {
      throw new BadRequestException('Announcement content cannot be empty');
    }
    if (status === PostStatus.SCHEDULED && !dto.scheduledAt) {
      throw new BadRequestException('scheduledAt is required for SCHEDULED announcements');
    }
    if (dto.scheduledAt && Number.isNaN(new Date(dto.scheduledAt).getTime())) {
      throw new BadRequestException('scheduledAt must be a valid ISO 8601 date string');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const ann = manager.create(Announcement, {
        courseId,
        authorId: user.id,
        content: trimmedContent,
        status,
        isPinned: dto.isPinned ?? false,
        isImportant: dto.isImportant ?? false,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        publishedAt: status === PostStatus.PUBLISHED ? new Date() : null,
      });
      await manager.save(ann);

      if (dto.attachments && dto.attachments.length > 0) {
        for (let i = 0; i < dto.attachments.length; i++) {
          const att = dto.attachments[i];
          await manager.save(
            manager.create(AnnouncementAttachment, {
              announcementId: ann.id,
              fileObjectId: att.fileObjectId ?? null,
              url: att.url ?? null,
              attachmentType: att.attachmentType,
              displayName: att.displayName ?? null,
              position: i,
            }),
          );
        }
      }
      return ann;
    });

    await this.firestoreDataset?.upsertAnnouncement(user.institutionId, saved);

    if (status === PostStatus.PUBLISHED) {
      await this.notifyClassOfAnnouncement(course, saved);
      this.streamGateway.emitCourseEvent(courseId, 'announcement.created', saved);
    }

    return saved;
  }

  private async notifyClassOfAnnouncement(course: Course, ann: Announcement) {
    const members = await this.enrollmentRepo.find({ where: { courseId: course.id } });
    for (const member of members) {
      if (member.userId === ann.authorId) continue;
      await this.notificationsService.dispatch({
        userId: member.userId,
        courseId: course.id,
        category: NotificationCategory.NEW_ANNOUNCEMENT,
        priority: ann.isImportant ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        title: `${course.name}: New Announcement`,
        body: ann.content.slice(0, 140),
        referenceType: 'announcement',
        referenceId: ann.id,
        idempotencyKey: `ann:${ann.id}:user:${member.userId}`,
      });
    }
  }

  async updateAnnouncement(courseId: string, annId: string, user: AuthUser, dto: UpdateAnnouncementDto) {
    const ann = await this.annRepo.findOne({ where: { id: annId, courseId } });
    if (!ann) throw new NotFoundException('Announcement not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (ann.authorId !== user.id && !isTeacher) {
      throw new ForbiddenException('You can only edit your own post');
    }
    if (
      !isTeacher &&
      (dto.isPinned != null || dto.isImportant != null || (dto.status != null && dto.status !== PostStatus.PUBLISHED))
    ) {
      throw new ForbiddenException('Students cannot change moderation flags or draft/schedule status');
    }

    const wasDraft = ann.status !== PostStatus.PUBLISHED;
    Object.assign(ann, {
      ...(dto.content != null ? { content: dto.content.trim() } : {}),
      ...(dto.isPinned != null && isTeacher ? { isPinned: dto.isPinned } : {}),
      ...(dto.isImportant != null && isTeacher ? { isImportant: dto.isImportant } : {}),
      ...(dto.status != null && isTeacher ? { status: dto.status } : {}),
      ...(dto.scheduledAt !== undefined && isTeacher ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null } : {}),
    });
    if (wasDraft && ann.status === PostStatus.PUBLISHED && !ann.publishedAt) {
      ann.publishedAt = new Date();
    }

    const saved = await this.annRepo.save(ann);
    await this.firestoreDataset?.upsertAnnouncement(user.institutionId, saved);
    if (wasDraft && saved.status === PostStatus.PUBLISHED) {
      const course = await this.courseRepo.findOne({ where: { id: courseId } });
      if (course) await this.notifyClassOfAnnouncement(course, saved);
    }
    this.streamGateway.emitCourseEvent(courseId, 'announcement.updated', saved);
    return saved;
  }

  async togglePin(courseId: string, annId: string, user: AuthUser) {
    const ann = await this.annRepo.findOne({ where: { id: annId, courseId } });
    if (!ann) throw new NotFoundException('Announcement not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);
    if (!isTeacher) throw new ForbiddenException('Only teachers can pin announcements');

    ann.isPinned = !ann.isPinned;
    return this.annRepo.save(ann);
  }

  async deleteAnnouncement(courseId: string, annId: string, user: AuthUser) {
    const ann = await this.annRepo.findOne({ where: { id: annId, courseId } });
    if (!ann) throw new NotFoundException('Announcement not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);
    if (ann.authorId !== user.id && !isTeacher) {
      throw new ForbiddenException('Not permitted to delete this post');
    }
    ann.status = PostStatus.DELETED;
    await this.annRepo.save(ann);
    await this.firestoreDataset?.deleteAnnouncement(user.institutionId, courseId, annId);
    this.streamGateway.emitCourseEvent(courseId, 'announcement.deleted', { id: annId });
    return { deleted: true };
  }

  async addComment(courseId: string, annId: string, user: AuthUser, dto: CreateCommentDto) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const ann = await this.annRepo.findOne({ where: { id: annId, courseId, status: PostStatus.PUBLISHED } });
    if (!ann) throw new NotFoundException('Announcement not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (!isTeacher) {
      if (enrollment?.isMuted) {
        throw new ForbiddenException('You are muted in this class');
      }
      if (course.streamPermission === StreamPermission.ONLY_TEACHERS) {
        throw new ForbiddenException('Only teachers can comment in this class');
      }
      const inst = typeof this.instRepo?.findOne === 'function'
        ? await this.instRepo.findOne({ where: { id: user.institutionId } })
        : null;
      const commPolicies = inst?.settings?.communicationPolicies || {};
      if (commPolicies.groupDiscussionsEnabled === false) {
        throw new ForbiddenException('Group discussions are disabled by School Administrator');
      }
      const classPerms = course.settings?.classroomPermissions || {};
      if (classPerms.studentComments === false || classPerms.discussionParticipation === false) {
        throw new ForbiddenException('Student comments are disabled in this classroom');
      }
    }

    const comment = this.commentRepo.create({
      authorId: user.id,
      announcementId: annId,
      content: dto.content,
      isPrivate: false,
    });
    const saved = await this.commentRepo.save(comment);
    await this.firestoreDataset?.upsertComment(user.institutionId, courseId, saved);
    this.streamGateway.emitCourseEvent(courseId, 'comment.created', {
      announcementId: annId,
      comment: { ...saved, authorName: user.displayName },
    });
    return saved;
  }

  async reportAnnouncement(courseId: string, annId: string, user: AuthUser, dto: ReportMessageDto) {
    const course = await this.courseRepo.findOne({ where: { id: courseId, institutionId: user.institutionId } });
    if (!course) throw new NotFoundException('Class not found');
    const ann = await this.annRepo.findOne({ where: { id: annId, courseId, status: PostStatus.PUBLISHED } });
    if (!ann) throw new NotFoundException('Message not found');

    const cleanedReason = (dto?.reason || 'Reported inappropriate message').trim().slice(0, 500);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'MESSAGE_REPORTED',
      resourceType: 'announcement',
      resourceId: annId,
      details: { courseId, reason: cleanedReason, reportedAuthorId: ann.authorId },
    });

    const teachers = await this.enrollmentRepo.find({
      where: { courseId },
    });
    const notifyTargets = new Set<string>([course.ownerId]);
    teachers
      .filter((t) => t.role === EnrollmentRole.TEACHER || t.role === EnrollmentRole.CO_TEACHER)
      .forEach((t) => notifyTargets.add(t.userId));

    for (const targetId of notifyTargets) {
      if (targetId === user.id) continue;
      await this.notificationsService.dispatch({
        userId: targetId,
        courseId,
        category: NotificationCategory.NEW_ANNOUNCEMENT,
        priority: NotificationPriority.HIGH,
        title: `${course.name}: Message Reported`,
        body: `${user.displayName} reported a stream post: ${cleanedReason}`,
        referenceType: 'announcement',
        referenceId: annId,
        idempotencyKey: `report:${annId}:${user.id}:${targetId}`,
      });
    }

    return { reported: true, announcementId: annId };
  }

  @Cron('* * * * *')
  async publishScheduledAnnouncements() {
    const due = await this.annRepo.find({
      where: { status: PostStatus.SCHEDULED, scheduledAt: LessThanOrEqual(new Date()) },
    });
    for (const ann of due) {
      ann.status = PostStatus.PUBLISHED;
      ann.publishedAt = new Date();
      await this.annRepo.save(ann);
      const course = await this.courseRepo.findOne({ where: { id: ann.courseId } });
      if (course) {
        await this.notifyClassOfAnnouncement(course, ann);
        this.streamGateway.emitCourseEvent(course.id, 'announcement.created', ann);
      }
    }
  }
}
