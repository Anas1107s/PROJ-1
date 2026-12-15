import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { DataSource, In, LessThan, Repository } from 'typeorm';
import { IsArray, IsBoolean, IsDateString, IsInt, IsOptional, IsString, IsUUID } from 'class-validator';

import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { SubmissionVersion } from '../../database/entities/submission-version.entity';
import { SubmissionAttachment } from '../../database/entities/submission-attachment.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { AssignmentStudent } from '../../database/entities/assignment-student.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Comment } from '../../database/entities/comment.entity';
import { FileObject } from '../../database/entities/file-object.entity';
import { NotificationCategory } from '../../database/entities/notification.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { RbacService } from '../rbac/rbac.service';
import { assertValidSubmissionTransition } from './submission-state-machine';
import { computeAdvisorySimilarityReport } from './similarity.util';

export class SaveSubmissionDraftDto {
  @IsOptional() @IsString() textResponse?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) fileObjectIds?: string[];
  @IsOptional() @IsInt() expectedVersion?: number;
  @IsOptional() @IsDateString() expectedAssignmentUpdatedAt?: string;
}

export class TurnInSubmissionDto {
  @IsOptional() @IsString() textResponse?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) fileObjectIds?: string[];
  @IsOptional() @IsBoolean() markAsDone?: boolean;
  @IsOptional() @IsString() idempotencyKey?: string;
  @IsOptional() @IsInt() expectedVersion?: number;
  @IsOptional() @IsDateString() expectedAssignmentUpdatedAt?: string;
}

export class PrivateCommentDto {
  @IsString() content: string;
}

@Injectable()
export class SubmissionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Submission) private readonly subRepo: Repository<Submission>,
    @InjectRepository(SubmissionVersion) private readonly versionRepo: Repository<SubmissionVersion>,
    @InjectRepository(SubmissionAttachment) private readonly subAttRepo: Repository<SubmissionAttachment>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Comment) private readonly commentRepo: Repository<Comment>,
    @InjectRepository(FileObject) private readonly fileRepo: Repository<FileObject>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() private readonly rbacService?: RbacService,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  private async ensureStudentInCourse(assignment: Assignment, user: AuthUser) {
    if (assignment.course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }
    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId: assignment.courseId, userId: user.id },
    });
    if (!enrollment) {
      throw new ForbiddenException('You are not enrolled in this class');
    }
    return enrollment;
  }

  /**
   * Student retrieves ONLY their own submission (never another student's!).
   */
  async getMySubmission(courseId: string, assignmentId: string, user: AuthUser) {
    const assignment = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { course: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.ensureStudentInCourse(assignment, user);

    let sub = await this.subRepo.findOne({
      where: { assignmentId, studentId: user.id },
      relations: { attachments: { fileObject: true }, versions: true, grade: true, comments: { author: true } },
    });

    if (!sub) {
      sub = this.subRepo.create({
        assignmentId,
        studentId: user.id,
        status: SubmissionStatus.ASSIGNED,
      });
      await this.subRepo.save(sub);
      sub.attachments = [];
      sub.versions = [];
      sub.comments = [];
    }

    const immediateMarks = assignment.course?.settings?.classroomPermissions?.immediateMarksVisibility === true;
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      assignment.course?.ownerId === user.id;
    if (!isTeacher && sub.status !== SubmissionStatus.RETURNED && !immediateMarks) {
      (sub as any).grade = null;
    }

    return sub;
  }

  /**
   * Retrieve a specific submission by ID with strict IDOR protection:
   * - Student can ONLY read their own submission.
   * - Teacher/Co-teacher/Admin must belong to that course & institution.
   */
  async getSubmissionById(submissionId: string, user: AuthUser) {
    const sub = await this.subRepo.findOne({
      where: { id: submissionId },
      relations: { assignment: { course: true, rubric: { criteria: { levels: true } } }, student: true, attachments: { fileObject: true }, versions: true, grade: { history: true }, comments: { author: true } },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    if (sub.assignment.course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }

    if (sub.studentId === user.id) {
      const immediateMarks =
        sub.assignment.course?.settings?.classroomPermissions?.immediateMarksVisibility === true;
      if (sub.status !== SubmissionStatus.RETURNED && !immediateMarks) {
        (sub as any).grade = null;
      }
      return sub;
    }

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId: sub.assignment.courseId, userId: user.id },
    });
    const isTeacherOrAdmin =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    if (!isTeacherOrAdmin) {
      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        eventType: 'IDOR_SUBMISSION_READ_BLOCKED',
        resourceType: 'submission',
        resourceId: submissionId,
      });
      throw new ForbiddenException('Access denied: you cannot view another student\'s private submission');
    }

    // Move SUBMITTED -> TO_REVIEW when teacher opens it
    if (sub.status === SubmissionStatus.SUBMITTED || sub.status === SubmissionStatus.RESUBMITTED) {
      sub.status = SubmissionStatus.TO_REVIEW;
      await this.subRepo.save(sub);
    }

    return sub;
  }

  /**
   * Teacher lists all submissions for an assignment (with status filter).
   */
  async listForAssignment(
    courseId: string,
    assignmentId: string,
    user: AuthUser,
    statusFilter?: SubmissionStatus,
  ) {
    const assignment = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { course: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: user.id },
    });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) {
      throw new ForbiddenException('Only teachers can view all student submissions');
    }

    const qb = this.subRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.student', 'student')
      .leftJoinAndSelect('s.grade', 'grade')
      .leftJoinAndSelect('s.attachments', 'attachments')
      .leftJoinAndSelect('attachments.fileObject', 'fileObject')
      .where('s.assignmentId = :assignmentId', { assignmentId })
      .orderBy('student.displayName', 'ASC');

    if (statusFilter) {
      qb.andWhere('s.status = :statusFilter', { statusFilter });
    }
    return qb.getMany();
  }

  async saveDraft(courseId: string, assignmentId: string, user: AuthUser, dto: SaveSubmissionDraftDto) {
    const assignment = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { course: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.ensureStudentInCourse(assignment, user);

    if (
      dto.expectedAssignmentUpdatedAt &&
      assignment.updatedAt.getTime() > new Date(dto.expectedAssignmentUpdatedAt).getTime() + 1000
    ) {
      throw new ConflictException(
        'Assignment instructions or due date changed on the server while you were offline. Refresh and review before saving.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      let sub = await manager.findOne(Submission, {
        where: { assignmentId, studentId: user.id },
      });
      if (!sub) {
        sub = manager.create(Submission, {
          assignmentId,
          studentId: user.id,
          status: SubmissionStatus.IN_PROGRESS,
        });
      } else if (dto.expectedVersion != null && sub.version !== dto.expectedVersion) {
        throw new ConflictException(
          `Offline conflict: server submission is v${sub.version} while your draft was based on v${dto.expectedVersion}. Refresh before saving.`,
        );
      }

      if (
        sub.status === SubmissionStatus.SUBMITTED ||
        sub.status === SubmissionStatus.TO_REVIEW ||
        sub.status === SubmissionStatus.GRADED
      ) {
        throw new BadRequestException('Cannot edit draft while submission is turned in; unsubmit first if allowed');
      }
      if (
        sub.status === SubmissionStatus.RECLAIMED &&
        assignment.course?.settings?.classroomPermissions?.studentEditing === false
      ) {
        throw new ForbiddenException('Editing submissions is disabled in this classroom');
      }

      assertValidSubmissionTransition(sub.status, SubmissionStatus.IN_PROGRESS);
      sub.status = SubmissionStatus.IN_PROGRESS;
      if (dto.textResponse !== undefined) sub.textResponse = dto.textResponse;
      await manager.save(sub);

      if (dto.fileObjectIds !== undefined) {
        await manager.delete(SubmissionAttachment, { submissionId: sub.id });
        for (const fid of dto.fileObjectIds) {
          const fileObj = await manager.findOne(FileObject, {
            where: { id: fid, uploadedBy: user.id, institutionId: user.institutionId },
          });
          if (!fileObj) {
            throw new ForbiddenException(`Invalid or unauthorized file attachment: ${fid}`);
          }
          await manager.save(
            manager.create(SubmissionAttachment, {
              submissionId: sub.id,
              fileObjectId: fid,
            }),
          );
        }
      }

      return manager.findOne(Submission, {
        where: { id: sub.id },
        relations: { attachments: { fileObject: true } },
      });
    });
  }

  /**
   * Authoritative Turn-In / Resubmit with:
   * - Idempotency key preventing duplicate submissions on network retries
   * - Server-clock deadline enforcement (NEVER trusting device clock)
   * - State machine validation
   * - Immutable SubmissionVersion snapshot
   */
  async turnIn(courseId: string, assignmentId: string, user: AuthUser, dto: TurnInSubmissionDto) {
    const assignment = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { course: true },
    });
    if (!assignment || assignment.status !== AssignmentStatus.PUBLISHED) {
      throw new NotFoundException('Published assignment not found');
    }
    await this.ensureStudentInCourse(assignment, user);

    // Server clock is authoritative! Also honor any teacher-granted individual deadline extension.
    const override =
      typeof this.dataSource?.getRepository === 'function'
        ? await this.dataSource.getRepository(AssignmentStudent).findOne({
            where: { assignmentId, studentId: user.id },
          })
        : null;
    const effectiveDue = override?.extendedDueAt ?? assignment.dueAt;
    const serverNow = new Date();
    const isPastDeadline = effectiveDue !== null && serverNow > effectiveDue;
    if (isPastDeadline && !assignment.allowLateSubmission) {
      throw new ForbiddenException('Submission deadline has passed (server time)');
    }

    if (
      dto.expectedAssignmentUpdatedAt &&
      assignment.updatedAt.getTime() > new Date(dto.expectedAssignmentUpdatedAt).getTime() + 1000
    ) {
      throw new ConflictException(
        'Conflict: the teacher updated this assignment after your offline draft was created. Refresh to review changes before turning in.',
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      let sub = await manager.findOne(Submission, {
        where: { assignmentId, studentId: user.id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!sub) {
        sub = manager.create(Submission, {
          assignmentId,
          studentId: user.id,
          status: SubmissionStatus.ASSIGNED,
        });
        await manager.save(sub);
      }

      // Idempotency check: prevent duplicate submission versions on retry
      if (dto.idempotencyKey && sub.lastIdempotencyKey === dto.idempotencyKey) {
        return sub;
      }

      if (dto.expectedVersion != null && sub.version !== dto.expectedVersion) {
        throw new ConflictException(
          `Offline conflict: submission changed on another device or was updated by teacher (server v${sub.version}, local v${dto.expectedVersion}). Refresh and review before resubmitting.`,
        );
      }

      const targetStatus =
        sub.status === SubmissionStatus.RETURNED
          ? SubmissionStatus.RESUBMITTED
          : SubmissionStatus.SUBMITTED;

      if (sub.status === SubmissionStatus.RETURNED) {
        if (!assignment.allowResubmission) {
          throw new ForbiddenException('Resubmission is disabled for this assignment');
        }
        if (this.rbacService) {
          await this.rbacService.assertUserHasPermissions(user, ['assignments.resubmit']);
        }
      }

      assertValidSubmissionTransition(sub.status, targetStatus);

      if (dto.textResponse !== undefined) sub.textResponse = dto.textResponse;
      if (dto.markAsDone != null) sub.isMarkedDone = dto.markAsDone;

      if (dto.fileObjectIds !== undefined) {
        await manager.delete(SubmissionAttachment, { submissionId: sub.id });
        for (const fid of dto.fileObjectIds) {
          const fileObj = await manager.findOne(FileObject, {
            where: { id: fid, uploadedBy: user.id, institutionId: user.institutionId },
          });
          if (!fileObj) {
            throw new ForbiddenException(`Invalid or unauthorized file attachment: ${fid}`);
          }
          await manager.save(
            manager.create(SubmissionAttachment, { submissionId: sub.id, fileObjectId: fid }),
          );
        }
      }

      const attachments = await manager.find(SubmissionAttachment, {
        where: { submissionId: sub.id },
        relations: { fileObject: true },
      });

      const versionCount = await manager.count(SubmissionVersion, {
        where: { submissionId: sub.id },
      });

      if (assignment.maxAttempts != null && versionCount >= assignment.maxAttempts) {
        throw new ForbiddenException(
          `Maximum submission attempts (${assignment.maxAttempts}) reached for this assignment`,
        );
      }

      const version = manager.create(SubmissionVersion, {
        submissionId: sub.id,
        versionNumber: versionCount + 1,
        textResponse: sub.textResponse,
        attachmentSnapshot: attachments.map((att) => ({
          fileObjectId: att.fileObjectId,
          originalName: att.fileObject?.originalName,
          sha256Hash: att.fileObject?.sha256Hash,
        })),
        turnedInAt: serverNow,
      });
      await manager.save(version);

      sub.status = targetStatus;
      sub.isLate = isPastDeadline;
      sub.turnedInAt = serverNow;
      if (dto.idempotencyKey) sub.lastIdempotencyKey = dto.idempotencyKey;
      await manager.save(sub);

      return sub;
    });

    await this.firestoreDataset?.upsertSubmission(user.institutionId, courseId, saved);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'SUBMISSION_TURNED_IN',
      resourceType: 'submission',
      resourceId: saved.id,
      details: { assignmentId, isLate: saved.isLate },
    });

    return this.getMySubmission(courseId, assignmentId, user);
  }

  async unsubmit(courseId: string, assignmentId: string, user: AuthUser) {
    const assignment = await this.assignRepo.findOne({
      where: { id: assignmentId, courseId },
      relations: { course: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.ensureStudentInCourse(assignment, user);

    if (!assignment.allowUnsubmit) {
      throw new ForbiddenException('Unsubmit is not permitted for this assignment');
    }
    if (assignment.course?.settings?.classroomPermissions?.studentEditing === false) {
      throw new ForbiddenException('Submission editing is disabled in this classroom');
    }
    if (assignment.dueAt && new Date() > assignment.dueAt && !assignment.allowLateSubmission) {
      throw new ForbiddenException('Cannot unsubmit after deadline');
    }

    const sub = await this.subRepo.findOne({
      where: { assignmentId, studentId: user.id },
    });
    if (!sub) throw new NotFoundException('Submission not found');

    assertValidSubmissionTransition(sub.status, SubmissionStatus.RECLAIMED);
    sub.status = SubmissionStatus.RECLAIMED;
    await this.subRepo.save(sub);
    await this.firestoreDataset?.upsertSubmission(user.institutionId, courseId, sub);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'SUBMISSION_RECLAIMED',
      resourceType: 'submission',
      resourceId: sub.id,
    });

    return sub;
  }

  async addPrivateComment(submissionId: string, user: AuthUser, dto: PrivateCommentDto) {
    const sub = await this.getSubmissionById(submissionId, user);
    const comment = this.commentRepo.create({
      authorId: user.id,
      submissionId: sub.id,
      content: dto.content,
      isPrivate: true,
    });
    const saved = await this.commentRepo.save(comment);

    const recipientId = user.id === sub.studentId ? sub.assignment.createdBy : sub.studentId;
    await this.notificationsService.dispatch({
      userId: recipientId,
      courseId: sub.assignment.courseId,
      category: NotificationCategory.NEW_COMMENT,
      title: `Private comment on ${sub.assignment.title}`,
      body: dto.content.slice(0, 120),
      referenceType: 'submission',
      referenceId: sub.id,
      idempotencyKey: `comment:${saved.id}:user:${recipientId}`,
    });

    return saved;
  }

  async analyzeSimilarity(submissionId: string, user: AuthUser) {
    const sub = await this.getSubmissionById(submissionId, user);
    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId: sub.assignment.courseId, userId: user.id },
    });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) {
      throw new ForbiddenException('Only teachers can run advisory similarity checks');
    }

    if (!sub.textResponse) {
      return { submissionId, matches: [], note: 'No text response to compare' };
    }

    const peers = await this.subRepo.find({
      where: { assignmentId: sub.assignmentId },
      relations: { student: true },
    });
    const peerTexts = peers
      .filter((p) => p.id !== sub.id && p.textResponse && p.textResponse.trim().length > 0)
      .map((p) => ({
        submissionId: p.id,
        studentName: p.student?.displayName || 'Student',
        text: p.textResponse!,
      }));

    const matches = computeAdvisorySimilarityReport(sub.textResponse, peerTexts);
    if (matches.length > 0) {
      sub.similarityScore = matches[0].advisoryScorePercent;
      await this.subRepo.save(sub);
    }

    return {
      submissionId,
      topAdvisoryScorePercent: matches[0]?.advisoryScorePercent ?? 0,
      matches,
    };
  }

  /**
   * Background job: marks overdue ASSIGNED/IN_PROGRESS/RECLAIMED submissions as MISSING.
   */
  @Cron('*/5 * * * *')
  async markMissingSubmissions() {
    const now = new Date();
    const overdueAssignments = await this.assignRepo.find({
      where: { status: AssignmentStatus.PUBLISHED, dueAt: LessThan(now) },
    });

    for (const a of overdueAssignments) {
      const openSubs = await this.subRepo.find({
        where: {
          assignmentId: a.id,
          status: In([SubmissionStatus.ASSIGNED, SubmissionStatus.IN_PROGRESS, SubmissionStatus.RECLAIMED]),
        },
      });
      for (const s of openSubs) {
        s.status = SubmissionStatus.MISSING;
        await this.subRepo.save(s);
        await this.notificationsService.dispatch({
          userId: s.studentId,
          courseId: a.courseId,
          category: NotificationCategory.MISSING_ASSIGNMENT,
          title: `Missing: ${a.title}`,
          body: 'The due date for this assignment has passed.',
          referenceType: 'assignment',
          referenceId: a.id,
          idempotencyKey: `missing:${a.id}:user:${s.studentId}`,
        });

        if (typeof this.guardianRepo?.find === 'function') {
          const parentLinks = await this.guardianRepo.find({
            where: { studentId: s.studentId, status: GuardianStatus.APPROVED },
          });
          for (const link of parentLinks) {
            await this.notificationsService.dispatch({
              userId: link.guardianId,
              courseId: a.courseId,
              category: NotificationCategory.MISSING_ASSIGNMENT,
              title: `Missing Work Alert: ${a.title}`,
              body: `Your linked student has a missing assignment ("${a.title}").`,
              referenceType: 'assignment',
              referenceId: a.id,
              idempotencyKey: `missing-parent:${a.id}:guardian:${link.guardianId}:stu:${s.studentId}`,
            });
          }
        }
      }
    }
  }
}
