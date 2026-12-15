import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Assignment, AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { AttendanceRecord, AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { Exam, ExamStatus } from '../../database/entities/exam.entity';
import { ExamAttempt, AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import { SchoolAnnouncement } from '../../database/entities/school-admin.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { Comment } from '../../database/entities/comment.entity';
import { Notification, NotificationCategory } from '../../database/entities/notification.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { RbacService } from '../rbac/rbac.service';

export class LinkGuardianDto {
  @IsEmail() guardianEmail: string;
  @IsEmail() studentEmail: string;
  @IsOptional() @IsString() summaryFrequency?: string;
}

export class RequestGuardianDto {
  @IsEmail() studentEmail: string;
  @IsOptional() @IsString() summaryFrequency?: string;
}

export class GuardianConsentDto {
  @IsEnum([GuardianStatus.APPROVED, GuardianStatus.REVOKED])
  decision: GuardianStatus.APPROVED | GuardianStatus.REVOKED;
}

export class GuardianDirectMessageDto {
  @IsUUID() studentId: string;
  @IsUUID() teacherId: string;
  @IsUUID() courseId: string;
  @IsString() @MinLength(2) @MaxLength(160) subject: string;
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

@Injectable()
export class GuardianService {
  constructor(
    private readonly auditService: AuditService,
    @InjectRepository(GuardianRelationship) private readonly relRepo: Repository<GuardianRelationship>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Submission) private readonly subRepo: Repository<Submission>,
    @InjectRepository(Announcement) private readonly annRepo: Repository<Announcement>,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
    @Optional() @InjectRepository(UserRole) private readonly userRoleRepo?: Repository<UserRole>,
    @Optional() @InjectRepository(Course) private readonly courseRepo?: Repository<Course>,
    @Optional() @InjectRepository(AttendanceRecord) private readonly attRecordRepo?: Repository<AttendanceRecord>,
    @Optional() @InjectRepository(Exam) private readonly examRepo?: Repository<Exam>,
    @Optional() @InjectRepository(ExamAttempt) private readonly examAttemptRepo?: Repository<ExamAttempt>,
    @Optional() @InjectRepository(TimetableSlot) private readonly timetableRepo?: Repository<TimetableSlot>,
    @Optional() @InjectRepository(SchoolAnnouncement) private readonly schoolAnnRepo?: Repository<SchoolAnnouncement>,
    @Optional() @InjectRepository(GradeHistory) private readonly gradeHistoryRepo?: Repository<GradeHistory>,
    @Optional() @InjectRepository(Comment) private readonly commentRepo?: Repository<Comment>,
    @Optional() @InjectRepository(Notification) private readonly notificationRepo?: Repository<Notification>,
    @Optional() private readonly rbacService?: RbacService,
  ) {}

  async createOrApproveRelationship(user: AuthUser, dto: LinkGuardianDto) {
    const isAdmin =
      user.roles.includes(RoleName.ADMIN) ||
      user.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (!isAdmin && !user.roles.includes(RoleName.TEACHER)) {
      // Allow course-level teachers (whose global role may be STUDENT per Classroom model) to be checked by course enrollment
      const teachesAnyCourse = await this.enrollmentRepo.findOne({
        where: {
          userId: user.id,
          role: In([EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER]),
        },
      });
      if (!teachesAnyCourse) {
        throw new ForbiddenException('Only teachers or administrators can approve guardian links');
      }
    }

    const guardian = await this.userRepo.findOne({
      where: { email: dto.guardianEmail.toLowerCase(), institutionId: user.institutionId },
    });
    const student = await this.userRepo.findOne({
      where: { email: dto.studentEmail.toLowerCase(), institutionId: user.institutionId },
    });
    if (!guardian || !student) {
      throw new NotFoundException('Guardian or student not found in your institution');
    }
    if (guardian.id === student.id) {
      throw new BadRequestException('Guardian and student cannot be the same user');
    }

    if (typeof this.userRoleRepo?.find === 'function') {
      const targetRoles = await this.userRoleRepo.find({
        where: { userId: student.id, institutionId: user.institutionId },
      });
      if (targetRoles.length > 0 && !targetRoles.some((r) => r.roleName === RoleName.STUDENT)) {
        throw new ForbiddenException('Target account is not a student');
      }
    }

    if (typeof this.instRepo?.findOne === 'function') {
      const inst = await this.instRepo.findOne({ where: { id: user.institutionId } });
      if (inst?.settings?.allowMultipleGuardians === false) {
        const existingOther = await this.relRepo.find({
          where: { studentId: student.id, institutionId: user.institutionId, status: GuardianStatus.APPROVED },
        });
        if (existingOther.some((r) => r.guardianId !== guardian.id)) {
          throw new ForbiddenException('Institution policy allows only one approved guardian per student');
        }
      }
    }

    if (!isAdmin) {
      const studentEnrollments = await this.enrollmentRepo.find({
        where: { userId: student.id },
      });
      const studentCourseIds = studentEnrollments.map((e) => e.courseId);
      if (studentCourseIds.length === 0) {
        throw new ForbiddenException('You can only approve guardian links for students in a class you teach');
      }
      const sharedTeacherEnrollment = await this.enrollmentRepo.findOne({
        where: {
          userId: user.id,
          courseId: In(studentCourseIds),
          role: In([EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER]),
        },
      });
      if (!sharedTeacherEnrollment) {
        throw new ForbiddenException('You can only approve guardian links for students enrolled in your classes');
      }
    }

    let rel = await this.relRepo.findOne({
      where: { guardianId: guardian.id, studentId: student.id },
    });
    if (!rel) {
      rel = this.relRepo.create({
        guardianId: guardian.id,
        studentId: student.id,
        institutionId: user.institutionId,
        status: GuardianStatus.APPROVED,
        approvedBy: user.id,
        summaryFrequency: dto.summaryFrequency ?? 'WEEKLY',
      });
    } else {
      rel.status = GuardianStatus.APPROVED;
      rel.approvedBy = user.id;
    }
    const saved = await this.relRepo.save(rel);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'GUARDIAN_LINK_APPROVED',
      resourceType: 'guardian_relationship',
      resourceId: saved.id,
      details: { guardianId: guardian.id, studentId: student.id },
    });
    return saved;
  }

  async requestLink(user: AuthUser, dto: RequestGuardianDto) {
    const student = await this.userRepo.findOne({
      where: { email: dto.studentEmail.toLowerCase().trim(), institutionId: user.institutionId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in your institution');
    }
    if (student.id === user.id) {
      throw new BadRequestException('You cannot link your own account as a child');
    }
    if (typeof this.userRoleRepo?.find === 'function') {
      const targetRoles = await this.userRoleRepo.find({
        where: { userId: student.id, institutionId: user.institutionId },
      });
      if (targetRoles.length > 0 && !targetRoles.some((r) => r.roleName === RoleName.STUDENT)) {
        throw new ForbiddenException('Guardian link requests can only target registered student accounts');
      }
    }
    if (typeof this.instRepo?.findOne === 'function') {
      const inst = await this.instRepo.findOne({ where: { id: user.institutionId } });
      if (inst?.settings?.allowMultipleGuardians === false) {
        const existingOther = await this.relRepo.find({
          where: { studentId: student.id, institutionId: user.institutionId, status: GuardianStatus.APPROVED },
        });
        if (existingOther.some((r) => r.guardianId !== user.id)) {
          throw new ForbiddenException('Institution policy permits only one guardian per student');
        }
      }
    }
    let rel = await this.relRepo.findOne({
      where: { guardianId: user.id, studentId: student.id },
    });
    if (!rel) {
      rel = this.relRepo.create({
        guardianId: user.id,
        studentId: student.id,
        institutionId: user.institutionId,
        status: GuardianStatus.PENDING,
        summaryFrequency: dto.summaryFrequency ?? 'WEEKLY',
      });
    } else {
      rel.status = GuardianStatus.PENDING;
    }
    const saved = await this.relRepo.save(rel);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'GUARDIAN_CONSENT_REQUESTED',
      resourceType: 'guardian_relationship',
      resourceId: saved.id,
      details: { studentId: student.id },
    });
    return saved;
  }

  async listMyRequests(user: AuthUser) {
    return this.relRepo.find({
      where: [
        { studentId: user.id, institutionId: user.institutionId },
        { guardianId: user.id, institutionId: user.institutionId },
      ],
      relations: { guardian: true, student: true },
      order: { createdAt: 'DESC' },
    });
  }

  async respondConsent(relationshipId: string, user: AuthUser, decision: GuardianStatus.APPROVED | GuardianStatus.REVOKED) {
    const rel = await this.relRepo.findOne({
      where: { id: relationshipId, institutionId: user.institutionId },
    });
    if (!rel) throw new NotFoundException('Guardian link request not found');
    const isAdmin =
      user.roles.includes(RoleName.ADMIN) ||
      user.roles.includes(RoleName.PLATFORM_SUPER_ADMIN);
    if (rel.studentId !== user.id && !isAdmin) {
      throw new ForbiddenException('Only the student or an administrator can grant or revoke guardian consent');
    }
    if (
      !isAdmin &&
      decision === GuardianStatus.APPROVED &&
      typeof this.instRepo?.findOne === 'function'
    ) {
      const inst = await this.instRepo.findOne({ where: { id: user.institutionId } });
      if (inst?.settings?.requireAdminGuardianApproval === true) {
        throw new ForbiddenException('Administrator approval is required to activate guardian links');
      }
    }
    rel.status = decision;
    rel.approvedBy = user.id;
    const saved = await this.relRepo.save(rel);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'GUARDIAN_CONSENT_UPDATED',
      resourceType: 'guardian_relationship',
      resourceId: saved.id,
      details: { decision },
    });
    return saved;
  }

  /**
   * Restricted Guardian Progress Summary:
   * Shows ONLY missing work titles, upcoming deadlines, and recent class announcement titles.
   * NEVER exposes private student submission attachments, raw comments, or peer data.
   */
  async getProgressSummaries(user: AuthUser) {
    const links = await this.relRepo.find({
      where: { guardianId: user.id, status: GuardianStatus.APPROVED, institutionId: user.institutionId },
      relations: { student: true },
    });

    const summaries = [];
    const now = new Date();

    for (const link of links) {
      const enrollments = await this.enrollmentRepo.find({
        where: { userId: link.studentId },
        relations: { course: true },
      });
      const summaryEnabledCourses = enrollments
        .filter((e) => e.course && e.course.guardianSummariesEnabled)
        .map((e) => e.courseId);
      const allStudentCourseIds = enrollments.map((e) => e.courseId);
      const courseIds = summaryEnabledCourses.length > 0 ? summaryEnabledCourses : allStudentCourseIds;

      if (courseIds.length === 0) {
        summaries.push({
          studentId: link.studentId,
          studentName: link.student?.displayName,
          missingWork: [],
          upcomingDeadlines: [],
          recentClassActivity: [],
        });
        continue;
      }

      const missingSubs = await this.subRepo.find({
        where: { studentId: link.studentId, status: SubmissionStatus.MISSING },
        relations: { assignment: { course: true } },
      });

      const upcoming = await this.assignRepo
        .createQueryBuilder('a')
        .leftJoinAndSelect('a.course', 'c')
        .where('a.courseId IN (:...ids)', { ids: courseIds })
        .andWhere('a.status = :pub', { pub: AssignmentStatus.PUBLISHED })
        .andWhere('a.dueAt > :now', { now })
        .orderBy('a.dueAt', 'ASC')
        .take(10)
        .getMany();

      const recentActivity = await this.annRepo
        .createQueryBuilder('an')
        .leftJoinAndSelect('an.course', 'c')
        .where('an.courseId IN (:...ids)', { ids: courseIds })
        .andWhere('an.status = :pub', { pub: PostStatus.PUBLISHED })
        .orderBy('an.publishedAt', 'DESC')
        .take(10)
        .getMany();

      summaries.push({
        studentId: link.studentId,
        studentName: link.student?.displayName,
        missingWork: missingSubs.map((m) => ({
          courseName: m.assignment?.course?.name,
          title: m.assignment?.title,
          dueAt: m.assignment?.dueAt,
        })),
        upcomingDeadlines: upcoming.map((u) => ({
          courseName: u.course?.name,
          title: u.title,
          dueAt: u.dueAt,
        })),
        recentClassActivity: recentActivity.map((r) => ({
          courseName: r.course?.name,
          preview: r.content.slice(0, 120),
          publishedAt: r.publishedAt,
        })),
      });
    }

    return summaries;
  }

  /**
   * Authoritative parent-child relationship verification helper.
   * Never trusts client-supplied studentId without checking APPROVED link in the same institution.
   */
  async assertApprovedChild(guardianId: string, studentId: string, institutionId: string) {
    const link = await this.relRepo.findOne({
      where: {
        guardianId,
        studentId,
        institutionId,
        status: GuardianStatus.APPROVED,
      },
      relations: { student: true },
    });
    if (!link) {
      throw new ForbiddenException('Access denied: student is not an approved linked child');
    }
    return link;
  }

  async getGuardianDashboard(user: AuthUser, selectedStudentId?: string) {
    const links = await this.relRepo.find({
      where: {
        guardianId: user.id,
        status: GuardianStatus.APPROVED,
        institutionId: user.institutionId,
      },
      relations: { student: true },
      order: { createdAt: 'ASC' },
    });

    const childOverviews = await Promise.all(
      links.map((l) => this.buildChildOverview(user, l.studentId, l).catch(() => null)),
    );
    const validOverviews = childOverviews.filter((o): o is NonNullable<typeof o> => Boolean(o));

    const selected =
      (selectedStudentId ? validOverviews.find((o) => o.student.id === selectedStudentId) : null) ||
      validOverviews[0] ||
      null;

    const schoolAnnouncements =
      typeof this.schoolAnnRepo?.find === 'function'
        ? await this.schoolAnnRepo
            .find({
              where: { institutionId: user.institutionId },
              order: { isPinned: 'DESC', createdAt: 'DESC' },
              take: 15,
            })
            .then((rows) =>
              rows.filter((r) => ['ALL', 'PARENTS', 'GUARDIANS'].includes((r.audience || 'ALL').toUpperCase())),
            )
            .catch(() => [])
        : [];

    const [unreadNotifications, recentNotifications] =
      typeof this.notificationRepo?.count === 'function'
        ? await Promise.all([
            this.notificationRepo.count({ where: { userId: user.id, isRead: false } }).catch(() => 0),
            typeof this.notificationRepo.find === 'function'
              ? this.notificationRepo
                  .find({
                    where: { userId: user.id },
                    order: { createdAt: 'DESC' },
                    take: 6,
                  })
                  .catch(() => [])
              : Promise.resolve([]),
          ])
        : [0, []];

    return {
      linkedChildren: validOverviews.map((o) => ({
        studentId: o.student.id,
        displayName: o.student.displayName,
        email: o.student.email,
        avatarUrl: o.student.avatarUrl,
        attendanceRatePercent: o.attendance.attendanceRatePercent,
        averageScorePercent: o.academics.averageScorePercent,
        completionRatePercent: o.academics.completionRatePercent,
        missingCount: o.academics.missingCount,
        upcomingExamsCount: o.exams.upcomingExams.length,
      })),
      selectedChildOverview: selected,
      schoolAnnouncements,
      unreadNotifications,
      recentNotifications,
    };
  }

  async getChildOverview(user: AuthUser, studentId: string) {
    const link = await this.assertApprovedChild(user.id, studentId, user.institutionId);
    return this.buildChildOverview(user, studentId, link);
  }

  private async buildChildOverview(
    user: AuthUser,
    studentId: string,
    link: GuardianRelationship,
  ) {
    const perms = this.rbacService
      ? await this.rbacService.getEffectivePermissionsForUser(user)
      : null;
    const canAttendance = !perms || perms.has('parent.attendance.view');
    const canMarks = !perms || perms.has('parent.marks.view');
    const canAssignments = !perms || perms.has('parent.assignments.view');
    const canFeedback = !perms || perms.has('parent.feedback.view');

    const enrollments = await this.enrollmentRepo.find({
      where: { userId: studentId, role: EnrollmentRole.STUDENT },
      relations: { course: { owner: true } },
    });
    const activeCourses = enrollments
      .map((e) => e.course)
      .filter((c): c is Course => Boolean(c && c.institutionId === user.institutionId));
    const courseIds = activeCourses.map((c) => c.id);
    const courseMap = new Map(activeCourses.map((c) => [c.id, c]));

    // Authorized teachers per child course
    const courseTeachers =
      courseIds.length > 0
        ? await this.enrollmentRepo.find({
            where: {
              courseId: In(courseIds),
              role: In([EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER]),
            },
            relations: { user: true },
          })
        : [];
    const teacherMap = new Map<string, any>();
    for (const c of activeCourses) {
      if (c.owner) {
        teacherMap.set(`${c.ownerId}:${c.id}`, {
          teacherId: c.ownerId,
          displayName: c.owner.displayName,
          email: c.owner.email,
          courseId: c.id,
          courseName: c.name,
          subject: c.subject || c.name,
          role: 'TEACHER',
        });
      }
    }
    for (const ct of courseTeachers) {
      if (!ct.user) continue;
      const c = courseMap.get(ct.courseId);
      if (!c) continue;
      teacherMap.set(`${ct.userId}:${ct.courseId}`, {
        teacherId: ct.userId,
        displayName: ct.user.displayName,
        email: ct.user.email,
        courseId: ct.courseId,
        courseName: c.name,
        subject: c.subject || c.name,
        role: ct.role,
      });
    }

    const now = new Date();
    const [
      submissions,
      assignments,
      attRecords,
      exams,
      examAttempts,
      timetableSlots,
      classAnnouncements,
    ] = await Promise.all([
      courseIds.length > 0
        ? this.subRepo.find({
            where: { studentId },
            relations: { assignment: true, grade: true },
            order: { updatedAt: 'DESC' },
          })
        : Promise.resolve([]),
      courseIds.length > 0
        ? this.assignRepo.find({
            where: { courseId: In(courseIds), status: AssignmentStatus.PUBLISHED },
            relations: { attachments: { fileObject: true } },
            order: { dueAt: 'ASC', createdAt: 'DESC' },
          })
        : Promise.resolve([]),
      canAttendance && courseIds.length > 0 && typeof this.attRecordRepo?.find === 'function'
        ? this.attRecordRepo
            .find({
              where: { studentId },
              relations: { session: { course: true } },
              order: { recordedAt: 'DESC' },
            })
            .catch(() => [])
        : Promise.resolve([]),
      courseIds.length > 0 && typeof this.examRepo?.find === 'function'
        ? this.examRepo
            .find({
              where: { courseId: In(courseIds) },
              order: { startsAt: 'ASC' },
            })
            .catch(() => [])
        : Promise.resolve([]),
      canMarks && courseIds.length > 0 && typeof this.examAttemptRepo?.find === 'function'
        ? this.examAttemptRepo
            .find({
              where: { studentId },
              relations: { exam: true },
            })
            .catch(() => [])
        : Promise.resolve([]),
      courseIds.length > 0 && typeof this.timetableRepo?.find === 'function'
        ? this.timetableRepo
            .find({
              where: { courseId: In(courseIds) },
              relations: { course: true },
              order: { dayOfWeek: 'ASC', startTime: 'ASC' },
            })
            .catch(() => [])
        : Promise.resolve([]),
      courseIds.length > 0
        ? this.annRepo.find({
            where: { courseId: In(courseIds), status: PostStatus.PUBLISHED },
            relations: { course: true, author: true },
            order: { publishedAt: 'DESC' },
            take: 12,
          })
        : Promise.resolve([]),
    ]);

    const scopedSubs = submissions.filter((s) => s.assignment && courseMap.has(s.assignment.courseId));
    const scopedAtt = attRecords.filter((r) => r.session && courseMap.has(r.session.courseId));

    const present = scopedAtt.filter((r) => r.status === AttendanceStatus.PRESENT).length;
    const late = scopedAtt.filter((r) => r.status === AttendanceStatus.LATE).length;
    const absent = scopedAtt.filter((r) => r.status === AttendanceStatus.ABSENT).length;
    const excused = scopedAtt.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
    const attTotal = scopedAtt.length;
    const attendanceRatePercent = attTotal > 0 ? Math.round(((present + late) / attTotal) * 1000) / 10 : 100;

    const gradableSubs = scopedSubs;
    const completedCount = gradableSubs.filter((s) =>
      [
        SubmissionStatus.SUBMITTED,
        SubmissionStatus.TO_REVIEW,
        SubmissionStatus.GRADED,
        SubmissionStatus.RETURNED,
        SubmissionStatus.RESUBMITTED,
      ].includes(s.status),
    ).length;
    const missingSubs = gradableSubs.filter((s) => s.status === SubmissionStatus.MISSING);
    const completionRatePercent = gradableSubs.length
      ? Math.round((completedCount / gradableSubs.length) * 1000) / 10
      : 100;

    const visibleGradedSubs = canMarks
      ? gradableSubs.filter((s) => {
          if (!s.grade || s.grade.earnedPoints == null || !s.assignment?.points || Number(s.assignment.points) <= 0) {
            return false;
          }
          const immediate =
            courseMap.get(s.assignment.courseId)?.settings?.classroomPermissions?.immediateMarksVisibility === true;
          return s.status === SubmissionStatus.RETURNED || immediate;
        })
      : [];

    const averageScorePercent = visibleGradedSubs.length
      ? Math.round(
          (visibleGradedSubs.reduce(
            (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
            0,
          ) /
            visibleGradedSubs.length) *
            10,
        ) / 10
      : 0;

    const subjectPerformance = activeCourses.map((c) => {
      const cSubs = gradableSubs.filter((s) => s.assignment.courseId === c.id);
      const cGraded = visibleGradedSubs.filter((s) => s.assignment.courseId === c.id);
      const avg = cGraded.length
        ? Math.round(
            (cGraded.reduce(
              (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
              0,
            ) /
              cGraded.length) *
              10,
          ) / 10
        : null;
      return {
        courseId: c.id,
        courseName: c.name,
        subject: c.subject || c.name,
        averagePercent: canMarks ? avg : null,
        completedCount: cSubs.filter((s) =>
          [
            SubmissionStatus.SUBMITTED,
            SubmissionStatus.TO_REVIEW,
            SubmissionStatus.GRADED,
            SubmissionStatus.RETURNED,
            SubmissionStatus.RESUBMITTED,
          ].includes(s.status),
        ).length,
        totalCount: cSubs.length,
      };
    });

    const gradeTrend = visibleGradedSubs.slice(0, 12).map((s) => ({
      assignmentId: s.assignmentId,
      title: s.assignment.title,
      courseName: courseMap.get(s.assignment.courseId)?.name || 'Class',
      earnedPoints: Number(s.grade!.earnedPoints),
      possiblePoints: Number(s.assignment.points),
      percentage: Math.round((Number(s.grade!.earnedPoints) / Number(s.assignment.points)) * 1000) / 10,
      returnedAt: s.returnedAt,
    }));

    // Teacher feedback strictly for this child (NEVER expose peer data!)
    let teacherFeedback: any[] = [];
    if (canFeedback && gradableSubs.length > 0) {
      const subIds = gradableSubs.map((s) => s.id);
      const gradeIds = gradableSubs.map((s) => s.grade?.id).filter((id): id is string => Boolean(id));
      const [privateComments, gradeHistories] = await Promise.all([
        typeof this.commentRepo?.find === 'function'
          ? this.commentRepo
              .find({
                where: { submissionId: In(subIds), isPrivate: true },
                relations: { author: true },
                order: { createdAt: 'DESC' },
                take: 15,
              })
              .catch(() => [])
          : Promise.resolve([]),
        gradeIds.length > 0 && typeof this.gradeHistoryRepo?.find === 'function'
          ? this.gradeHistoryRepo
              .find({
                where: { gradeId: In(gradeIds) },
                relations: { grader: true },
                order: { changedAt: 'DESC' },
                take: 15,
              })
              .catch(() => [])
          : Promise.resolve([]),
      ]);
      const subById = new Map(gradableSubs.map((s) => [s.id, s]));
      const subByGradeId = new Map(gradableSubs.filter((s) => s.grade?.id).map((s) => [s.grade!.id, s]));

      teacherFeedback = [
        ...gradeHistories
          .filter((gh) => Boolean(gh.changeReason))
          .map((gh) => {
            const s = subByGradeId.get(gh.gradeId);
            return {
              assignmentTitle: s?.assignment?.title || 'Assignment',
              courseName: courseMap.get(s?.assignment?.courseId || '')?.name || 'Class',
              authorName: gh.grader?.displayName || 'Teacher',
              message: gh.changeReason!,
              createdAt: gh.changedAt,
            };
          }),
        ...privateComments
          .filter((c) => c.authorId !== studentId)
          .map((c) => {
            const s = c.submissionId ? subById.get(c.submissionId) : undefined;
            return {
              assignmentTitle: s?.assignment?.title || 'Assignment Comment',
              courseName: courseMap.get(s?.assignment?.courseId || '')?.name || 'Class',
              authorName: c.author?.displayName || 'Teacher',
              message: c.content,
              createdAt: c.createdAt,
            };
          }),
      ]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 12);
    }

    const upcomingExams = exams
      .filter((e) => e.status !== ExamStatus.DRAFT && e.endsAt > now)
      .map((e) => ({
        id: e.id,
        courseId: e.courseId,
        courseName: courseMap.get(e.courseId)?.name || 'Class',
        title: e.title,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        durationMinutes: e.durationMinutes,
        status: e.status,
      }));

    const releasedExamResults = canMarks
      ? examAttempts
          .filter(
            (ea) =>
              ea.exam &&
              courseMap.has(ea.exam.courseId) &&
              (ea.exam.status === ExamStatus.RESULTS_RELEASED || ea.status === AttemptStatus.RETURNED),
          )
          .map((ea) => ({
            examId: ea.examId,
            courseId: ea.exam.courseId,
            courseName: courseMap.get(ea.exam.courseId)?.name || 'Class',
            title: ea.exam.title,
            score: ea.finalScore ?? ea.autoScore,
            status: ea.status,
            submittedAt: ea.submittedAt,
          }))
      : [];

    const materials = assignments
      .filter((a) => a.type === AssignmentType.MATERIAL)
      .map((a) => {
        const allowVideo =
          courseMap.get(a.courseId)?.settings?.classroomPermissions?.recordedLectureAccess !== false;
        const safeAttachments = (a.attachments || []).filter((att) => {
          if (allowVideo) return true;
          const mime = att.fileObject?.mimeType || '';
          const url = (att.url || '').toLowerCase();
          return (
            !mime.startsWith('video/') &&
            !url.includes('youtube.com') &&
            !url.includes('youtu.be') &&
            !url.endsWith('.mp4')
          );
        });
        return {
          id: a.id,
          courseId: a.courseId,
          courseName: courseMap.get(a.courseId)?.name || 'Class',
          title: a.title,
          instructions: a.instructions,
          publishedAt: a.publishedAt,
          attachments: safeAttachments.map((att) => ({
            fileObjectId: att.fileObjectId,
            url: att.url,
            attachmentType: att.attachmentType,
            displayName: att.displayName || att.fileObject?.originalName,
          })),
        };
      });

    const upcomingAssignments = canAssignments
      ? assignments
          .filter((a) => a.type !== AssignmentType.MATERIAL && a.dueAt && a.dueAt > now)
          .slice(0, 12)
          .map((a) => ({
            id: a.id,
            courseId: a.courseId,
            courseName: courseMap.get(a.courseId)?.name || 'Class',
            title: a.title,
            dueAt: a.dueAt,
            points: a.points ? Number(a.points) : null,
          }))
      : [];

    return {
      student: {
        id: studentId,
        displayName: link.student?.displayName || 'Student',
        email: link.student?.email || '',
        avatarUrl: link.student?.avatarUrl || null,
      },
      authorizedTeachers: Array.from(teacherMap.values()),
      attendance: canAttendance
        ? {
            total: attTotal,
            present,
            late,
            absent,
            excused,
            attendanceRatePercent,
            records: scopedAtt.slice(0, 20).map((r) => ({
              id: r.id,
              courseName: r.session?.course?.name || 'Class',
              sessionDate: r.session?.sessionDate,
              status: r.status,
              note: r.note,
            })),
          }
        : {
            total: 0,
            present: 0,
            late: 0,
            absent: 0,
            excused: 0,
            attendanceRatePercent: 100,
            records: [],
          },
      academics: {
        totalAssignments: canAssignments ? gradableSubs.length : 0,
        completedCount: canAssignments ? completedCount : 0,
        missingCount: canAssignments ? missingSubs.length : 0,
        completionRatePercent: canAssignments ? completionRatePercent : 100,
        averageScorePercent: canMarks ? averageScorePercent : 0,
        subjectPerformance,
        gradeTrend,
        upcomingAssignments,
        missingWork: canAssignments
          ? missingSubs.slice(0, 12).map((m) => ({
              assignmentId: m.assignmentId,
              courseName: courseMap.get(m.assignment.courseId)?.name || 'Class',
              title: m.assignment.title,
              dueAt: m.assignment.dueAt,
            }))
          : [],
      },
      exams: {
        upcomingExams,
        results: releasedExamResults,
      },
      teacherFeedback,
      upcomingClasses: timetableSlots.slice(0, 15).map((slot) => ({
        id: slot.id,
        courseId: slot.courseId,
        courseName: slot.course?.name || courseMap.get(slot.courseId)?.name || 'Class',
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        subject: slot.subject,
      })),
      materials: materials.slice(0, 15),
      recentClassAnnouncements: classAnnouncements.map((an) => ({
        id: an.id,
        courseId: an.courseId,
        courseName: an.course?.name || courseMap.get(an.courseId)?.name || 'Class',
        authorName: an.author?.displayName || 'Teacher',
        preview: an.content.slice(0, 180),
        publishedAt: an.publishedAt,
      })),
    };
  }

  async downloadChildReport(user: AuthUser, studentId: string) {
    const overview = await this.getChildOverview(user, studentId);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'GUARDIAN_PROGRESS_REPORT_DOWNLOADED',
      resourceType: 'user',
      resourceId: studentId,
    });
    return {
      generatedAt: new Date().toISOString(),
      guardianId: user.id,
      ...overview,
    };
  }

  /**
   * Parent Section 3: Message authorized teachers of linked children ONLY.
   * Respects institution parentTeacherMessagingEnabled & privateMessagingEnabled policies.
   */
  async sendTeacherMessage(guardian: AuthUser, dto: GuardianDirectMessageDto) {
    await this.assertApprovedChild(guardian.id, dto.studentId, guardian.institutionId);

    if (typeof this.instRepo?.findOne === 'function') {
      const inst = await this.instRepo.findOne({ where: { id: guardian.institutionId } });
      const comm = inst?.settings?.communicationPolicies || {};
      if (comm.privateMessagingEnabled === false || comm.parentTeacherMessagingEnabled === false) {
        throw new ForbiddenException('Parent-teacher messaging is disabled by School Administrator');
      }
    }

    const course =
      typeof this.courseRepo?.findOne === 'function'
        ? await this.courseRepo.findOne({
            where: { id: dto.courseId, institutionId: guardian.institutionId },
          })
        : null;
    if (!course) {
      throw new NotFoundException('Classroom not found in your institution');
    }

    const childEnrolled = await this.enrollmentRepo.findOne({
      where: { courseId: dto.courseId, userId: dto.studentId, role: EnrollmentRole.STUDENT },
    });
    if (!childEnrolled) {
      throw new ForbiddenException('Your linked child is not enrolled in this classroom');
    }

    const teacherEnrolled = await this.enrollmentRepo.findOne({
      where: { courseId: dto.courseId, userId: dto.teacherId },
    });
    const isAuthorizedTeacher =
      course.ownerId === dto.teacherId ||
      teacherEnrolled?.role === EnrollmentRole.TEACHER ||
      teacherEnrolled?.role === EnrollmentRole.CO_TEACHER;

    if (!isAuthorizedTeacher) {
      throw new ForbiddenException(
        'Access denied: parents can only message teachers assigned to their linked children',
      );
    }

    if (!this.notificationRepo) {
      throw new NotFoundException('Notification service unavailable');
    }

    const notif = await this.notificationRepo.save(
      this.notificationRepo.create({
        userId: dto.teacherId,
        courseId: dto.courseId,
        category: NotificationCategory.NEW_ANNOUNCEMENT,
        title: `Parent Message (${course.name}): ${dto.subject.trim()}`,
        body: `From ${guardian.displayName}: ${dto.message.trim()}`,
        referenceType: 'parent_message',
        referenceId: guardian.id,
        isRead: false,
      }),
    );

    await this.auditService.log({
      institutionId: guardian.institutionId,
      actorId: guardian.id,
      actorEmail: guardian.email,
      eventType: 'PARENT_TEACHER_MESSAGE_SENT',
      resourceType: 'user',
      resourceId: dto.teacherId,
      details: { studentId: dto.studentId, courseId: dto.courseId, subject: dto.subject },
    });

    return { sent: true, notificationId: notif.id, recipientId: dto.teacherId };
  }
}
