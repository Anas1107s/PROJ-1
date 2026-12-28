import {
  Injectable, NotFoundException, ForbiddenException,
  ConflictException, BadRequestException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import * as crypto from 'crypto';

import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole, RoleName } from '../../database/entities/user-role.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Assignment, AssignmentStatus } from '../../database/entities/assignment.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { Exam, ExamStatus } from '../../database/entities/exam.entity';
import { Notification, NotificationCategory } from '../../database/entities/notification.entity';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord, AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';
import { RbacService } from '../rbac/rbac.service';
import {
  decryptClassCode,
  encryptClassCode,
  generateClassCode12,
  hashClassCode,
  normalizeClassCode,
} from '../../common/config/class-code.util';
import { CreateClassDto, StudentDirectMessageDto, TeacherDirectMessageDto, UpdateClassDto } from './dto/classes.dto';

@Injectable()
export class ClassesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Assignment) private readonly assignmentRepo: Repository<Assignment>,
    @InjectRepository(Submission) private readonly submissionRepo: Repository<Submission>,
    @InjectRepository(Announcement) private readonly announcementRepo: Repository<Announcement>,
    @InjectRepository(Exam) private readonly examRepo: Repository<Exam>,
    @InjectRepository(Notification) private readonly notificationRepo: Repository<Notification>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
    @Optional() @InjectRepository(User) private readonly userRepo?: Repository<User>,
    @Optional() @InjectRepository(UserRole) private readonly userRoleRepo?: Repository<UserRole>,
    @Optional() @InjectRepository(AttendanceSession) private readonly attSessionRepo?: Repository<AttendanceSession>,
    @Optional() @InjectRepository(AttendanceRecord) private readonly attRecordRepo?: Repository<AttendanceRecord>,
    @Optional() @InjectRepository(TimetableSlot) private readonly timetableRepo?: Repository<TimetableSlot>,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
    @Optional() private readonly rbacService?: RbacService,
  ) {}

  private async generateUniqueClassCode(): Promise<{ code: string; hash: string }> {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = generateClassCode12();
      const hash = hashClassCode(code);
      const byHash = await this.courseRepo.findOne({ where: { classCodeHash: hash } });
      if (byHash) continue;
      const byLegacy = await this.courseRepo.findOne({ where: { classCode: code } });
      if (byLegacy) continue;
      return { code, hash };
    }
    throw new BadRequestException('Unable to generate a unique class code. Please retry.');
  }

  private sanitizeCourseForRole(course: Course, exposeCode: boolean) {
    const { classCodeHash: _h, classCodeEncrypted: _e, ...safe } = course as any;
    const revealed = exposeCode
      ? decryptClassCode(course.classCodeEncrypted, course.id, course.classCode)
      : undefined;
    return {
      ...safe,
      classCode: revealed,
    };
  }

  async createClass(user: AuthUser, dto: CreateClassDto) {
    const { code: plainCode, hash: classCodeHash } = await this.generateUniqueClassCode();
    const courseId = crypto.randomUUID();
    const classCodeEncrypted = encryptClassCode(plainCode, courseId);

    const { course, enrollment } = await this.dataSource.transaction(async (manager) => {
      const c = manager.create(Course, {
        id: courseId,
        institutionId: user.institutionId,
        ownerId: user.id,
        name: dto.name.trim(),
        section: dto.section?.trim() ?? null,
        subject: dto.subject?.trim() ?? null,
        room: dto.room?.trim() ?? null,
        description: dto.description ?? null,
        departmentId: dto.departmentId ?? null,
        termId: dto.termId ?? null,
        meetingLink: dto.meetingLink ?? null,
        prerequisiteCourseIds: dto.prerequisiteCourseIds ?? [],
        // Protect class code at rest: store HMAC-SHA256 hash + AES-256-GCM ciphertext only
        classCode: null,
        classCodeHash,
        classCodeEncrypted,
        codeEnabled: true,
        status: ClassStatus.ACTIVE,
      });
      await manager.save(c);

      const en = manager.create(Enrollment, {
        courseId: c.id,
        userId: user.id,
        role: EnrollmentRole.TEACHER,
      });
      await manager.save(en);

      return { course: c, enrollment: en };
    });

    await this.firestoreDataset?.upsertCourse(course);
    await this.firestoreDataset?.upsertEnrollment(user.institutionId, course.id, enrollment);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'CLASS_CREATED',
      resourceType: 'course',
      resourceId: course.id,
      details: { name: course.name },
    });

    return this.sanitizeCourseForRole(course, true);
  }

  async listMyClasses(user: AuthUser, status?: ClassStatus) {
    const enrollments = await this.enrollmentRepo.find({
      where: { userId: user.id },
      relations: { course: { owner: true } },
      order: { enrolledAt: 'DESC' },
    });

    const filtered = enrollments
      .filter((e) => e.course && e.course.institutionId === user.institutionId)
      .filter((e) => (status ? e.course.status === status : e.course.status === ClassStatus.ACTIVE));

    const courseIds = filtered.map((e) => e.courseId);
    const countMap = new Map<string, number>();
    if (courseIds.length > 0 && typeof this.enrollmentRepo.createQueryBuilder === 'function') {
      const rows = await this.enrollmentRepo
        .createQueryBuilder('en')
        .select('en.courseId', 'courseId')
        .addSelect('COUNT(*)', 'cnt')
        .where('en.courseId IN (:...courseIds)', { courseIds })
        .andWhere('en.role = :studentRole', { studentRole: EnrollmentRole.STUDENT })
        .groupBy('en.courseId')
        .getRawMany<{ courseId: string; cnt: string }>();
      rows.forEach((r) => countMap.set(r.courseId, Number(r.cnt)));
    }

    return filtered.map((e) => {
      const canSeeCode =
        user.roles.includes(RoleName.ADMIN) ||
        e.role === EnrollmentRole.TEACHER ||
        e.role === EnrollmentRole.CO_TEACHER;
      return {
        ...this.sanitizeCourseForRole(e.course, canSeeCode),
        myRole: e.role,
        isMuted: e.isMuted,
        ownerName: e.course.owner?.displayName,
        studentCount: countMap.get(e.courseId) ?? 0,
      };
    });
  }

  async getClassDetail(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
      relations: { owner: true },
    });
    if (!course) throw new NotFoundException('Class not found');

    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId, userId: user.id },
    });

    // Only expose classCode to teachers/admin
    const isTeacherOrAdmin =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    const liveClassBlockedForStudent =
      !isTeacherOrAdmin && course.settings?.classroomPermissions?.liveClassParticipation === false;

    return {
      ...this.sanitizeCourseForRole(course, isTeacherOrAdmin),
      meetingLink: liveClassBlockedForStudent ? null : course.meetingLink,
      myRole: enrollment?.role ?? null,
      ownerName: course.owner?.displayName,
    };
  }

  async updateClass(courseId: string, user: AuthUser, dto: UpdateClassDto) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isPrimaryOrAdmin =
      course.ownerId === user.id || user.roles.includes(RoleName.ADMIN);
    const isCoTeacher = enrollment?.role === EnrollmentRole.CO_TEACHER;

    if (!isPrimaryOrAdmin && !isCoTeacher) {
      throw new ForbiddenException('Only teachers can edit class settings');
    }

    // Co-teachers cannot archive/delete or toggle class code
    if (!isPrimaryOrAdmin && (dto.status != null || dto.codeEnabled != null)) {
      throw new ForbiddenException('Only the primary teacher or admin can change class status or code availability');
    }

    // Enforce school-wide restrictions: teachers must NEVER override School Admin communication blocks
    const mergedClassPerms = dto.classroomPermissions || (dto.settings?.classroomPermissions as any);
    if (mergedClassPerms && typeof this.instRepo?.findOne === 'function') {
      const inst = await this.instRepo.findOne({ where: { id: user.institutionId } });
      const schoolPolicies = inst?.settings?.communicationPolicies || {};
      if (schoolPolicies.studentMessagingEnabled === false && mergedClassPerms.studentToStudentMessaging === true) {
        throw new ForbiddenException('Cannot override school-wide restriction: student messaging is disabled');
      }
      if (schoolPolicies.privateMessagingEnabled === false && mergedClassPerms.studentToTeacherMessaging === true) {
        throw new ForbiddenException('Cannot override school-wide restriction: private messaging is disabled');
      }
      if (
        schoolPolicies.groupDiscussionsEnabled === false &&
        (mergedClassPerms.groupMessaging === true || mergedClassPerms.classroomDiscussions === true)
      ) {
        throw new ForbiddenException('Cannot override school-wide restriction: group discussions are disabled');
      }
    }

    const nextSettings = {
      ...(course.settings || {}),
      ...(dto.settings || {}),
      ...(mergedClassPerms
        ? {
            classroomPermissions: {
              ...(course.settings?.classroomPermissions || {}),
              ...mergedClassPerms,
            },
          }
        : {}),
    };

    const previousMeetingLink = course.meetingLink;
    Object.assign(course, {
      ...(dto.name != null ? { name: dto.name.trim() } : {}),
      ...(dto.section !== undefined ? { section: dto.section } : {}),
      ...(dto.subject !== undefined ? { subject: dto.subject } : {}),
      ...(dto.room !== undefined ? { room: dto.room } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.status != null ? { status: dto.status } : {}),
      ...(dto.meetingLink !== undefined ? { meetingLink: dto.meetingLink } : {}),
      ...(dto.streamPermission != null ? { streamPermission: dto.streamPermission } : {}),
      ...(dto.showClassworkOnStream != null ? { showClassworkOnStream: dto.showClassworkOnStream } : {}),
      ...(dto.guardianSummariesEnabled != null ? { guardianSummariesEnabled: dto.guardianSummariesEnabled } : {}),
      ...(dto.showDeletedItemsToTeachers != null ? { showDeletedItemsToTeachers: dto.showDeletedItemsToTeachers } : {}),
      ...(dto.codeEnabled != null ? { codeEnabled: dto.codeEnabled } : {}),
      ...(dto.gradingMode != null ? { gradingMode: dto.gradingMode } : {}),
      ...(dto.missingWorkPolicy != null ? { missingWorkPolicy: dto.missingWorkPolicy } : {}),
      ...(dto.prerequisiteCourseIds != null ? { prerequisiteCourseIds: dto.prerequisiteCourseIds } : {}),
      ...((dto.classroomPermissions || dto.settings) ? { settings: nextSettings } : {}),
    });

    const saved = await this.courseRepo.save(course);
    await this.firestoreDataset?.upsertCourse(saved);

    if (
      dto.meetingLink &&
      dto.meetingLink.trim().length > 0 &&
      dto.meetingLink.trim() !== (previousMeetingLink || '').trim() &&
      typeof this.enrollmentRepo.find === 'function' &&
      typeof this.notificationRepo?.save === 'function'
    ) {
      const students = await this.enrollmentRepo.find({
        where: { courseId: saved.id, role: EnrollmentRole.STUDENT },
      });
      for (const st of students) {
        await this.notificationRepo.save(
          this.notificationRepo.create({
            userId: st.userId,
            courseId: saved.id,
            category: NotificationCategory.EXAMINATION,
            title: `${saved.name}: Live Class Link Available`,
            body: `Join your live class session via ${saved.meetingLink}`,
            referenceType: 'live_class',
            referenceId: saved.id,
            isRead: false,
          }),
        ).catch(() => undefined);
      }
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_UPDATED',
      resourceType: 'course',
      resourceId: courseId,
      details: dto,
    });
    return saved;
  }

  async deleteOrArchiveClass(courseId: string, user: AuthUser, archiveOnly = true) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    if (course.ownerId !== user.id && !user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Only the primary teacher or admin can archive/delete a class');
    }

    course.status = archiveOnly ? ClassStatus.ARCHIVED : ClassStatus.DELETED;
    await this.courseRepo.save(course);
    await this.firestoreDataset?.upsertCourse(course);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: archiveOnly ? 'CLASS_ARCHIVED' : 'CLASS_DELETED',
      resourceType: 'course',
      resourceId: courseId,
    });

    return { id: courseId, status: course.status };
  }

  async resetClassCode(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    if (course.ownerId !== user.id && !user.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Only the primary teacher can reset the class code');
    }

    const { code: nextCode, hash: nextHash } = await this.generateUniqueClassCode();
    course.classCode = null;
    course.classCodeHash = nextHash;
    course.classCodeEncrypted = encryptClassCode(nextCode, course.id);
    await this.courseRepo.save(course);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_CODE_RESET',
      resourceType: 'course',
      resourceId: courseId,
    });

    return { classCode: nextCode };
  }

  async joinByCode(user: AuthUser, rawCode: string) {
    const code = normalizeClassCode(rawCode);
    const codeHash = hashClassCode(code);
    let course = await this.courseRepo.findOne({
      where: { classCodeHash: codeHash, status: ClassStatus.ACTIVE },
    });
    if (!course) {
      // Legacy fallback for pre-migration courses stored with plaintext classCode
      course = await this.courseRepo.findOne({
        where: { classCode: code, status: ClassStatus.ACTIVE },
      });
    }
    if (!course) {
      await this.auditService.log({
        institutionId: user.institutionId,
        actorId: user.id,
        eventType: 'CLASS_JOIN_FAILED_INVALID_CODE',
        resourceType: 'course',
        details: { attemptedCodePrefix: code.slice(0, 2) },
      });
      throw new NotFoundException('Invalid class code');
    }
    if (course.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cannot join a class outside your institution');
    }
    if (!course.codeEnabled) {
      throw new BadRequestException('Class code joining is currently disabled by the teacher');
    }

    const existing = await this.enrollmentRepo.findOne({
      where: { courseId: course.id, userId: user.id },
    });
    if (existing) {
      throw new ConflictException('Already enrolled in this class');
    }

    if (course.prerequisiteCourseIds?.length) {
      for (const prereqId of course.prerequisiteCourseIds) {
        const prereqEnrolled = await this.enrollmentRepo.findOne({
          where: { courseId: prereqId, userId: user.id },
        });
        if (!prereqEnrolled) {
          const prereqCourse = await this.courseRepo.findOne({ where: { id: prereqId } });
          throw new ForbiddenException(
            `Prerequisite course required before joining: ${prereqCourse?.name || prereqId}`,
          );
        }
      }
    }

    const enrollment = this.enrollmentRepo.create({
      courseId: course.id,
      userId: user.id,
      role: EnrollmentRole.STUDENT,
    });
    await this.enrollmentRepo.save(enrollment);
    await this.firestoreDataset?.upsertEnrollment(user.institutionId, course.id, enrollment);

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'CLASS_JOINED_BY_CODE',
      resourceType: 'course',
      resourceId: course.id,
    });

    return { courseId: course.id, name: course.name, role: enrollment.role };
  }

  async getStudentDashboard(user: AuthUser) {
    const classes = await this.listMyClasses(user);
    const courseIds = classes.map((c) => c.id);
    if (courseIds.length === 0) {
      return {
        classes: [],
        subjects: [],
        upcomingClasses: [],
        upcomingAssignments: [],
        missingAssignments: [],
        pendingSubmissions: [],
        recentAnnouncements: [],
        recentGrades: [],
        upcomingExams: [],
        attendanceOverview: { totalSessions: 0, presentOrLate: 0, absent: 0, attendanceRatePercent: 100 },
        academicProgress: { completionRatePercent: 100, averageScorePercent: 0 },
        unreadNotifications: 0,
        recentNotifications: [],
      };
    }

    const subjects = Array.from(
      new Set(
        classes
          .map((c) => c.subject?.trim())
          .filter((s): s is string => Boolean(s && s.length > 0)),
      ),
    ).sort();

    const now = new Date();
    const [
      upcomingAssignments,
      allMySubs,
      recentAnnouncements,
      upcomingExams,
      unreadCount,
      recentNotifications,
      upcomingClasses,
      myAttRecords,
    ] = await Promise.all([
      this.assignmentRepo
        .createQueryBuilder('a')
        .where('a.courseId IN (:...courseIds)', { courseIds })
        .andWhere('a.status = :status', { status: AssignmentStatus.PUBLISHED })
        .andWhere('a.dueAt > :now', { now })
        .orderBy('a.dueAt', 'ASC')
        .take(10)
        .getMany(),
      this.submissionRepo.find({
        where: { studentId: user.id },
        relations: { assignment: true, grade: true },
        order: { updatedAt: 'DESC' },
      }),
      this.announcementRepo
        .createQueryBuilder('an')
        .where('an.courseId IN (:...courseIds)', { courseIds })
        .andWhere('an.status = :status', { status: PostStatus.PUBLISHED })
        .orderBy('an.publishedAt', 'DESC')
        .take(10)
        .getMany(),
      this.examRepo
        .createQueryBuilder('ex')
        .where('ex.courseId IN (:...courseIds)', { courseIds })
        .andWhere('ex.status IN (:...statuses)', { statuses: [ExamStatus.SCHEDULED, ExamStatus.ACTIVE] })
        .andWhere('ex.endsAt > :now', { now })
        .orderBy('ex.startsAt', 'ASC')
        .take(5)
        .getMany(),
      this.notificationRepo.count({ where: { userId: user.id, isRead: false } }),
      typeof this.notificationRepo.find === 'function'
        ? this.notificationRepo.find({
            where: { userId: user.id },
            order: { createdAt: 'DESC' },
            take: 5,
          }).catch(() => [])
        : Promise.resolve([]),
      typeof this.timetableRepo?.find === 'function'
        ? this.timetableRepo.find({
            where: { courseId: In(courseIds) },
            relations: { course: true },
            order: { dayOfWeek: 'ASC', startTime: 'ASC' },
            take: 10,
          }).catch(() => [])
        : Promise.resolve([]),
      typeof this.attRecordRepo?.createQueryBuilder === 'function'
        ? this.attRecordRepo
            .createQueryBuilder('r')
            .innerJoinAndSelect('r.session', 'ses')
            .where('r.studentId = :studentId', { studentId: user.id })
            .andWhere('ses.courseId IN (:...courseIds)', { courseIds })
            .getMany()
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const courseMap = new Map(classes.map((c) => [c.id, c]));
    const scopedSubs = allMySubs.filter((s) => s.assignment && courseIds.includes(s.assignment.courseId));

    const missingSubs = scopedSubs.filter((s) => s.status === SubmissionStatus.MISSING);
    const pendingSubmissions = scopedSubs
      .filter((s) =>
        [
          SubmissionStatus.ASSIGNED,
          SubmissionStatus.IN_PROGRESS,
          SubmissionStatus.RECLAIMED,
          SubmissionStatus.MISSING,
        ].includes(s.status),
      )
      .slice(0, 12)
      .map((s) => ({
        submissionId: s.id,
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignment?.title,
        courseId: s.assignment?.courseId,
        courseName: courseMap.get(s.assignment?.courseId)?.name || 'Class',
        status: s.status,
        dueAt: s.assignment?.dueAt,
      }));

    const visibleGradedSubs = scopedSubs
      .filter((s) => {
        if (!s.grade) return false;
        const immediate =
          courseMap.get(s.assignment.courseId)?.settings?.classroomPermissions?.immediateMarksVisibility === true;
        return s.status === SubmissionStatus.RETURNED || immediate;
      })
      .sort((a, b) => (b.returnedAt?.getTime() || b.updatedAt.getTime()) - (a.returnedAt?.getTime() || a.updatedAt.getTime()));

    const completedCount = scopedSubs.filter((s) =>
      [
        SubmissionStatus.SUBMITTED,
        SubmissionStatus.TO_REVIEW,
        SubmissionStatus.GRADED,
        SubmissionStatus.RETURNED,
        SubmissionStatus.RESUBMITTED,
      ].includes(s.status),
    ).length;
    const completionRatePercent = scopedSubs.length
      ? Math.round((completedCount / scopedSubs.length) * 1000) / 10
      : 100;

    const scoredSubs = visibleGradedSubs.filter(
      (s) => s.grade?.earnedPoints != null && s.assignment?.points && Number(s.assignment.points) > 0,
    );
    const averageScorePercent = scoredSubs.length
      ? Math.round(
          (scoredSubs.reduce(
            (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
            0,
          ) /
            scoredSubs.length) *
            10,
        ) / 10
      : 0;

    const presentOrLate = myAttRecords.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;
    const absent = myAttRecords.filter((r) => r.status === AttendanceStatus.ABSENT).length;
    const attendanceRatePercent = myAttRecords.length
      ? Math.round((presentOrLate / myAttRecords.length) * 1000) / 10
      : 100;

    return {
      classes,
      subjects,
      upcomingClasses: upcomingClasses.map((slot) => ({
        id: slot.id,
        courseId: slot.courseId,
        courseName: slot.course?.name || courseMap.get(slot.courseId)?.name || 'Class',
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        subject: slot.subject,
      })),
      upcomingAssignments,
      missingAssignments: missingSubs.slice(0, 10).map((s) => s.assignment),
      pendingSubmissions,
      recentAnnouncements,
      recentGrades: visibleGradedSubs.slice(0, 10).map((s) => ({
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignment?.title,
        courseId: s.assignment?.courseId,
        courseName: courseMap.get(s.assignment?.courseId)?.name || 'Class',
        earnedPoints: s.grade?.earnedPoints,
        possiblePoints: s.assignment?.points,
        returnedAt: s.returnedAt,
      })),
      upcomingExams,
      attendanceOverview: {
        totalSessions: myAttRecords.length,
        presentOrLate,
        absent,
        attendanceRatePercent,
      },
      academicProgress: {
        completionRatePercent,
        averageScorePercent,
      },
      unreadNotifications: unreadCount,
      recentNotifications,
    };
  }

  async getTeacherDashboard(user: AuthUser) {
    const classes = await this.listMyClasses(user);
    const teachingClasses = classes.filter(
      (c) => c.myRole === EnrollmentRole.TEACHER || c.myRole === EnrollmentRole.CO_TEACHER,
    );
    const courseIds = teachingClasses.map((c) => c.id);
    if (courseIds.length === 0) {
      return {
        classes: [],
        totalAssignedStudents: 0,
        pendingReviewCount: 0,
        submissionsToGrade: [],
        upcomingDeadlines: [],
        upcomingClasses: [],
        attendanceOverview: { sessionsCount: 0, recordsCount: 0, attendanceRatePercent: 100 },
        studentPerformanceOverview: { gradedCount: 0, averagePercent: 0 },
        assignmentCompletion: [],
        studentDetails: [],
        recentActivity: [],
      };
    }

    const [submissionsToGrade, upcomingDeadlines, recentActivity, studentEnrollments] = await Promise.all([
      this.submissionRepo
        .createQueryBuilder('s')
        .innerJoinAndSelect('s.assignment', 'a')
        .innerJoinAndSelect('s.student', 'st')
        .where('a.courseId IN (:...courseIds)', { courseIds })
        .andWhere('s.status IN (:...statuses)', {
          statuses: [SubmissionStatus.SUBMITTED, SubmissionStatus.TO_REVIEW, SubmissionStatus.RESUBMITTED],
        })
        .orderBy('s.turnedInAt', 'ASC')
        .take(20)
        .getMany(),
      this.assignmentRepo
        .createQueryBuilder('a')
        .where('a.courseId IN (:...courseIds)', { courseIds })
        .andWhere('a.status = :status', { status: AssignmentStatus.PUBLISHED })
        .andWhere('a.dueAt > :now', { now: new Date() })
        .orderBy('a.dueAt', 'ASC')
        .take(10)
        .getMany(),
      this.announcementRepo
        .createQueryBuilder('an')
        .where('an.courseId IN (:...courseIds)', { courseIds })
        .andWhere('an.status = :status', { status: PostStatus.PUBLISHED })
        .orderBy('an.publishedAt', 'DESC')
        .take(10)
        .getMany(),
      typeof this.enrollmentRepo.find === 'function'
        ? this.enrollmentRepo.find({
            where: { courseId: In(courseIds), role: EnrollmentRole.STUDENT },
          })
        : Promise.resolve([]),
    ]);

    const totalAssignedStudents = new Set(studentEnrollments.map((e) => e.userId)).size;

    const upcomingClasses =
      typeof this.timetableRepo?.find === 'function'
        ? await this.timetableRepo.find({
            where: { courseId: In(courseIds) },
            relations: { course: true },
            order: { dayOfWeek: 'ASC', startTime: 'ASC' },
            take: 10,
          })
        : [];

    const attSessions =
      typeof this.attSessionRepo?.find === 'function'
        ? await this.attSessionRepo.find({
            where: { courseId: In(courseIds) },
            relations: { records: true },
          })
        : [];
    const attRecords = attSessions.flatMap((s) => s.records || []);
    const presentOrLate = attRecords.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;
    const attendanceRatePercent = attRecords.length
      ? Math.round((presentOrLate / attRecords.length) * 1000) / 10
      : 100;

    const gradedSubs =
      typeof this.submissionRepo.find === 'function'
        ? await this.submissionRepo
            .createQueryBuilder('s')
            .innerJoinAndSelect('s.assignment', 'a')
            .leftJoinAndSelect('s.grade', 'g')
            .where('a.courseId IN (:...courseIds)', { courseIds })
            .andWhere('g.earnedPoints IS NOT NULL')
            .andWhere('a.points > 0')
            .getMany()
            .catch(() => [])
        : [];

    const averagePercent = gradedSubs.length
      ? Math.round(
          (gradedSubs.reduce(
            (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
            0,
          ) /
            gradedSubs.length) *
            10,
        ) / 10
      : 0;

    const courseMap = new Map(teachingClasses.map((c) => [c.id, c]));

    // Per-assignment completion breakdown across this teacher's classes only
    const allClassAssignments =
      typeof this.assignmentRepo.find === 'function'
        ? await this.assignmentRepo.find({
            where: { courseId: In(courseIds), status: AssignmentStatus.PUBLISHED },
            order: { dueAt: 'ASC' },
          }).catch(() => [])
        : [];
    const allClassSubs =
      typeof this.submissionRepo.find === 'function' && allClassAssignments.length > 0
        ? await this.submissionRepo.find({
            where: { assignmentId: In(allClassAssignments.map((a) => a.id)) },
            relations: { assignment: true, grade: true },
          }).catch(() => [])
        : [];

    const studentsByCourse = new Map<string, Set<string>>();
    for (const en of studentEnrollments) {
      const set = studentsByCourse.get(en.courseId) || new Set<string>();
      set.add(en.userId);
      studentsByCourse.set(en.courseId, set);
    }

    const doneStatuses = new Set<SubmissionStatus>([
      SubmissionStatus.SUBMITTED,
      SubmissionStatus.TO_REVIEW,
      SubmissionStatus.GRADED,
      SubmissionStatus.RETURNED,
      SubmissionStatus.RESUBMITTED,
    ]);

    const assignmentCompletion = allClassAssignments.map((asg) => {
      const totalStudents = studentsByCourse.get(asg.courseId)?.size ?? 0;
      const subs = allClassSubs.filter((s) => s.assignmentId === asg.id);
      const submittedCount = subs.filter((s) => doneStatuses.has(s.status)).length;
      const gradedCount = subs.filter(
        (s) => s.status === SubmissionStatus.GRADED || s.status === SubmissionStatus.RETURNED,
      ).length;
      const missingCount = subs.filter((s) => s.status === SubmissionStatus.MISSING).length;
      const pendingCount = Math.max(0, totalStudents - submittedCount);
      const completionRatePercent = totalStudents > 0
        ? Math.round((submittedCount / totalStudents) * 1000) / 10
        : 0;
      return {
        assignmentId: asg.id,
        courseId: asg.courseId,
        courseName: courseMap.get(asg.courseId)?.name || 'Class',
        title: asg.title,
        dueAt: asg.dueAt,
        totalStudents,
        submittedCount,
        gradedCount,
        pendingCount,
        missingCount,
        completionRatePercent,
      };
    });

    // Enrolled student details strictly within THIS teacher's classes (never unrelated students)
    const studentIds = Array.from(new Set(studentEnrollments.map((e) => e.userId)));
    const studentUsers =
      studentIds.length > 0 && typeof this.userRepo?.find === 'function'
        ? await this.userRepo.find({
            where: { id: In(studentIds), institutionId: user.institutionId },
            select: { id: true, displayName: true, email: true },
          }).catch(() => [])
        : [];
    const studentUserMap = new Map(studentUsers.map((u) => [u.id, u]));

    const studentDetails = studentIds.map((sid) => {
      const u = studentUserMap.get(sid);
      const myEnrolls = studentEnrollments.filter((e) => e.userId === sid);
      const myCourseIds = myEnrolls.map((e) => e.courseId);
      const myCourseNames = myCourseIds.map((cid) => courseMap.get(cid)?.name || 'Class');
      const totalAssignments = allClassAssignments.filter((a) => myCourseIds.includes(a.courseId)).length;
      const mySubs = allClassSubs.filter((s) => s.studentId === sid);
      const completedAssignments = mySubs.filter((s) => doneStatuses.has(s.status)).length;
      const missingAssignments = mySubs.filter((s) => s.status === SubmissionStatus.MISSING).length;
      const completionRatePercent = totalAssignments > 0
        ? Math.round((completedAssignments / totalAssignments) * 1000) / 10
        : 0;

      const myAtt = attRecords.filter((r) => r.studentId === sid);
      const myPresent = myAtt.filter(
        (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
      ).length;
      const studentAttPct = myAtt.length ? Math.round((myPresent / myAtt.length) * 1000) / 10 : 100;

      const myScored = mySubs.filter(
        (s) => s.grade?.earnedPoints != null && s.assignment?.points && Number(s.assignment.points) > 0,
      );
      const avgPct = myScored.length
        ? Math.round(
            (myScored.reduce(
              (sum, s) => sum + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
              0,
            ) /
              myScored.length) *
              10,
          ) / 10
        : 0;

      return {
        studentId: sid,
        displayName: u?.displayName || 'Student',
        email: u?.email || '',
        courseNames: myCourseNames,
        totalAssignments,
        completedAssignments,
        missingAssignments,
        completionRatePercent,
        attendanceRatePercent: studentAttPct,
        averageScorePercent: avgPct,
      };
    });

    return {
      classes: teachingClasses,
      totalAssignedStudents,
      pendingReviewCount: submissionsToGrade.length,
      submissionsToGrade: submissionsToGrade.map((s) => ({
        submissionId: s.id,
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignment?.title,
        courseId: s.assignment?.courseId,
        studentName: s.student?.displayName,
        status: s.status,
        turnedInAt: s.turnedInAt,
      })),
      upcomingDeadlines,
      upcomingClasses: upcomingClasses.map((slot) => ({
        id: slot.id,
        courseId: slot.courseId,
        courseName: slot.course?.name || 'Class',
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        subject: slot.subject,
      })),
      attendanceOverview: {
        sessionsCount: attSessions.length,
        recordsCount: attRecords.length,
        attendanceRatePercent,
      },
      studentPerformanceOverview: {
        gradedCount: gradedSubs.length,
        averagePercent,
      },
      assignmentCompletion,
      studentDetails,
      recentActivity,
    };
  }

  /**
   * Section 3: Teacher views an assigned student's profile & progress in shared classes only.
   * Rejects any attempt to read unrelated students.
   */
  async getTeacherStudentProfile(studentId: string, teacher: AuthUser) {
    if (!this.userRepo) {
      throw new NotFoundException('User repository unavailable');
    }
    const student = await this.userRepo.findOne({
      where: { id: studentId, institutionId: teacher.institutionId },
      select: { id: true, displayName: true, email: true, avatarUrl: true, isActive: true, createdAt: true },
    });
    if (!student) {
      throw new NotFoundException('Student not found in your institution');
    }

    const teacherCourses = await this.courseRepo.find({
      where: { institutionId: teacher.institutionId },
    });
    const myEnrollments = await this.enrollmentRepo.find({
      where: { userId: teacher.id },
    });
    const myTeachingCourseIds = new Set([
      ...teacherCourses.filter((c) => c.ownerId === teacher.id).map((c) => c.id),
      ...myEnrollments
        .filter((e) => e.role === EnrollmentRole.TEACHER || e.role === EnrollmentRole.CO_TEACHER)
        .map((e) => e.courseId),
    ]);

    const studentEnrollments = await this.enrollmentRepo.find({
      where: { userId: studentId },
      relations: { course: true },
    });
    const sharedCourses = studentEnrollments
      .filter((e) => myTeachingCourseIds.has(e.courseId) && e.course?.institutionId === teacher.institutionId)
      .map((e) => ({ courseId: e.courseId, name: e.course?.name || 'Class' }));

    if (sharedCourses.length === 0 && !teacher.roles.includes(RoleName.ADMIN)) {
      throw new ForbiddenException('Access denied: student is not enrolled in any classroom you teach');
    }

    const sharedCourseIds = sharedCourses.map((c) => c.courseId);
    const submissions = sharedCourseIds.length
      ? await this.submissionRepo
          .createQueryBuilder('s')
          .innerJoinAndSelect('s.assignment', 'a')
          .leftJoinAndSelect('s.grade', 'g')
          .where('s.studentId = :studentId', { studentId })
          .andWhere('a.courseId IN (:...sharedCourseIds)', { sharedCourseIds })
          .getMany()
      : [];

    const attRecords = sharedCourseIds.length && typeof this.attRecordRepo?.createQueryBuilder === 'function'
      ? await this.attRecordRepo
          .createQueryBuilder('r')
          .innerJoinAndSelect('r.session', 'ses')
          .where('r.studentId = :studentId', { studentId })
          .andWhere('ses.courseId IN (:...sharedCourseIds)', { sharedCourseIds })
          .getMany()
      : [];

    const presentOrLate = attRecords.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;

    return {
      student,
      sharedCourses,
      submissionsCount: submissions.length,
      completedCount: submissions.filter(
        (s) =>
          s.status === SubmissionStatus.SUBMITTED ||
          s.status === SubmissionStatus.GRADED ||
          s.status === SubmissionStatus.RETURNED,
      ).length,
      attendanceRatePercent: attRecords.length ? Math.round((presentOrLate / attRecords.length) * 1000) / 10 : 100,
    };
  }

  /**
   * Section 6: Teacher scoped communication (students in taught classes, permitted teachers, approved linked parents).
   */
  async sendTeacherDirectMessage(teacher: AuthUser, dto: TeacherDirectMessageDto) {
    if (!this.userRepo || !this.userRoleRepo) {
      throw new NotFoundException('User directory unavailable');
    }
    const recipient = await this.userRepo.findOne({
      where: { id: dto.recipientId, institutionId: teacher.institutionId },
      select: { id: true, email: true, displayName: true, institutionId: true },
    });
    if (!recipient) {
      throw new NotFoundException('Recipient not found in your institution');
    }

    const recipientRoles = (
      await this.userRoleRepo.find({ where: { userId: recipient.id, institutionId: teacher.institutionId } })
    ).map((r) => r.roleName);

    const inst = typeof this.instRepo?.findOne === 'function'
      ? await this.instRepo.findOne({ where: { id: teacher.institutionId } })
      : null;
    const commPolicies = inst?.settings?.communicationPolicies || {};

    if (commPolicies.privateMessagingEnabled === false) {
      throw new ForbiddenException('Private messaging is disabled by School Administrator');
    }

    // Determine authorized relationship
    const myEnrollments = await this.enrollmentRepo.find({ where: { userId: teacher.id } });
    const taughtIds = myEnrollments
      .filter((e) => e.role === EnrollmentRole.TEACHER || e.role === EnrollmentRole.CO_TEACHER)
      .map((e) => e.courseId);

    const isStudentInTaughtClass =
      taughtIds.length > 0 &&
      Boolean(
        await this.enrollmentRepo.findOne({
          where: { userId: recipient.id, courseId: In(taughtIds) },
        }),
      );

    let isLinkedParentOfStudent = false;
    if (recipientRoles.includes(RoleName.GUARDIAN) && this.guardianRepo && taughtIds.length > 0) {
      const links = await this.guardianRepo.find({
        where: { guardianId: recipient.id, institutionId: teacher.institutionId, status: GuardianStatus.APPROVED },
      });
      const linkedStudentIds = links.map((l) => l.studentId);
      if (linkedStudentIds.length > 0) {
        const shared = await this.enrollmentRepo.findOne({
          where: { userId: In(linkedStudentIds), courseId: In(taughtIds) },
        });
        isLinkedParentOfStudent = Boolean(shared);
      }
      if (commPolicies.parentTeacherMessagingEnabled === false) {
        throw new ForbiddenException('Parent-teacher messaging is disabled by School Administrator');
      }
    }

    const isFellowTeacher =
      recipientRoles.includes(RoleName.TEACHER) || recipientRoles.includes(RoleName.CO_TEACHER);

    if (!isStudentInTaughtClass && !isLinkedParentOfStudent && !isFellowTeacher) {
      throw new ForbiddenException(
        'Access denied: teachers can only message their assigned students, approved parents, or fellow teachers',
      );
    }

    const notif = await this.notificationRepo.save(
      this.notificationRepo.create({
        userId: recipient.id,
        courseId: dto.courseId || null,
        category: NotificationCategory.NEW_ANNOUNCEMENT,
        title: `${teacher.displayName}: ${dto.subject.trim()}`,
        body: dto.message.trim(),
        referenceType: 'direct_message',
        referenceId: teacher.id,
        isRead: false,
      }),
    );

    await this.auditService.log({
      institutionId: teacher.institutionId,
      actorId: teacher.id,
      actorEmail: teacher.email,
      eventType: 'TEACHER_DIRECT_MESSAGE_SENT',
      resourceType: 'user',
      resourceId: recipient.id,
      details: { subject: dto.subject, courseId: dto.courseId || null },
    });

    return { sent: true, notificationId: notif.id, recipientId: recipient.id };
  }

  /**
   * Student Section 5: Scoped student messaging to enrolled teachers or classmates
   * strictly enforcing institution communication policies, classroom permissions, and RBAC.
   */
  async sendStudentDirectMessage(student: AuthUser, dto: StudentDirectMessageDto) {
    if (!this.userRepo) {
      throw new NotFoundException('User directory unavailable');
    }
    if (dto.recipientId === student.id) {
      throw new BadRequestException('Cannot send a direct message to yourself');
    }

    const course = await this.courseRepo.findOne({
      where: { id: dto.courseId, institutionId: student.institutionId },
    });
    if (!course) {
      throw new NotFoundException('Classroom not found in your institution');
    }

    const senderEnrollment = await this.enrollmentRepo.findOne({
      where: { courseId: dto.courseId, userId: student.id },
    });
    if (!senderEnrollment) {
      throw new ForbiddenException('Access denied: you are not enrolled in this classroom');
    }
    if (senderEnrollment.isMuted) {
      throw new ForbiddenException('You are muted in this classroom');
    }

    const recipient = await this.userRepo.findOne({
      where: { id: dto.recipientId, institutionId: student.institutionId },
      select: { id: true, email: true, displayName: true, institutionId: true },
    });
    if (!recipient) {
      throw new NotFoundException('Recipient not found in your institution');
    }

    const recipientEnrollment = await this.enrollmentRepo.findOne({
      where: { courseId: dto.courseId, userId: dto.recipientId },
    });
    const isRecipientCourseTeacher =
      course.ownerId === recipient.id ||
      recipientEnrollment?.role === EnrollmentRole.TEACHER ||
      recipientEnrollment?.role === EnrollmentRole.CO_TEACHER;
    const isRecipientClassmate = recipientEnrollment?.role === EnrollmentRole.STUDENT;

    if (!isRecipientCourseTeacher && !isRecipientClassmate) {
      throw new ForbiddenException('Students can only message teachers or classmates in shared classrooms');
    }

    const inst = typeof this.instRepo?.findOne === 'function'
      ? await this.instRepo.findOne({ where: { id: student.institutionId } })
      : null;
    const commPolicies = inst?.settings?.communicationPolicies || {};
    if (commPolicies.privateMessagingEnabled === false) {
      throw new ForbiddenException('Private messaging is disabled by School Administrator');
    }

    const classPerms = course.settings?.classroomPermissions || {};

    if (isRecipientCourseTeacher) {
      if (this.rbacService) {
        await this.rbacService.assertUserHasPermissions(student, ['messages.teachers']);
      }
      if (classPerms.studentToTeacherMessaging === false) {
        throw new ForbiddenException('Messaging teachers is disabled in this classroom');
      }
    } else if (isRecipientClassmate) {
      if (commPolicies.studentMessagingEnabled === false) {
        throw new ForbiddenException('Student messaging is disabled by School Administrator');
      }
      if (this.rbacService) {
        await this.rbacService.assertUserHasPermissions(student, ['messages.classmates']);
      }
      if (classPerms.studentToStudentMessaging === false) {
        throw new ForbiddenException('Messaging classmates is disabled in this classroom');
      }
    }

    const notif = await this.notificationRepo.save(
      this.notificationRepo.create({
        userId: recipient.id,
        courseId: course.id,
        category: NotificationCategory.NEW_COMMENT,
        title: `${student.displayName} (${course.name}): ${dto.subject.trim()}`,
        body: dto.message.trim(),
        referenceType: 'direct_message',
        referenceId: student.id,
        isRead: false,
      }),
    );

    await this.auditService.log({
      institutionId: student.institutionId,
      actorId: student.id,
      actorEmail: student.email,
      eventType: 'STUDENT_DIRECT_MESSAGE_SENT',
      resourceType: 'user',
      resourceId: recipient.id,
      details: { subject: dto.subject, courseId: course.id },
    });

    return { sent: true, notificationId: notif.id, recipientId: recipient.id };
  }

  async reportAbuse(courseId: string, user: AuthUser, reason: string) {
    const course = await this.courseRepo.findOne({
      where: { id: courseId, institutionId: user.institutionId },
    });
    if (!course) throw new NotFoundException('Class not found');

    const cleanedReason = (reason || 'Inappropriate classroom content').trim().slice(0, 1000);
    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      actorEmail: user.email,
      eventType: 'CLASS_ABUSE_REPORTED',
      resourceType: 'course',
      resourceId: courseId,
      details: { reason: cleanedReason, courseName: course.name },
    });
    return { reported: true, courseId };
  }
}
