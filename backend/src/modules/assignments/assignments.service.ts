import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, Optional, OnModuleInit
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { DataSource, LessThanOrEqual, Repository } from 'typeorm';

import { Assignment, AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { AssignmentAttachment } from '../../database/entities/assignment-attachment.entity';
import { AssignmentStudent } from '../../database/entities/assignment-student.entity';
import { Topic } from '../../database/entities/topic.entity';
import { Course, StreamPermission } from '../../database/entities/course.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { ClassworkBookmark } from '../../database/entities/classwork-bookmark.entity';
import { Comment } from '../../database/entities/comment.entity';
import { NotificationCategory } from '../../database/entities/notification.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { BookmarkDto, CreateAssignmentDto, CreateTopicDto, GrantExtensionDto, UpdateAssignmentDto } from './dto/assignments.dto';

@Injectable()
export class AssignmentsService implements OnModuleInit {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(AssignmentAttachment) private readonly attRepo: Repository<AssignmentAttachment>,
    @InjectRepository(AssignmentStudent) private readonly assignStudentRepo: Repository<AssignmentStudent>,
    @InjectRepository(Topic) private readonly topicRepo: Repository<Topic>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Submission) private readonly submissionRepo: Repository<Submission>,
    @InjectRepository(ClassworkBookmark) private readonly bookmarkRepo: Repository<ClassworkBookmark>,
    @InjectRepository(Comment) private readonly commentRepo: Repository<Comment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  async onModuleInit() {
    if (typeof this.dataSource?.query === 'function') {
      await this.dataSource
        .query('ALTER TABLE assignments ADD COLUMN IF NOT EXISTS "linkedExamId" uuid NULL')
        .catch(() => undefined);
    }
  }

  private async assertTeacher(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);
    if (!isTeacher) {
      throw new ForbiddenException('Only teachers can manage classwork');
    }
    return course;
  }

  async listTopics(courseId: string) {
    return this.topicRepo.find({ where: { courseId }, order: { position: 'ASC', createdAt: 'ASC' } });
  }

  async createTopic(courseId: string, user: AuthUser, dto: CreateTopicDto) {
    await this.assertTeacher(courseId, user);
    const topic = this.topicRepo.create({
      courseId,
      name: dto.name.trim(),
      position: dto.position ?? 0,
    });
    const saved = await this.topicRepo.save(topic);
    await this.firestoreDataset?.upsertTopic(user.institutionId, saved);
    return saved;
  }

  async deleteTopic(courseId: string, topicId: string, user: AuthUser) {
    await this.assertTeacher(courseId, user);
    const topic = await this.topicRepo.findOne({ where: { id: topicId, courseId } });
    if (!topic) throw new NotFoundException('Topic not found');
    await this.topicRepo.remove(topic);
    await this.firestoreDataset?.deleteTopic(user.institutionId, courseId, topicId);
    return { deleted: true };
  }

  async listClasswork(
    courseId: string,
    user: AuthUser,
    filters: {
      topicId?: string;
      status?: string;
      type?: AssignmentType;
      search?: string;
      favouritesOnly?: boolean;
      folder?: string;
    },
  ) {
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    const qb = this.assignRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.topic', 'topic')
      .leftJoinAndSelect('a.attachments', 'attachments')
      .leftJoinAndSelect('attachments.fileObject', 'fileObject')
      .where('a.courseId = :courseId', { courseId })
      .orderBy('a.createdAt', 'DESC');

    if (!isTeacher) {
      qb.andWhere('a.status = :pub', { pub: AssignmentStatus.PUBLISHED });
    } else if (filters.status && Object.values(AssignmentStatus).includes(filters.status as AssignmentStatus)) {
      qb.andWhere('a.status = :st', { st: filters.status });
    }

    if (filters.topicId) qb.andWhere('a.topicId = :topicId', { topicId: filters.topicId });
    if (filters.type) qb.andWhere('a.type = :type', { type: filters.type });
    if (filters.search) {
      qb.andWhere('(a.title ILIKE :q OR a.instructions ILIKE :q)', { q: `%${filters.search}%` });
    }

    const items = await qb.getMany();
    const bookmarks = await this.bookmarkRepo.find({ where: { userId: user.id } });
    const bookmarkMap = new Map(bookmarks.map((b) => [b.assignmentId, b]));

    let result = items;

    // For students, filter out selective assignments not assigned to them and attach mySubmissionStatus
    if (!isTeacher) {
      const mySubmissions = await this.submissionRepo.find({ where: { studentId: user.id } });
      const subMap = new Map(mySubmissions.map((s) => [s.assignmentId, s]));
      const selectiveTargets = await this.assignStudentRepo.find({ where: { studentId: user.id } });
      const targetSet = new Set(selectiveTargets.map((t) => t.assignmentId));

      result = result
        .filter((a) => a.assignToAll || targetSet.has(a.id))
        .filter((a) => {
          if (!filters.status) return true;
          const mySub = subMap.get(a.id);
          return (mySub?.status ?? SubmissionStatus.ASSIGNED) === filters.status;
        })
        .map((a) => ({
          ...a,
          mySubmissionStatus: subMap.get(a.id)?.status ?? SubmissionStatus.ASSIGNED,
          isFavourite: bookmarkMap.get(a.id)?.isFavourite ?? false,
          folderName: bookmarkMap.get(a.id)?.folderName ?? null,
        })) as any;
    } else {
      result = result.map((a) => ({
        ...a,
        isFavourite: bookmarkMap.get(a.id)?.isFavourite ?? false,
        folderName: bookmarkMap.get(a.id)?.folderName ?? null,
      })) as any;
    }

    if (filters.favouritesOnly) {
      result = result.filter((r: any) => r.isFavourite);
    }
    if (filters.folder) {
      result = result.filter((r: any) => r.folderName === filters.folder);
    }

    return result;
  }

  async getAssignment(courseId: string, assignmentId: string, user: AuthUser) {
    const a = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { topic: true, attachments: { fileObject: true }, rubric: { criteria: { levels: true } } },
    });
    if (!a) throw new NotFoundException('Assignment not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER ||
      user.roles.includes(RoleName.ADMIN);

    if (!isTeacher && a.status !== AssignmentStatus.PUBLISHED) {
      throw new ForbiddenException('This classwork item is not published yet');
    }
    if (!isTeacher && !a.assignToAll) {
      const targeted = await this.assignStudentRepo.findOne({
        where: { assignmentId: a.id, studentId: user.id },
      });
      if (!targeted) throw new ForbiddenException('You are not assigned to this item');
    }

    if (!isTeacher) {
      const course = typeof this.courseRepo?.findOne === 'function'
        ? await this.courseRepo.findOne({ where: { id: courseId } })
        : null;
      if (course?.settings?.classroomPermissions?.recordedLectureAccess === false && Array.isArray(a.attachments)) {
        a.attachments = a.attachments.filter((att) => {
          const mime = att.fileObject?.mimeType || '';
          const url = (att.url || '').toLowerCase();
          const isVideo =
            mime.startsWith('video/') ||
            url.includes('youtube.com') ||
            url.includes('youtu.be') ||
            url.endsWith('.mp4') ||
            url.endsWith('.webm');
          return !isVideo;
        });
      }
    }

    return a;
  }

  async createAssignment(courseId: string, user: AuthUser, dto: CreateAssignmentDto) {
    const course = await this.assertTeacher(courseId, user);
    const status = dto.status ?? AssignmentStatus.PUBLISHED;
    if (status === AssignmentStatus.SCHEDULED && !dto.scheduledAt) {
      throw new BadRequestException('scheduledAt is required for scheduled items');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const assignment = manager.create(Assignment, {
        courseId,
        topicId: dto.topicId ?? null,
        gradingCategoryId: dto.gradingCategoryId ?? null,
        createdBy: user.id,
        type: dto.type,
        title: dto.title.trim(),
        instructions: dto.instructions ?? null,
        points: dto.type === AssignmentType.MATERIAL ? null : (dto.points ?? null),
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        publishedAt: status === AssignmentStatus.PUBLISHED ? new Date() : null,
        status,
        assignToAll: dto.assignToAll ?? true,
        individualCopies: dto.individualCopies ?? false,
        allowUnsubmit: dto.allowUnsubmit ?? true,
        allowResubmission: dto.allowResubmission ?? true,
        allowLateSubmission: dto.allowLateSubmission ?? false,
        maxAttempts: dto.maxAttempts ?? null,
        questionOptions: dto.questionOptions ?? null,
        rubricId: dto.rubricId ?? null,
        linkedExamId: dto.linkedExamId ?? null,
      });
      await manager.save(assignment);

      if (dto.attachments?.length) {
        for (let i = 0; i < dto.attachments.length; i++) {
          const att = dto.attachments[i];
          await manager.save(
            manager.create(AssignmentAttachment, {
              assignmentId: assignment.id,
              fileObjectId: att.fileObjectId ?? null,
              url: att.url ?? null,
              attachmentType: att.attachmentType,
              displayName: att.displayName ?? null,
              position: i,
            }),
          );
        }
      }

      if (dto.assignToAll === false && dto.targetStudentIds?.length) {
        for (const sid of dto.targetStudentIds) {
          await manager.save(manager.create(AssignmentStudent, { assignmentId: assignment.id, studentId: sid }));
        }
      }

      return assignment;
    });

    await this.firestoreDataset?.upsertAssignment(user.institutionId, saved);

    if (status === AssignmentStatus.PUBLISHED) {
      await this.seedSubmissionsAndNotify(course, saved);
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASSWORK_CREATED',
      resourceType: 'assignment',
      resourceId: saved.id,
      details: { type: saved.type, status: saved.status, title: saved.title },
    });

    return saved;
  }

  private async seedSubmissionsAndNotify(course: Course, assignment: Assignment) {
    let studentIds: string[] = [];
    if (assignment.assignToAll) {
      const enrollments = await this.enrollmentRepo.find({
        where: { courseId: course.id, role: EnrollmentRole.STUDENT },
      });
      studentIds = enrollments.map((e) => e.userId);
    } else {
      const targets = await this.assignStudentRepo.find({ where: { assignmentId: assignment.id } });
      studentIds = targets.map((t) => t.studentId);
    }

    for (const studentId of studentIds) {
      if (assignment.type !== AssignmentType.MATERIAL) {
        const existingSub = await this.submissionRepo.findOne({
          where: { assignmentId: assignment.id, studentId },
        });
        if (!existingSub) {
          await this.submissionRepo.save(
            this.submissionRepo.create({
              assignmentId: assignment.id,
              studentId,
              status: SubmissionStatus.ASSIGNED,
            }),
          );
        }
      }

      await this.notificationsService.dispatch({
        userId: studentId,
        courseId: course.id,
        category: NotificationCategory.NEW_ASSIGNMENT,
        title: `${course.name}: ${assignment.title}`,
        body: assignment.dueAt
          ? `Due ${assignment.dueAt.toISOString()}`
          : `New ${assignment.type.toLowerCase()} posted`,
        referenceType: 'assignment',
        referenceId: assignment.id,
        idempotencyKey: `assign:${assignment.id}:user:${studentId}`,
      });

      if (typeof this.guardianRepo?.find === 'function') {
        const parentLinks = await this.guardianRepo.find({
          where: {
            studentId,
            institutionId: course.institutionId,
            status: GuardianStatus.APPROVED,
          },
        });
        for (const link of parentLinks) {
          await this.notificationsService.dispatch({
            userId: link.guardianId,
            courseId: course.id,
            category: NotificationCategory.NEW_ASSIGNMENT,
            title: `${course.name}: New Assignment (${assignment.title})`,
            body: assignment.dueAt
              ? `Assigned to your linked child · Due ${assignment.dueAt.toISOString()}`
              : `New ${assignment.type.toLowerCase()} posted for your linked child.`,
            referenceType: 'assignment',
            referenceId: assignment.id,
            idempotencyKey: `assign-parent:${assignment.id}:guardian:${link.guardianId}:stu:${studentId}`,
          });
        }
      }
    }
  }

  async updateAssignment(courseId: string, assignmentId: string, user: AuthUser, dto: UpdateAssignmentDto) {
    const course = await this.assertTeacher(courseId, user);
    const a = await this.assignRepo.findOne({ where: { id: assignmentId, courseId } });
    if (!a) throw new NotFoundException('Assignment not found');

    const wasPublished = a.status === AssignmentStatus.PUBLISHED;
    const prevDueMs = a.dueAt ? a.dueAt.getTime() : null;
    const prevSnapshot = {
      version: (a.contentHistory?.length ?? 0) + 1,
      title: a.title,
      instructions: a.instructions,
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      editedBy: user.id,
      editedAt: new Date().toISOString(),
    };
    a.contentHistory = [...(a.contentHistory ?? []), prevSnapshot];

    Object.assign(a, {
      ...(dto.title != null ? { title: dto.title.trim() } : {}),
      ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
      ...(dto.points !== undefined ? { points: dto.points } : {}),
      ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt ? new Date(dto.dueAt) : null } : {}),
      ...(dto.scheduledAt !== undefined ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null } : {}),
      ...(dto.status != null ? { status: dto.status } : {}),
      ...(dto.topicId !== undefined ? { topicId: dto.topicId } : {}),
      ...(dto.gradingCategoryId !== undefined ? { gradingCategoryId: dto.gradingCategoryId } : {}),
      ...(dto.rubricId !== undefined ? { rubricId: dto.rubricId } : {}),
      ...(dto.linkedExamId !== undefined ? { linkedExamId: dto.linkedExamId } : {}),
      ...(dto.allowUnsubmit != null ? { allowUnsubmit: dto.allowUnsubmit } : {}),
      ...(dto.allowResubmission != null ? { allowResubmission: dto.allowResubmission } : {}),
      ...(dto.allowLateSubmission != null ? { allowLateSubmission: dto.allowLateSubmission } : {}),
      ...(dto.maxAttempts !== undefined ? { maxAttempts: dto.maxAttempts } : {}),
    });

    if (!wasPublished && a.status === AssignmentStatus.PUBLISHED) {
      a.publishedAt = new Date();
    }

    const saved = await this.assignRepo.save(a);
    await this.firestoreDataset?.upsertAssignment(user.institutionId, saved);
    if (!wasPublished && saved.status === AssignmentStatus.PUBLISHED) {
      await this.seedSubmissionsAndNotify(course, saved);
    } else if (
      wasPublished &&
      dto.dueAt != null &&
      (saved.dueAt ? saved.dueAt.getTime() : null) !== prevDueMs &&
      typeof this.enrollmentRepo.find === 'function'
    ) {
      const studentEnrollments = await this.enrollmentRepo.find({
        where: { courseId: course.id, role: EnrollmentRole.STUDENT },
      });
      const dueStr = saved.dueAt ? saved.dueAt.toISOString() : 'No deadline';
      for (const st of studentEnrollments) {
        await this.notificationsService.dispatch({
          userId: st.userId,
          courseId: course.id,
          category: NotificationCategory.UPCOMING_DEADLINE,
          title: `Deadline updated: ${saved.title}`,
          body: `Updated deadline: ${dueStr}`,
          referenceType: 'assignment',
          referenceId: saved.id,
          idempotencyKey: `due-change:${saved.id}:${st.userId}:${saved.dueAt ? saved.dueAt.getTime() : 'none'}`,
        });
      }
    }
    return saved;
  }

  async reusePost(targetCourseId: string, sourceAssignmentId: string, user: AuthUser) {
    await this.assertTeacher(targetCourseId, user);
    const src = await this.assignRepo.findOne({
      where: { id: sourceAssignmentId },
      relations: { course: true, attachments: true },
    });
    if (!src || src.course.institutionId !== user.institutionId) {
      throw new NotFoundException('Source post not found in your institution');
    }

    return this.createAssignment(targetCourseId, user, {
      type: src.type,
      title: src.title,
      instructions: src.instructions ?? undefined,
      points: src.points ? Number(src.points) : null,
      status: AssignmentStatus.DRAFT,
      individualCopies: src.individualCopies,
      questionOptions: src.questionOptions ?? undefined,
      attachments: src.attachments?.map((att) => ({
        fileObjectId: att.fileObjectId ?? undefined,
        url: att.url ?? undefined,
        attachmentType: att.attachmentType,
        displayName: att.displayName ?? undefined,
      })),
    });
  }

  async deleteAssignment(courseId: string, assignmentId: string, user: AuthUser) {
    const course = await this.assertTeacher(courseId, user);
    const a = await this.assignRepo.findOne({ where: { id: assignmentId, courseId } });
    if (!a) throw new NotFoundException('Assignment not found');
    const isAdmin = user.roles.includes(RoleName.ADMIN) || user.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (a.createdBy !== user.id && course.ownerId !== user.id && !isAdmin) {
      throw new ForbiddenException('Teachers can only delete their own assignments');
    }
    a.status = AssignmentStatus.ARCHIVED;
    await this.assignRepo.save(a);
    return { archived: true };
  }

  async listAssignmentComments(courseId: string, assignmentId: string, user: AuthUser) {
    await this.getAssignment(courseId, assignmentId, user);
    const comments = await this.commentRepo.find({
      where: { assignmentId, isPrivate: false },
      relations: { author: true },
      order: { createdAt: 'ASC' },
    });
    return comments.map((c) => ({
      id: c.id,
      content: c.content,
      authorId: c.authorId,
      authorName: c.author?.displayName,
      isPrivate: c.isPrivate,
      createdAt: c.createdAt,
    }));
  }

  async addAssignmentComment(courseId: string, assignmentId: string, user: AuthUser, content: string) {
    if (!content?.trim()) {
      throw new BadRequestException('Comment content is required');
    }
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    await this.getAssignment(courseId, assignmentId, user);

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
        throw new ForbiddenException('Class comments are restricted to teachers');
      }
      const inst = typeof this.instRepo?.findOne === 'function'
        ? await this.instRepo.findOne({ where: { id: user.institutionId } })
        : null;
      if (inst?.settings?.communicationPolicies?.groupDiscussionsEnabled === false) {
        throw new ForbiddenException('Group discussions are disabled by School Administrator');
      }
      const classPerms = course.settings?.classroomPermissions || {};
      if (classPerms.studentComments === false || classPerms.discussionParticipation === false) {
        throw new ForbiddenException('Student comments are disabled in this classroom');
      }
    }

    const saved = await this.commentRepo.save(
      this.commentRepo.create({
        assignmentId,
        authorId: user.id,
        content: content.trim(),
        isPrivate: false,
      }),
    );

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'ASSIGNMENT_CLASS_COMMENT',
      resourceType: 'assignment',
      resourceId: assignmentId,
    });

    return {
      id: saved.id,
      content: saved.content,
      authorId: saved.authorId,
      isPrivate: saved.isPrivate,
      createdAt: saved.createdAt,
    };
  }

  async toggleBookmark(assignmentId: string, user: AuthUser, dto: BookmarkDto) {
    const existing = await this.bookmarkRepo.findOne({ where: { userId: user.id, assignmentId } });
    if (existing) {
      existing.isFavourite = dto.isFavourite ?? !existing.isFavourite;
      if (dto.folderName !== undefined) existing.folderName = dto.folderName;
      return this.bookmarkRepo.save(existing);
    }
    return this.bookmarkRepo.save(
      this.bookmarkRepo.create({
        userId: user.id,
        assignmentId,
        isFavourite: dto.isFavourite ?? true,
        folderName: dto.folderName ?? null,
      }),
    );
  }

  async listExtensions(courseId: string, assignmentId: string, user: AuthUser) {
    await this.assertTeacher(courseId, user);
    return this.assignStudentRepo.find({
      where: { assignmentId },
      relations: { student: true },
    });
  }

  async getContentHistory(courseId: string, assignmentId: string, user: AuthUser) {
    const a = await this.getAssignment(courseId, assignmentId, user);
    return {
      assignmentId: a.id,
      currentVersion: (a.contentHistory?.length ?? 0) + 1,
      currentTitle: a.title,
      history: a.contentHistory ?? [],
    };
  }

  async grantExtension(courseId: string, assignmentId: string, user: AuthUser, dto: GrantExtensionDto) {
    await this.assertTeacher(courseId, user);
    const assignment = await this.assignRepo.findOne({ where: { id: assignmentId, courseId } });
    if (!assignment) throw new NotFoundException('Assignment not found');

    let row = await this.assignStudentRepo.findOne({
      where: { assignmentId, studentId: dto.studentId },
    });
    if (!row) {
      row = this.assignStudentRepo.create({
        assignmentId,
        studentId: dto.studentId,
      });
    }
    row.extendedDueAt = new Date(dto.extendedDueAt);
    row.extensionReason = dto.reason?.trim() || null;
    await this.assignStudentRepo.save(row);

    await this.notificationsService.dispatch({
      userId: dto.studentId,
      courseId,
      category: NotificationCategory.UPCOMING_DEADLINE,
      title: `Deadline extended: ${assignment.title}`,
      body: `New deadline: ${row.extendedDueAt.toISOString()}${row.extensionReason ? ` (${row.extensionReason})` : ''}`,
      referenceType: 'assignment',
      referenceId: assignmentId,
      idempotencyKey: `ext:${assignmentId}:${dto.studentId}:${row.extendedDueAt.getTime()}`,
    });

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'ASSIGNMENT_EXTENSION_GRANTED',
      resourceType: 'assignment',
      resourceId: assignmentId,
      details: { studentId: dto.studentId, extendedDueAt: row.extendedDueAt },
    });

    return row;
  }

  @Cron('* * * * *')
  async publishScheduledAssignments() {
    const due = await this.assignRepo.find({
      where: { status: AssignmentStatus.SCHEDULED, scheduledAt: LessThanOrEqual(new Date()) },
      relations: { course: true },
    });
    for (const a of due) {
      a.status = AssignmentStatus.PUBLISHED;
      a.publishedAt = new Date();
      await this.assignRepo.save(a);
      if (a.course) {
        await this.seedSubmissionsAndNotify(a.course, a);
      }
    }
  }
}
