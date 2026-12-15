import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  IsArray, IsBoolean, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';

import { Grade } from '../../database/entities/grade.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { GradingCategory } from '../../database/entities/grading-category.entity';
import { RubricScore } from '../../database/entities/rubric-score.entity';
import { CommentBankEntry } from '../../database/entities/comment-bank-entry.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Assignment, AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { Course, GradingMode, MissingWorkPolicy } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { NotificationCategory } from '../../database/entities/notification.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { computeStudentCourseGrade } from './gradebook.util';

export class RubricScoreInputDto {
  @IsUUID() criterionId: string;
  @IsOptional() @IsUUID() levelId?: string | null;
  @IsNumber() @Min(0) score: number;
}

export class EnterGradeDto {
  @IsOptional() @IsNumber() @Min(0) earnedPoints?: number | null;
  @IsOptional() @IsBoolean() isExcused?: boolean;
  @IsOptional() @IsString() changeReason?: string;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => RubricScoreInputDto)
  rubricScores?: RubricScoreInputDto[];
}

export class ReturnSubmissionDto {
  @IsOptional() @IsBoolean() withoutGrade?: boolean;
}

export class CreateGradingCategoryDto {
  @IsString() name: string;
  @IsNumber() @Min(0) @Max(100) weight: number;
}

export class UpdateGradingSettingsDto {
  @IsOptional() @IsEnum(GradingMode) gradingMode?: GradingMode;
  @IsOptional() @IsEnum(MissingWorkPolicy) missingWorkPolicy?: MissingWorkPolicy;
}

export class CreateCommentBankDto {
  @IsString() content: string;
}

@Injectable()
export class GradingService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Grade) private readonly gradeRepo: Repository<Grade>,
    @InjectRepository(GradeHistory) private readonly historyRepo: Repository<GradeHistory>,
    @InjectRepository(GradingCategory) private readonly catRepo: Repository<GradingCategory>,
    @InjectRepository(RubricScore) private readonly rubricScoreRepo: Repository<RubricScore>,
    @InjectRepository(CommentBankEntry) private readonly bankRepo: Repository<CommentBankEntry>,
    @InjectRepository(Submission) private readonly subRepo: Repository<Submission>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  private async assertTeacherForCourse(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    if (course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }
    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: user.id },
    });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    if (!isTeacher) {
      throw new ForbiddenException('Only authorized teachers can enter or modify grades');
    }
    return course;
  }

  /**
   * Grade or update a student's submission with full transaction, append-only GradeHistory, and AuditEvent.
   * Students are strictly rejected here (even if they forge a request).
   */
  async gradeSubmission(submissionId: string, user: AuthUser, dto: EnterGradeDto) {
    const sub = await this.subRepo.findOne({
      where: { id: submissionId },
      relations: { assignment: { course: true } },
    });
    if (!sub) throw new NotFoundException('Submission not found');

    await this.assertTeacherForCourse(sub.assignment.courseId, user);

    let computedPoints = dto.earnedPoints ?? null;
    if (dto.rubricScores && dto.rubricScores.length > 0 && computedPoints === null) {
      computedPoints = dto.rubricScores.reduce((acc, r) => acc + r.score, 0);
    }

    if (
      computedPoints !== null &&
      sub.assignment.points !== null &&
      computedPoints > Number(sub.assignment.points) * 2
    ) {
      throw new BadRequestException('Entered score exceeds reasonable bounds for this assignment');
    }

    const grade = await this.dataSource.transaction(async (manager) => {
      let existing = await manager.findOne(Grade, { where: { submissionId } });
      const oldPoints = existing ? (existing.earnedPoints !== null ? Number(existing.earnedPoints) : null) : null;

      if (!existing) {
        existing = manager.create(Grade, {
          submissionId,
          graderId: user.id,
          earnedPoints: computedPoints,
          isExcused: dto.isExcused ?? false,
        });
      } else {
        existing.graderId = user.id;
        if (dto.earnedPoints !== undefined || computedPoints !== null) {
          existing.earnedPoints = computedPoints;
        }
        if (dto.isExcused != null) {
          existing.isExcused = dto.isExcused;
        }
      }
      await manager.save(existing);

      // Append GradeHistory record
      await manager.save(
        manager.create(GradeHistory, {
          gradeId: existing.id,
          graderId: user.id,
          oldPoints,
          newPoints: existing.earnedPoints !== null ? Number(existing.earnedPoints) : null,
          changeReason: dto.changeReason ?? null,
        }),
      );

      // Save RubricScores if provided
      if (dto.rubricScores?.length) {
        await manager.delete(RubricScore, { submissionId });
        for (const rs of dto.rubricScores) {
          await manager.save(
            manager.create(RubricScore, {
              submissionId,
              criterionId: rs.criterionId,
              levelId: rs.levelId ?? null,
              score: rs.score,
            }),
          );
        }
      }

      sub.status = SubmissionStatus.GRADED;
      await manager.save(sub);

      return existing;
    });

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'GRADE_MODIFIED',
      resourceType: 'grade',
      resourceId: grade.id,
      details: {
        submissionId,
        assignmentId: sub.assignmentId,
        studentId: sub.studentId,
        earnedPoints: grade.earnedPoints,
        isExcused: grade.isExcused,
      },
    });

    await this.firestoreDataset?.upsertGrade(user.institutionId, sub.assignment.courseId, sub.assignmentId, grade);

    const immediateMarks =
      sub.assignment.course?.settings?.classroomPermissions?.immediateMarksVisibility === true;
    if (immediateMarks && sub.studentId !== user.id) {
      await this.notificationsService.dispatch({
        userId: sub.studentId,
        courseId: sub.assignment.courseId,
        category: NotificationCategory.GRADE_PUBLISHED,
        title: `Evaluated: ${sub.assignment.title}`,
        body: grade.earnedPoints !== undefined && grade.earnedPoints !== null
          ? `Marks: ${grade.earnedPoints} / ${sub.assignment.points ?? 'Ungraded'}${dto.changeReason ? ` · ${dto.changeReason}` : ''}`
          : 'Your submission has been evaluated.',
        referenceType: 'submission',
        referenceId: sub.id,
        idempotencyKey: `eval:${sub.id}:${grade.updatedAt ? new Date(grade.updatedAt).getTime() : Date.now()}`,
      });
    }

    return grade;
  }

  async returnSubmission(submissionId: string, user: AuthUser, dto: ReturnSubmissionDto) {
    const sub = await this.subRepo.findOne({
      where: { id: submissionId },
      relations: { assignment: true, grade: true },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    await this.assertTeacherForCourse(sub.assignment.courseId, user);

    if (!dto.withoutGrade && !sub.grade && sub.assignment.points !== null) {
      throw new BadRequestException('Enter a grade first, or choose "Return without grade"');
    }

    sub.status = SubmissionStatus.RETURNED;
    sub.returnedAt = new Date();
    await this.subRepo.save(sub);
    await this.firestoreDataset?.upsertSubmission(user.institutionId, sub.assignment.courseId, sub);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'ASSIGNMENT_RETURNED',
      resourceType: 'submission',
      resourceId: sub.id,
      details: { withoutGrade: Boolean(dto.withoutGrade), studentId: sub.studentId },
    });

    await this.notificationsService.dispatch({
      userId: sub.studentId,
      courseId: sub.assignment.courseId,
      category: NotificationCategory.ASSIGNMENT_RETURNED,
      title: `Returned: ${sub.assignment.title}`,
      body: sub.grade?.earnedPoints !== undefined && sub.grade?.earnedPoints !== null
        ? `Grade: ${sub.grade.earnedPoints} / ${sub.assignment.points ?? 'Ungraded'}`
        : 'Your work has been returned by your teacher.',
      referenceType: 'submission',
      referenceId: sub.id,
      idempotencyKey: `return:${sub.id}:${sub.returnedAt.getTime()}`,
    });

    if (typeof this.guardianRepo?.find === 'function') {
      const parentLinks = await this.guardianRepo.find({
        where: {
          studentId: sub.studentId,
          institutionId: user.institutionId,
          status: GuardianStatus.APPROVED,
        },
      });
      for (const link of parentLinks) {
        await this.notificationsService.dispatch({
          userId: link.guardianId,
          courseId: sub.assignment.courseId,
          category: NotificationCategory.ASSIGNMENT_RETURNED,
          title: `Feedback & Marks Published: ${sub.assignment.title}`,
          body: sub.grade?.earnedPoints !== undefined && sub.grade?.earnedPoints !== null
            ? `Your student received ${sub.grade.earnedPoints} / ${sub.assignment.points ?? 'Ungraded'}`
            : 'Teacher feedback has been published for your student.',
          referenceType: 'submission',
          referenceId: sub.id,
          idempotencyKey: `return-parent:${sub.id}:${link.guardianId}:${sub.returnedAt.getTime()}`,
        });
      }
    }

    return sub;
  }

  async getGradeHistory(gradeId: string, user: AuthUser) {
    const grade = await this.gradeRepo.findOne({
      where: { id: gradeId },
      relations: { submission: { assignment: true } },
    });
    if (!grade) throw new NotFoundException('Grade not found');

    if (grade.submission.studentId !== user.id) {
      await this.assertTeacherForCourse(grade.submission.assignment.courseId, user);
    }

    return this.historyRepo.find({
      where: { gradeId },
      relations: { grader: true },
      order: { changedAt: 'DESC' },
    });
  }

  /**
   * Gradebook pivot table:
   * - Teachers/Admin see all students × assignments in the course
   * - Students see ONLY their own row!
   */
  async getGradebook(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    if (course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }

    const myEnrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: user.id },
    });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      myEnrollment?.role === EnrollmentRole.TEACHER ||
      myEnrollment?.role === EnrollmentRole.CO_TEACHER;

    const assignments = await this.assignRepo.find({
      where: { courseId, status: AssignmentStatus.PUBLISHED },
      order: { dueAt: 'ASC', createdAt: 'ASC' },
    });
    const gradableAssignments = assignments.filter((a) => a.type !== AssignmentType.MATERIAL);
    const categories = await this.catRepo.find({ where: { courseId } });

    const studentEnrollments = await this.enrollmentRepo.find({
      where: isTeacher
        ? { courseId, role: EnrollmentRole.STUDENT }
        : { courseId, userId: user.id },
      relations: { user: true },
      order: { enrolledAt: 'ASC' },
    });

    const submissions = await this.subRepo.find({
      where: gradableAssignments.length
        ? gradableAssignments.map((a) => ({ assignmentId: a.id }))
        : undefined,
      relations: { grade: true },
    });
    const subLookup = new Map<string, Submission>();
    for (const s of submissions) {
      subLookup.set(`${s.studentId}:${s.assignmentId}`, s);
    }

    const rows = studentEnrollments.map((se) => {
      const cells = gradableAssignments.map((a) => {
        const sub = subLookup.get(`${se.userId}:${a.id}`);
        // Students only see returned grades (or evaluated marks when immediateMarksVisibility is enabled)
        const immediateMarks = course.settings?.classroomPermissions?.immediateMarksVisibility === true;
        const visibleGrade =
          isTeacher || sub?.status === SubmissionStatus.RETURNED || immediateMarks
            ? sub?.grade?.earnedPoints !== undefined && sub?.grade?.earnedPoints !== null
              ? Number(sub.grade.earnedPoints)
              : null
            : null;
        return {
          assignmentId: a.id,
          submissionId: sub?.id ?? null,
          status: sub?.status ?? SubmissionStatus.ASSIGNED,
          earnedPoints: visibleGrade,
          possiblePoints: a.points ? Number(a.points) : null,
          isExcused: sub?.grade?.isExcused ?? false,
          categoryId: a.gradingCategoryId,
        };
      });

      const summary = computeStudentCourseGrade(
        cells.map((c) => ({
          assignmentId: c.assignmentId,
          possiblePoints: c.possiblePoints,
          categoryId: c.categoryId,
          earnedPoints: c.earnedPoints,
          isExcused: c.isExcused,
          submissionStatus: c.status,
        })),
        categories.map((cat) => ({
          categoryId: cat.id,
          name: cat.name,
          weight: Number(cat.weight),
        })),
        course.gradingMode,
        course.missingWorkPolicy,
      );

      return {
        studentId: se.userId,
        studentName: se.user?.displayName,
        studentEmail: se.user?.email,
        overallPercentage: summary.overallPercentage,
        totalEarned: summary.totalEarned,
        totalPossible: summary.totalPossible,
        categoryBreakdown: summary.categoryBreakdown,
        cells,
      };
    });

    return {
      courseId,
      gradingMode: course.gradingMode,
      missingWorkPolicy: course.missingWorkPolicy,
      categories,
      assignments: gradableAssignments.map((a) => ({
        id: a.id,
        title: a.title,
        points: a.points ? Number(a.points) : null,
        dueAt: a.dueAt,
        gradingCategoryId: a.gradingCategoryId,
      })),
      rows,
    };
  }

  private escapeCsvCell(raw: string): string {
    const clean = (raw ?? '').replace(/\r\n|\r|\n/g, ' ');
    const safe = /^[=+\-@\t]/.test(clean) ? `'${clean}` : clean;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  async exportGradebookCsv(courseId: string, user: AuthUser): Promise<string> {
    await this.assertTeacherForCourse(courseId, user);
    const gb = await this.getGradebook(courseId, user);

    const headers = [
      'Student Name',
      'Email',
      'Overall %',
      ...gb.assignments.map((a) => this.escapeCsvCell(`${a.title} (${a.points ?? 'Ungraded'})`)),
    ];

    const lines = [headers.join(',')];
    for (const row of gb.rows) {
      const vals = [
        this.escapeCsvCell(row.studentName || ''),
        this.escapeCsvCell(row.studentEmail || ''),
        row.overallPercentage !== null ? `${row.overallPercentage}` : '',
        ...row.cells.map((c) => (c.earnedPoints !== null ? `${c.earnedPoints}` : this.escapeCsvCell(c.status))),
      ];
      lines.push(vals.join(','));
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'GRADEBOOK_EXPORTED',
      resourceType: 'course',
      resourceId: courseId,
    });

    return lines.join('\n');
  }

  async updateGradingSettings(courseId: string, user: AuthUser, dto: UpdateGradingSettingsDto) {
    const course = await this.assertTeacherForCourse(courseId, user);
    if (dto.gradingMode) course.gradingMode = dto.gradingMode;
    if (dto.missingWorkPolicy) course.missingWorkPolicy = dto.missingWorkPolicy;
    return this.courseRepo.save(course);
  }

  async addGradingCategory(courseId: string, user: AuthUser, dto: CreateGradingCategoryDto) {
    await this.assertTeacherForCourse(courseId, user);
    const cat = this.catRepo.create({
      courseId,
      name: dto.name.trim(),
      weight: dto.weight,
    });
    return this.catRepo.save(cat);
  }

  async listCommentBank(courseId: string, user: AuthUser) {
    await this.assertTeacherForCourse(courseId, user);
    return this.bankRepo.find({ where: { courseId }, order: { createdAt: 'DESC' } });
  }

  async addCommentBankEntry(courseId: string, user: AuthUser, dto: CreateCommentBankDto) {
    await this.assertTeacherForCourse(courseId, user);
    return this.bankRepo.save(
      this.bankRepo.create({ courseId, createdBy: user.id, content: dto.content.trim() }),
    );
  }
}
