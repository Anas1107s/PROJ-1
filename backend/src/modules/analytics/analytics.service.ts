import { Injectable, ForbiddenException, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Assignment, AssignmentStatus, AssignmentType } from '../../database/entities/assignment.entity';
import { AttendanceRecord, AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { ExamAttempt, AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { ExamStatus } from '../../database/entities/exam.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { User } from '../../database/entities/user.entity';
import { Department } from '../../database/entities/department.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { Comment } from '../../database/entities/comment.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Submission) private readonly subRepo: Repository<Submission>,
    @InjectRepository(Assignment) private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(AttendanceRecord) private readonly attRepo: Repository<AttendanceRecord>,
    @InjectRepository(ExamAttempt) private readonly examAttemptRepo: Repository<ExamAttempt>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Department) private readonly deptRepo: Repository<Department>,
    @InjectRepository(AuditEvent) private readonly auditRepo: Repository<AuditEvent>,
    @Optional() @InjectRepository(Comment) private readonly commentRepo?: Repository<Comment>,
    @Optional() @InjectRepository(GradeHistory) private readonly gradeHistoryRepo?: Repository<GradeHistory>,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  private async resolveAccessibleCourseIds(studentId: string, user: AuthUser): Promise<string[] | null> {
    if (studentId === user.id) {
      return null; // Student reads own analytics across their enrolled classes
    }

    const targetStudent = await this.userRepo.findOne({
      where: { id: studentId, institutionId: user.institutionId },
    });
    if (!targetStudent) {
      throw new ForbiddenException('Access denied: student not found in your institution');
    }

    if (user.roles.includes(RoleName.ADMIN)) {
      return null; // Institution administrator can view institution-wide student analytics
    }

    if (user.roles.includes(RoleName.GUARDIAN) && typeof this.guardianRepo?.findOne === 'function') {
      const approvedLink = await this.guardianRepo.findOne({
        where: {
          guardianId: user.id,
          studentId,
          institutionId: user.institutionId,
          status: GuardianStatus.APPROVED,
        },
      });
      if (approvedLink) {
        return null; // Approved linked parent accesses child's academic analytics only
      }
      if (!user.roles.includes(RoleName.TEACHER) && !user.roles.includes(RoleName.CO_TEACHER)) {
        throw new ForbiddenException('Access denied: student is not an approved linked child');
      }
    }

    const studentEnrollments = await this.enrollmentRepo.find({
      where: { userId: studentId },
      relations: { course: true },
    });
    const studentCourseIds = studentEnrollments
      .filter((e) => e.course?.institutionId === user.institutionId)
      .map((e) => e.courseId);

    if (studentCourseIds.length === 0) {
      throw new ForbiddenException('Access denied: no shared class enrollment with this student');
    }

    const teacherEnrollments = await this.enrollmentRepo.find({
      where: {
        userId: user.id,
        courseId: In(studentCourseIds),
        role: In([EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER]),
      },
    });
    const ownedCourses = await this.courseRepo.find({
      where: {
        id: In(studentCourseIds),
        ownerId: user.id,
        institutionId: user.institutionId,
      },
    });

    const sharedCourseIds = Array.from(
      new Set([
        ...teacherEnrollments.map((e) => e.courseId),
        ...ownedCourses.map((c) => c.id),
      ]),
    );
    if (sharedCourseIds.length === 0) {
      throw new ForbiddenException('Access denied: you only have analytics access to students you teach');
    }
    return sharedCourseIds;
  }

  async getStudentAnalytics(studentId: string, user: AuthUser) {
    const scopedCourseIds = await this.resolveAccessibleCourseIds(studentId, user);

    const allSubmissions = await this.subRepo.find({
      where: { studentId },
      relations: { assignment: true, grade: true },
      order: { updatedAt: 'ASC' },
    });
    const submissions = scopedCourseIds
      ? allSubmissions.filter((s) => s.assignment && scopedCourseIds.includes(s.assignment.courseId))
      : allSubmissions;

    const totalAssigned = submissions.length;
    const completed = submissions.filter((s) =>
      [SubmissionStatus.SUBMITTED, SubmissionStatus.TO_REVIEW, SubmissionStatus.GRADED, SubmissionStatus.RETURNED, SubmissionStatus.RESUBMITTED].includes(s.status),
    ).length;
    const missing = submissions.filter((s) => s.status === SubmissionStatus.MISSING).length;

    const gradeTrend = submissions
      .filter((s) => s.status === SubmissionStatus.RETURNED && s.grade?.earnedPoints != null && s.assignment?.points)
      .map((s) => ({
        assignmentId: s.assignmentId,
        title: s.assignment.title,
        percentage: Math.round((Number(s.grade!.earnedPoints) / Number(s.assignment.points)) * 10000) / 100,
        returnedAt: s.returnedAt,
      }));

    const courseIds = Array.from(
      new Set(submissions.map((s) => s.assignment?.courseId).filter((id): id is string => Boolean(id))),
    );
    const enrolledCourses =
      courseIds.length > 0 && typeof this.courseRepo?.find === 'function'
        ? await this.courseRepo.find({ where: { id: In(courseIds) } }).catch(() => [])
        : [];
    const courseMap = new Map(enrolledCourses.map((c) => [c.id, c]));

    const byCourse = new Map<string, typeof submissions>();
    for (const s of submissions) {
      const cid = s.assignment?.courseId;
      if (!cid) continue;
      if (!byCourse.has(cid)) byCourse.set(cid, []);
      byCourse.get(cid)!.push(s);
    }

    const subjectPerformance = Array.from(byCourse.entries()).map(([cid, courseSubs]) => {
      const course = courseMap.get(cid);
      const immediateMarks = course?.settings?.classroomPermissions?.immediateMarksVisibility === true;
      const done = courseSubs.filter((s) =>
        [
          SubmissionStatus.SUBMITTED,
          SubmissionStatus.TO_REVIEW,
          SubmissionStatus.GRADED,
          SubmissionStatus.RETURNED,
          SubmissionStatus.RESUBMITTED,
        ].includes(s.status),
      ).length;
      const graded = courseSubs.filter(
        (s) =>
          (s.status === SubmissionStatus.RETURNED || immediateMarks) &&
          s.grade?.earnedPoints != null &&
          s.assignment?.points &&
          Number(s.assignment.points) > 0,
      );
      const averagePercent = graded.length
        ? Math.round(
            (graded.reduce(
              (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
              0,
            ) /
              graded.length) *
              10,
          ) / 10
        : null;
      return {
        courseId: cid,
        courseName: course?.name || 'Class',
        subject: course?.subject || course?.name || 'General',
        averagePercent,
        gradedCount: graded.length,
        completedCount: done,
        totalCount: courseSubs.length,
      };
    });

    const allAttRecords = await this.attRepo.find({
      where: { studentId },
      relations: { session: true },
    });
    const attRecords = scopedCourseIds
      ? allAttRecords.filter((r) => r.session && scopedCourseIds.includes(r.session.courseId))
      : allAttRecords;
    const attPresentCount = attRecords.filter((r) => r.status === AttendanceStatus.PRESENT).length;
    const attLateCount = attRecords.filter((r) => r.status === AttendanceStatus.LATE).length;
    const attAbsentCount = attRecords.filter((r) => r.status === AttendanceStatus.ABSENT).length;
    const attExcusedCount = attRecords.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
    const attPresent = attPresentCount + attLateCount;
    const attendanceRatePercent = attRecords.length > 0 ? Math.round((attPresent / attRecords.length) * 10000) / 100 : 100;

    const allExamAttempts = await this.examAttemptRepo.find({
      where: { studentId },
      relations: { exam: true },
    });
    const examAttempts = scopedCourseIds
      ? allExamAttempts.filter((ea) => ea.exam && scopedCourseIds.includes(ea.exam.courseId))
      : allExamAttempts;
    const callerCanViewUnpublished =
      user.roles.includes(RoleName.ADMIN) ||
      user.roles.includes(RoleName.TEACHER) ||
      user.roles.includes(RoleName.CO_TEACHER);

    const subIds = submissions.map((s) => s.id);
    const gradeIds = submissions.map((s) => s.grade?.id).filter((id): id is string => Boolean(id));
    const [privateComments, gradeHistories] = await Promise.all([
      subIds.length && typeof this.commentRepo?.find === 'function'
        ? this.commentRepo
            .find({
              where: { submissionId: In(subIds), isPrivate: true },
              relations: { author: true },
              order: { createdAt: 'DESC' },
              take: 15,
            })
            .catch(() => [])
        : Promise.resolve([]),
      gradeIds.length && typeof this.gradeHistoryRepo?.find === 'function'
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

    const subById = new Map(submissions.map((s) => [s.id, s]));
    const subByGradeId = new Map(
      submissions.filter((s) => s.grade?.id).map((s) => [s.grade!.id, s]),
    );

    const teacherFeedback = [
      ...gradeHistories
        .filter((gh) => Boolean(gh.changeReason))
        .map((gh) => {
          const sub = subByGradeId.get(gh.gradeId);
          return {
            assignmentId: sub?.assignmentId || '',
            assignmentTitle: sub?.assignment?.title || 'Assignment',
            courseName: courseMap.get(sub?.assignment?.courseId || '')?.name || 'Class',
            authorName: gh.grader?.displayName || 'Teacher',
            message: gh.changeReason!,
            createdAt: gh.changedAt,
          };
        }),
      ...privateComments
        .filter((c) => c.authorId !== studentId)
        .map((c) => {
          const sub = c.submissionId ? subById.get(c.submissionId) : undefined;
          return {
            assignmentId: sub?.assignmentId || '',
            assignmentTitle: sub?.assignment?.title || 'Submission Comment',
            courseName: courseMap.get(sub?.assignment?.courseId || '')?.name || 'Class',
            authorName: c.author?.displayName || 'Teacher',
            message: c.content,
            createdAt: c.createdAt,
          };
        }),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 12);

    return {
      studentId,
      assignmentCompletionRate: totalAssigned > 0 ? Math.round((completed / totalAssigned) * 10000) / 100 : 100,
      totalAssigned,
      completed,
      missing,
      gradeTrend,
      subjectPerformance,
      attendanceRatePercent,
      attendanceBreakdown: {
        total: attRecords.length,
        present: attPresentCount,
        late: attLateCount,
        absent: attAbsentCount,
        excused: attExcusedCount,
        attendanceRatePercent,
      },
      examPerformance: examAttempts.map((ea) => {
        const released =
          callerCanViewUnpublished ||
          ea.exam?.status === ExamStatus.RESULTS_RELEASED ||
          ea.status === AttemptStatus.RETURNED;
        return {
          examId: ea.examId,
          title: ea.exam?.title,
          score: released ? (ea.finalScore ?? ea.autoScore) : null,
          status: ea.status,
          resultsReleased: released,
        };
      }),
      teacherFeedback,
    };
  }

  async getClassAnalytics(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    if (course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cross-institution access denied');
    }

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) throw new ForbiddenException('Only teachers can view class analytics');

    const assignments = await this.assignRepo.find({
      where: { courseId, status: AssignmentStatus.PUBLISHED },
    });
    const assignIds = assignments.filter((a) => a.type !== AssignmentType.MATERIAL).map((a) => a.id);

    const submissions = assignIds.length
      ? await this.subRepo.find({
          where: { assignmentId: In(assignIds) },
          relations: { assignment: true, grade: true },
        })
      : [];

    const statusCounts: Record<string, number> = {};
    const gradeBuckets = { '90-100': 0, '80-89': 0, '70-79': 0, '60-69': 0, '<60': 0 };

    for (const s of submissions) {
      statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
      if (s.grade?.earnedPoints != null && s.assignment?.points && Number(s.assignment.points) > 0) {
        const pct = (Number(s.grade.earnedPoints) / Number(s.assignment.points)) * 100;
        if (pct >= 90) gradeBuckets['90-100']++;
        else if (pct >= 80) gradeBuckets['80-89']++;
        else if (pct >= 70) gradeBuckets['70-79']++;
        else if (pct >= 60) gradeBuckets['60-69']++;
        else gradeBuckets['<60']++;
      }
    }

    const studentCount = await this.enrollmentRepo.count({
      where: { courseId, role: EnrollmentRole.STUDENT },
    });

    return {
      courseId,
      studentCount,
      publishedAssignments: assignIds.length,
      submissionStatusCounts: statusCounts,
      missingCount: statusCounts[SubmissionStatus.MISSING] ?? 0,
      gradeDistribution: gradeBuckets,
    };
  }

  async getInstitutionAnalytics(institutionId: string, user: AuthUser) {
    if (institutionId !== user.institutionId || !user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Institution analytics require administrator role in the same institution');
    }

    const [totalUsers, activeUsers, totalCourses, activeCourses, departments, auditCount] =
      await Promise.all([
        this.userRepo.count({ where: { institutionId } }),
        this.userRepo.count({ where: { institutionId, isActive: true } }),
        this.courseRepo.count({ where: { institutionId } }),
        this.courseRepo.count({ where: { institutionId, status: ClassStatus.ACTIVE } }),
        this.deptRepo.find({ where: { institutionId } }),
        this.auditRepo.count({ where: { institutionId } }),
      ]);

    return {
      institutionId,
      totalUsers,
      activeUsers,
      totalCourses,
      activeCourses,
      departmentCount: departments.length,
      auditEventsCount: auditCount,
    };
  }
}
