import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { RoleName, UserRole } from '../../database/entities/user-role.entity';
import { Course, ClassStatus } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Department } from '../../database/entities/department.entity';
import { AcademicTerm } from '../../database/entities/academic-term.entity';
import { Assignment, AssignmentType } from '../../database/entities/assignment.entity';
import { Submission, SubmissionStatus } from '../../database/entities/submission.entity';
import { Grade } from '../../database/entities/grade.entity';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord, AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { Exam } from '../../database/entities/exam.entity';
import { ExamAttempt, AttemptStatus } from '../../database/entities/exam-attempt.entity';
import { Announcement, PostStatus } from '../../database/entities/announcement.entity';
import { Comment } from '../../database/entities/comment.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import {
  GuardianRelationship,
  GuardianStatus,
} from '../../database/entities/guardian-relationship.entity';
import { Session } from '../../database/entities/session.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { SchoolAnnouncement, Subject } from '../../database/entities/school-admin.entity';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { Notification, NotificationCategory, NotificationPriority } from '../../database/entities/notification.entity';
import { FinancialPartyGroup, FinancialRecord, FinancialRecordType, FinancialStatus } from '../../database/entities/financial-record.entity';
import { AuditService } from '../audit/audit.service';
import { validateAndNormalizeEmail } from '../../common/config/security-config.util';
import {
  decryptClassCode,
  encryptClassCode,
  generateClassCode12,
  hashClassCode,
} from '../../common/config/class-code.util';
import {
  AdminAssignClassroomMemberDto,
  AdminCommunicationPolicyDto,
  AdminCreateClassroomDto,
  AdminCreateSubjectDto,
  AdminInstitutionSettingsDto,
  AdminParentStudentLinkDto,
  AdminPublishSchoolAnnouncementDto,
  AdminTransferStudentDto,
  AdminUpdateClassroomDto,
  AdminUpdateExamScheduleDto,
  AdminUpdateUserDto,
  CreateFinancialRecordDto,
  UpdateFinancialRecordDto,
} from './dto/school-admin.dto';

@Injectable()
export class SchoolAdminWorkspaceService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Institution)
    private readonly instRepo: Repository<Institution>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole)
    private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(Course)
    private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Department)
    private readonly deptRepo: Repository<Department>,
    @InjectRepository(AcademicTerm)
    private readonly termRepo: Repository<AcademicTerm>,
    @InjectRepository(Assignment)
    private readonly assignRepo: Repository<Assignment>,
    @InjectRepository(Submission)
    private readonly subRepo: Repository<Submission>,
    @InjectRepository(Grade)
    private readonly gradeRepo: Repository<Grade>,
    @InjectRepository(AttendanceSession)
    private readonly attSessionRepo: Repository<AttendanceSession>,
    @InjectRepository(AttendanceRecord)
    private readonly attRecordRepo: Repository<AttendanceRecord>,
    @InjectRepository(Exam)
    private readonly examRepo: Repository<Exam>,
    @InjectRepository(ExamAttempt)
    private readonly examAttemptRepo: Repository<ExamAttempt>,
    @InjectRepository(Announcement)
    private readonly annRepo: Repository<Announcement>,
    @InjectRepository(Comment)
    private readonly commentRepo: Repository<Comment>,
    @InjectRepository(TimetableSlot)
    private readonly timetableRepo: Repository<TimetableSlot>,
    @InjectRepository(GuardianRelationship)
    private readonly guardianRepo: Repository<GuardianRelationship>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(AuditEvent)
    private readonly auditRepo: Repository<AuditEvent>,
    @InjectRepository(Subject)
    private readonly subjectRepo: Repository<Subject>,
    @InjectRepository(SchoolAnnouncement)
    private readonly schoolAnnRepo: Repository<SchoolAnnouncement>,
    @Optional()
    private readonly auditService?: AuditService,
    @Optional()
    @InjectRepository(Notification)
    private readonly notificationRepo?: Repository<Notification>,
    @Optional()
    @InjectRepository(PlatformSetting)
    private readonly platformSettingRepo?: Repository<PlatformSetting>,
    @Optional()
    @InjectRepository(FinancialRecord)
    private readonly financialRepo?: Repository<FinancialRecord>,
  ) {}

  private async getInstitutionCourses(institutionId: string) {
    return this.courseRepo.find({
      where: { institutionId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * 1. Full School/College Administrator Dashboard (strictly scoped to own institutionId)
   */
  async getExtendedDashboard(institutionId: string) {
    const [users, userRoles, courses, departments, recentEvents] = await Promise.all([
      this.userRepo.find({
        where: { institutionId },
        select: { id: true, isActive: true, approvalStatus: true },
      }),
      this.userRoleRepo.find({ where: { institutionId } }),
      this.getInstitutionCourses(institutionId),
      this.deptRepo.find({ where: { institutionId } }),
      this.auditRepo.find({
        where: { institutionId },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
    ]);

    const distinctByRole = (targets: RoleName[]) =>
      new Set(userRoles.filter((ur) => targets.includes(ur.roleName)).map((ur) => ur.userId)).size;

    const totalUsers = users.length;
    const activeUsers = users.filter((u) => u.isActive).length;
    const pendingTeacherApprovals = users.filter((u) => u.approvalStatus === 'PENDING').length;

    const totalTeachers = distinctByRole([RoleName.TEACHER, RoleName.CO_TEACHER]);
    const totalStudents = distinctByRole([RoleName.STUDENT]);
    const totalParents = distinctByRole([RoleName.GUARDIAN]);
    const totalCourses = courses.length;
    const activeCourses = courses.filter((c) => c.status === ClassStatus.ACTIVE).length;

    const courseIds = courses.map((c) => c.id);

    // Attendance Overview
    const attSessions = courseIds.length
      ? await this.attSessionRepo.find({ where: { courseId: In(courseIds) } })
      : [];
    const sessionIds = attSessions.map((s) => s.id);
    const attRecords = sessionIds.length
      ? await this.attRecordRepo.find({ where: { sessionId: In(sessionIds) } })
      : [];
    const presentCount = attRecords.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;
    const attendanceRate = attRecords.length
      ? Math.round((presentCount / attRecords.length) * 1000) / 10
      : 0;

    // Assignment Completion
    const assignments = courseIds.length
      ? await this.assignRepo.find({ where: { courseId: In(courseIds) } })
      : [];
    const gradedWorkIds = assignments
      .filter((a) => a.type !== AssignmentType.MATERIAL)
      .map((a) => a.id);
    const submissions = gradedWorkIds.length
      ? await this.subRepo.find({ where: { assignmentId: In(gradedWorkIds) } })
      : [];
    const completedSubmissions = submissions.filter(
      (s) =>
        s.status === SubmissionStatus.SUBMITTED ||
        s.status === SubmissionStatus.GRADED ||
        s.status === SubmissionStatus.RETURNED,
    ).length;
    const assignmentCompletionRate = submissions.length
      ? Math.round((completedSubmissions / submissions.length) * 1000) / 10
      : 0;

    // Exam Performance
    const exams = courseIds.length
      ? await this.examRepo.find({ where: { courseId: In(courseIds) } })
      : [];
    const examIds = exams.map((e) => e.id);
    const attempts = examIds.length
      ? await this.examAttemptRepo.find({ where: { examId: In(examIds) } })
      : [];
    const scoredAttempts = attempts.filter(
      (a) => a.finalScore != null || a.autoScore != null,
    );
    const averageExamScore = scoredAttempts.length
      ? Math.round(
          (scoredAttempts.reduce(
            (sum, a) => sum + Number(a.finalScore ?? a.autoScore ?? 0),
            0,
          ) /
            scoredAttempts.length) *
            10,
        ) / 10
      : 0;

    const financialSummary = await this.computeFinancialSummary(institutionId);

    return {
      totalUsers,
      activeUsers,
      suspendedUsers: totalUsers - activeUsers,
      pendingTeacherApprovals,
      totalStudents,
      totalTeachers,
      totalParents,
      totalCourses,
      activeCourses,
      totalDepartments: departments.length,
      attendanceOverview: {
        sessionsCount: attSessions.length,
        recordsCount: attRecords.length,
        presentOrLateCount: presentCount,
        absentCount: attRecords.filter((r) => r.status === AttendanceStatus.ABSENT).length,
        attendanceRatePercent: attendanceRate,
      },
      assignmentCompletion: {
        totalAssignments: gradedWorkIds.length,
        totalSubmissions: submissions.length,
        completedCount: completedSubmissions,
        missingCount: submissions.filter((s) => s.status === SubmissionStatus.MISSING).length,
        completionRatePercent: assignmentCompletionRate,
      },
      examPerformance: {
        totalExams: exams.length,
        attemptsCount: attempts.length,
        completedAttempts: attempts.filter((a) => a.status !== AttemptStatus.IN_PROGRESS).length,
        averageScore: averageExamScore,
      },
      financialSummary,
      recentSecurityEvents: recentEvents,
      recentActivities: recentEvents,
    };
  }

  /**
   * 2. User & Parent-Child Management (institution-isolated, anti-escalation)
   */
  async updateUser(
    institutionId: string,
    adminId: string,
    targetUserId: string,
    dto: AdminUpdateUserDto,
  ) {
    const user = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!user) throw new NotFoundException('User not found in institution');

    if (targetUserId === adminId && dto.isActive === false) {
      throw new BadRequestException('Cannot suspend your own account');
    }

    if (dto.displayName !== undefined) user.displayName = dto.displayName.trim();
    if (dto.phone !== undefined) user.phone = dto.phone?.trim() || (null as any);
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.isMessagingRestricted !== undefined) {
      user.isMessagingRestricted = dto.isMessagingRestricted;
    }

    const saved = await this.userRepo.save(user);
    if (dto.isActive === false) {
      await this.sessionRepo.update(
        { userId: targetUserId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    }

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_USER_UPDATED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: dto as Record<string, any>,
    });

    return {
      id: saved.id,
      email: saved.email,
      displayName: saved.displayName,
      phone: saved.phone,
      isActive: saved.isActive,
      approvalStatus: saved.approvalStatus,
      isMessagingRestricted: saved.isMessagingRestricted,
    };
  }

  async approveOrRejectUserRegistration(
    institutionId: string,
    adminId: string,
    targetUserId: string,
    approve: boolean,
  ) {
    const target = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!target) throw new NotFoundException('User not found in institution');

    target.approvalStatus = approve ? 'APPROVED' : 'REJECTED';
    target.isActive = approve;
    await this.userRepo.save(target);

    if (!approve) {
      await this.sessionRepo.update(
        { userId: targetUserId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    }

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: approve ? 'TEACHER_REGISTRATION_APPROVED' : 'TEACHER_REGISTRATION_REJECTED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { email: target.email, approvalStatus: target.approvalStatus },
    });

    return {
      userId: target.id,
      approvalStatus: target.approvalStatus,
      isActive: target.isActive,
    };
  }

  async removeUser(institutionId: string, adminId: string, targetUserId: string) {
    if (targetUserId === adminId) {
      throw new BadRequestException('Cannot remove your own administrator account');
    }
    const target = await this.userRepo.findOne({ where: { id: targetUserId, institutionId } });
    if (!target) throw new NotFoundException('User not found in institution');

    target.isActive = false;
    target.approvalStatus = 'REMOVED';
    await this.userRepo.save(target);

    await this.sessionRepo.update(
      { userId: targetUserId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_USER_REMOVED',
      resourceType: 'user',
      resourceId: targetUserId,
      details: { email: target.email },
    });

    return { removed: true, userId: targetUserId };
  }

  async listParentStudentLinks(institutionId: string) {
    const links = await this.guardianRepo.find({
      where: { institutionId },
      relations: { guardian: true, student: true },
      order: { createdAt: 'DESC' },
    });
    return links.map((l) => ({
      id: l.id,
      status: l.status,
      summaryFrequency: l.summaryFrequency,
      createdAt: l.createdAt,
      guardian: {
        id: l.guardian?.id,
        email: l.guardian?.email,
        displayName: l.guardian?.displayName,
      },
      student: {
        id: l.student?.id,
        email: l.student?.email,
        displayName: l.student?.displayName,
      },
    }));
  }

  async linkParentToStudent(
    institutionId: string,
    adminId: string,
    dto: AdminParentStudentLinkDto,
  ) {
    const guardianEmail = validateAndNormalizeEmail(dto.guardianEmail);
    const studentEmail = validateAndNormalizeEmail(dto.studentEmail);

    const guardian = await this.userRepo.findOne({ where: { email: guardianEmail, institutionId } });
    const student = await this.userRepo.findOne({ where: { email: studentEmail, institutionId } });
    if (!guardian || !student) {
      throw new NotFoundException('Guardian or student not found in your institution');
    }
    if (guardian.id === student.id) {
      throw new BadRequestException('Guardian and student cannot be the same user');
    }

    const inst = typeof this.instRepo?.findOne === 'function'
      ? await this.instRepo.findOne({ where: { id: institutionId } })
      : null;
    if (inst?.settings?.allowMultipleGuardians === false) {
      const existingApproved = await this.guardianRepo.find({
        where: { studentId: student.id, institutionId, status: GuardianStatus.APPROVED },
      });
      if (existingApproved.some((r) => r.guardianId !== guardian.id)) {
        throw new ForbiddenException('Institution policy permits only one approved guardian per student');
      }
    }

    let rel = await this.guardianRepo.findOne({
      where: { guardianId: guardian.id, studentId: student.id },
    });
    if (!rel) {
      rel = this.guardianRepo.create({
        guardianId: guardian.id,
        studentId: student.id,
        institutionId,
        status: GuardianStatus.APPROVED,
        approvedBy: adminId,
        summaryFrequency: dto.summaryFrequency || 'WEEKLY',
      });
    } else {
      rel.status = GuardianStatus.APPROVED;
      rel.approvedBy = adminId;
    }
    const saved = await this.guardianRepo.save(rel);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_PARENT_LINK_APPROVED',
      resourceType: 'guardian_relationship',
      resourceId: saved.id,
      details: { guardianId: guardian.id, studentId: student.id },
    });

    return saved;
  }

  async revokeParentStudentLink(institutionId: string, adminId: string, linkId: string) {
    const rel = await this.guardianRepo.findOne({ where: { id: linkId, institutionId } });
    if (!rel) throw new NotFoundException('Parent-child relationship not found');

    rel.status = GuardianStatus.REVOKED;
    await this.guardianRepo.save(rel);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_PARENT_LINK_REVOKED',
      resourceType: 'guardian_relationship',
      resourceId: linkId,
    });

    return { revoked: true, id: linkId };
  }

  /**
   * 3. Classroom, Member, Transfer, & Subject Management
   */
  async listClassrooms(institutionId: string) {
    const courses = await this.getInstitutionCourses(institutionId);
    const courseIds = courses.map((c) => c.id);
    const enrollments = courseIds.length
      ? await this.enrollmentRepo.find({ where: { courseId: In(courseIds) } })
      : [];
    const ownerIds = Array.from(new Set(courses.map((c) => c.ownerId)));
    const owners = ownerIds.length
      ? await this.userRepo.find({
          where: { id: In(ownerIds) },
          select: { id: true, displayName: true, email: true },
        })
      : [];
    const ownerMap = new Map(owners.map((o) => [o.id, o]));

    return courses.map((c) => {
      const members = enrollments.filter((e) => e.courseId === c.id);
      const owner = ownerMap.get(c.ownerId);
      return {
        id: c.id,
        name: c.name,
        section: c.section,
        subject: c.subject,
        room: c.room,
        classCode: decryptClassCode(c.classCodeEncrypted, c.id, c.classCode),
        status: c.status,
        departmentId: c.departmentId,
        termId: c.termId,
        ownerId: c.ownerId,
        ownerName: owner?.displayName || 'Unassigned',
        teacherCount: members.filter(
          (m) => m.role === EnrollmentRole.TEACHER || m.role === EnrollmentRole.CO_TEACHER,
        ).length,
        studentCount: members.filter((m) => m.role === EnrollmentRole.STUDENT).length,
        createdAt: c.createdAt,
      };
    });
  }

  async createClassroom(institutionId: string, adminId: string, dto: AdminCreateClassroomDto) {
    const ownerId = dto.teacherId || adminId;
    const owner = await this.userRepo.findOne({ where: { id: ownerId, institutionId } });
    if (!owner) throw new NotFoundException('Assigned teacher not found in institution');

    let plainCode = generateClassCode12();
    let classCodeHash = hashClassCode(plainCode);
    for (let attempt = 0; attempt < 20; attempt++) {
      const existsHash = await this.courseRepo.findOne({ where: { classCodeHash } });
      const existsLegacy = await this.courseRepo.findOne({ where: { classCode: plainCode } });
      if (!existsHash && !existsLegacy) break;
      plainCode = generateClassCode12();
      classCodeHash = hashClassCode(plainCode);
    }
    const courseId = crypto.randomUUID();
    const classCodeEncrypted = encryptClassCode(plainCode, courseId);

    const created = await this.dataSource.transaction(async (manager) => {
      const course = manager.create(Course, {
        id: courseId,
        institutionId,
        ownerId: owner.id,
        name: dto.name.trim(),
        section: dto.section?.trim() || null,
        subject: dto.subject?.trim() || null,
        room: dto.room?.trim() || null,
        description: dto.description?.trim() || null,
        departmentId: dto.departmentId || null,
        termId: dto.termId || null,
        classCode: null,
        classCodeHash,
        classCodeEncrypted,
        status: ClassStatus.ACTIVE,
      });
      await manager.save(course);

      const enr = manager.create(Enrollment, {
        courseId: course.id,
        userId: owner.id,
        role: EnrollmentRole.TEACHER,
      });
      await manager.save(enr);
      return course;
    });

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_CLASSROOM_CREATED',
      resourceType: 'course',
      resourceId: created.id,
      details: { name: created.name, ownerId: owner.id },
    });

    const { classCodeHash: _h, classCodeEncrypted: _e, ...safeCreated } = created as any;
    return {
      ...safeCreated,
      classCode: plainCode,
    };
  }

  async updateClassroom(
    institutionId: string,
    adminId: string,
    courseId: string,
    dto: AdminUpdateClassroomDto,
  ) {
    const course = await this.courseRepo.findOne({ where: { id: courseId, institutionId } });
    if (!course) throw new NotFoundException('Classroom not found in institution');

    if (dto.name !== undefined) course.name = dto.name.trim();
    if (dto.section !== undefined) course.section = dto.section?.trim() || null;
    if (dto.subject !== undefined) course.subject = dto.subject?.trim() || null;
    if (dto.room !== undefined) course.room = dto.room?.trim() || null;
    if (dto.description !== undefined) course.description = dto.description?.trim() || null;
    if (dto.departmentId !== undefined) course.departmentId = dto.departmentId;
    if (dto.termId !== undefined) course.termId = dto.termId;
    if (dto.status !== undefined) course.status = dto.status;
    if (dto.streamPermission !== undefined) course.streamPermission = dto.streamPermission;

    const saved = await this.courseRepo.save(course);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_CLASSROOM_UPDATED',
      resourceType: 'course',
      resourceId: courseId,
      details: dto as Record<string, any>,
    });

    return saved;
  }

  async deleteClassroomConfirmed(
    institutionId: string,
    adminId: string,
    courseId: string,
    confirmed: boolean,
  ) {
    if (!confirmed) {
      throw new BadRequestException('Explicit confirmation (?confirm=true) is required to delete a classroom');
    }
    const course = await this.courseRepo.findOne({ where: { id: courseId, institutionId } });
    if (!course) throw new NotFoundException('Classroom not found in institution');

    course.status = ClassStatus.DELETED;
    course.codeEnabled = false;
    await this.courseRepo.save(course);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_CLASSROOM_DELETED',
      resourceType: 'course',
      resourceId: courseId,
      details: { name: course.name },
    });

    return { deleted: true, courseId };
  }

  async assignClassroomMember(
    institutionId: string,
    adminId: string,
    courseId: string,
    dto: AdminAssignClassroomMemberDto,
  ) {
    const course = await this.courseRepo.findOne({ where: { id: courseId, institutionId } });
    if (!course) throw new NotFoundException('Classroom not found in institution');

    const user = await this.userRepo.findOne({ where: { id: dto.userId, institutionId } });
    if (!user) throw new NotFoundException('User not found in institution');

    let enr = await this.enrollmentRepo.findOne({ where: { courseId, userId: dto.userId } });
    if (!enr) {
      enr = this.enrollmentRepo.create({ courseId, userId: dto.userId, role: dto.role });
    } else {
      enr.role = dto.role;
    }
    const saved = await this.enrollmentRepo.save(enr);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_CLASSROOM_MEMBER_ASSIGNED',
      resourceType: 'course',
      resourceId: courseId,
      details: { userId: dto.userId, role: dto.role },
    });

    return saved;
  }

  async transferStudentBetweenClassrooms(
    institutionId: string,
    adminId: string,
    dto: AdminTransferStudentDto,
  ) {
    if (dto.fromCourseId === dto.toCourseId) {
      throw new BadRequestException('Source and destination classrooms must be different');
    }
    const [fromCourse, toCourse, student] = await Promise.all([
      this.courseRepo.findOne({ where: { id: dto.fromCourseId, institutionId } }),
      this.courseRepo.findOne({ where: { id: dto.toCourseId, institutionId } }),
      this.userRepo.findOne({ where: { id: dto.studentId, institutionId } }),
    ]);
    if (!fromCourse || !toCourse) {
      throw new NotFoundException('Source or destination classroom not found in institution');
    }
    if (!student) {
      throw new NotFoundException('Student not found in institution');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Enrollment, { courseId: dto.fromCourseId, userId: dto.studentId });
      const existingTarget = await manager.findOne(Enrollment, {
        where: { courseId: dto.toCourseId, userId: dto.studentId },
      });
      if (!existingTarget) {
        await manager.save(
          manager.create(Enrollment, {
            courseId: dto.toCourseId,
            userId: dto.studentId,
            role: EnrollmentRole.STUDENT,
          }),
        );
      }
    });

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_STUDENT_TRANSFERRED',
      resourceType: 'user',
      resourceId: dto.studentId,
      details: { fromCourseId: dto.fromCourseId, toCourseId: dto.toCourseId },
    });

    return { transferred: true, studentId: dto.studentId, toCourseId: dto.toCourseId };
  }

  async listSubjects(institutionId: string) {
    return this.subjectRepo.find({ where: { institutionId }, order: { name: 'ASC' } });
  }

  async createSubject(institutionId: string, adminId: string, dto: AdminCreateSubjectDto) {
    const cleanName = dto.name.trim();
    const existing = await this.subjectRepo.findOne({
      where: { institutionId, name: cleanName },
    });
    if (existing) throw new ConflictException(`Subject "${cleanName}" already exists`);

    const saved = await this.subjectRepo.save(
      this.subjectRepo.create({
        institutionId,
        name: cleanName,
        code: dto.code?.trim() || null,
        departmentId: dto.departmentId || null,
        description: dto.description?.trim() || null,
      }),
    );

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_SUBJECT_CREATED',
      resourceType: 'subject',
      resourceId: saved.id,
      details: { name: saved.name, code: saved.code },
    });

    return saved;
  }

  async deleteSubject(institutionId: string, adminId: string, subjectId: string) {
    const sub = await this.subjectRepo.findOne({ where: { id: subjectId, institutionId } });
    if (!sub) throw new NotFoundException('Subject not found in institution');
    await this.subjectRepo.remove(sub);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_SUBJECT_DELETED',
      resourceType: 'subject',
      resourceId: subjectId,
    });
    return { deleted: true };
  }

  async listInstitutionTimetables(institutionId: string) {
    return this.timetableRepo.find({
      where: { institutionId },
      relations: { course: true, teacher: true },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  /**
   * 4. Academic Management (Institution-Scoped Assignments, Submissions, Attendance, Exam Schedules & Results)
   */
  async getAcademicOverview(institutionId: string) {
    const courses = await this.getInstitutionCourses(institutionId);
    const courseIds = courses.map((c) => c.id);
    const courseNameMap = new Map(courses.map((c) => [c.id, c.name]));

    if (courseIds.length === 0) {
      return { assignments: [], submissions: [], attendanceSessions: [], exams: [] };
    }

    const [assignments, attendanceSessions, exams] = await Promise.all([
      this.assignRepo.find({
        where: { courseId: In(courseIds) },
        order: { createdAt: 'DESC' },
        take: 100,
      }),
      this.attSessionRepo.find({
        where: { courseId: In(courseIds) },
        relations: { records: true },
        order: { sessionDate: 'DESC' },
        take: 80,
      }),
      this.examRepo.find({
        where: { courseId: In(courseIds) },
        relations: { attempts: true },
        order: { startsAt: 'DESC' },
        take: 80,
      }),
    ]);

    const assignIds = assignments.map((a) => a.id);
    const submissions = assignIds.length
      ? await this.subRepo.find({
          where: { assignmentId: In(assignIds) },
          relations: { student: true, grade: true, assignment: true },
          order: { updatedAt: 'DESC' },
          take: 120,
        })
      : [];

    return {
      assignments: assignments.map((a) => ({
        id: a.id,
        courseId: a.courseId,
        courseName: courseNameMap.get(a.courseId) || 'Class',
        title: a.title,
        type: a.type,
        status: a.status,
        points: a.points,
        dueAt: a.dueAt,
      })),
      submissions: submissions.map((s) => ({
        id: s.id,
        assignmentTitle: s.assignment?.title || 'Assignment',
        studentId: s.studentId,
        studentName: s.student?.displayName || 'Student',
        status: s.status,
        isLate: s.isLate,
        earnedPoints: s.grade?.earnedPoints ?? null,
        updatedAt: s.updatedAt,
      })),
      attendanceSessions: attendanceSessions.map((ses) => {
        const recs = ses.records || [];
        return {
          id: ses.id,
          courseId: ses.courseId,
          courseName: courseNameMap.get(ses.courseId) || 'Class',
          title: ses.title || ses.sessionDate,
          sessionDate: ses.sessionDate,
          totalRecords: recs.length,
          presentCount: recs.filter((r) => r.status === AttendanceStatus.PRESENT).length,
          absentCount: recs.filter((r) => r.status === AttendanceStatus.ABSENT).length,
          lateCount: recs.filter((r) => r.status === AttendanceStatus.LATE).length,
        };
      }),
      exams: exams.map((ex) => {
        const atts = ex.attempts || [];
        const scored = atts.filter((a) => a.finalScore != null || a.autoScore != null);
        const avg = scored.length
          ? Math.round(
              (scored.reduce((s, a) => s + Number(a.finalScore ?? a.autoScore ?? 0), 0) /
                scored.length) *
                10,
            ) / 10
          : null;
        return {
          id: ex.id,
          courseId: ex.courseId,
          courseName: courseNameMap.get(ex.courseId) || 'Class',
          title: ex.title,
          status: ex.status,
          durationMinutes: ex.durationMinutes,
          startsAt: ex.startsAt,
          endsAt: ex.endsAt,
          attemptsCount: atts.length,
          averageScore: avg,
        };
      }),
    };
  }

  async updateExamSchedule(
    institutionId: string,
    adminId: string,
    examId: string,
    dto: AdminUpdateExamScheduleDto,
  ) {
    const exam = await this.examRepo.findOne({
      where: { id: examId },
      relations: { course: true },
    });
    if (!exam || exam.course?.institutionId !== institutionId) {
      throw new NotFoundException('Examination not found in your institution');
    }

    if (dto.startsAt) exam.startsAt = new Date(dto.startsAt);
    if (dto.endsAt) exam.endsAt = new Date(dto.endsAt);
    if (dto.durationMinutes !== undefined) exam.durationMinutes = dto.durationMinutes;
    if (dto.status !== undefined) exam.status = dto.status;

    if (exam.endsAt <= exam.startsAt) {
      throw new BadRequestException('Exam end time must be after start time');
    }

    const saved = await this.examRepo.save(exam);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_EXAM_SCHEDULE_UPDATED',
      resourceType: 'exam',
      resourceId: examId,
      details: dto as Record<string, any>,
    });

    return saved;
  }

  /**
   * 6. Communication Policies, Message Moderation & School Announcements
   */
  async getCommunicationOverview(institutionId: string) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');

    const policies = {
      studentMessagingEnabled: true,
      privateMessagingEnabled: true,
      groupDiscussionsEnabled: true,
      parentTeacherMessagingEnabled: true,
      ...(inst.settings?.communicationPolicies || {}),
    };

    const courses = await this.getInstitutionCourses(institutionId);
    const courseIds = courses.map((c) => c.id);
    const courseMap = new Map(courses.map((c) => [c.id, c.name]));

    const [recentPosts, reportedAudits, schoolAnnouncements] = await Promise.all([
      courseIds.length
        ? this.annRepo.find({
            where: { courseId: In(courseIds), status: PostStatus.PUBLISHED },
            relations: { author: true },
            order: { createdAt: 'DESC' },
            take: 40,
          })
        : [],
      this.auditRepo.find({
        where: { institutionId, eventType: 'CLASS_ABUSE_REPORTED' },
        order: { createdAt: 'DESC' },
        take: 25,
      }),
      this.schoolAnnRepo.find({
        where: { institutionId },
        order: { isPinned: 'DESC', createdAt: 'DESC' },
        take: 30,
      }),
    ]);

    return {
      policies,
      schoolAnnouncements,
      reportedEvents: reportedAudits,
      recentClassMessages: recentPosts.map((p) => ({
        id: p.id,
        courseId: p.courseId,
        courseName: courseMap.get(p.courseId) || 'Class',
        authorId: p.authorId,
        authorName: p.author?.displayName || 'User',
        content: p.content,
        createdAt: p.createdAt,
      })),
    };
  }

  async updateCommunicationPolicies(
    institutionId: string,
    adminId: string,
    dto: AdminCommunicationPolicyDto,
  ) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');

    const nextPolicies = {
      studentMessagingEnabled: true,
      privateMessagingEnabled: true,
      groupDiscussionsEnabled: true,
      parentTeacherMessagingEnabled: true,
      ...(inst.settings?.communicationPolicies || {}),
      ...dto,
    };

    inst.settings = {
      ...(inst.settings || {}),
      communicationPolicies: nextPolicies,
    };
    await this.instRepo.save(inst);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_COMMUNICATION_POLICIES_UPDATED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: nextPolicies,
    });

    return nextPolicies;
  }

  async moderateMessage(
    institutionId: string,
    adminId: string,
    messageType: 'announcement' | 'comment',
    messageId: string,
  ) {
    if (messageType === 'announcement') {
      const ann = await this.annRepo.findOne({
        where: { id: messageId },
        relations: { course: true },
      });
      if (!ann || ann.course?.institutionId !== institutionId) {
        throw new NotFoundException('Announcement not found in your institution');
      }
      ann.status = PostStatus.DELETED;
      await this.annRepo.save(ann);
    } else {
      const comment = await this.commentRepo.findOne({ where: { id: messageId } });
      if (!comment) throw new NotFoundException('Comment not found');
      let courseInstId: string | null = null;
      if (comment.announcementId) {
        const ann = await this.annRepo.findOne({
          where: { id: comment.announcementId },
          relations: { course: true },
        });
        courseInstId = ann?.course?.institutionId || null;
      } else if (comment.assignmentId) {
        const assign = await this.assignRepo.findOne({
          where: { id: comment.assignmentId },
          relations: { course: true },
        });
        courseInstId = assign?.course?.institutionId || null;
      }
      if (courseInstId !== institutionId) {
        throw new ForbiddenException('Cross-institution message moderation is forbidden');
      }
      await this.commentRepo.remove(comment);
    }

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'ADMIN_MESSAGE_MODERATED',
      resourceType: messageType,
      resourceId: messageId,
    });

    return { moderated: true, messageType, messageId };
  }

  async publishSchoolAnnouncement(
    institutionId: string,
    adminId: string,
    dto: AdminPublishSchoolAnnouncementDto,
  ) {
    const saved = await this.schoolAnnRepo.save(
      this.schoolAnnRepo.create({
        institutionId,
        authorId: adminId,
        title: dto.title.trim(),
        content: dto.content.trim(),
        audience: (dto.audience || 'ALL').toUpperCase(),
        isPinned: Boolean(dto.isPinned),
      }),
    );

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'SCHOOL_ANNOUNCEMENT_PUBLISHED',
      resourceType: 'school_announcement',
      resourceId: saved.id,
      details: { title: saved.title, audience: saved.audience },
    });

    if (typeof this.notificationRepo?.save === 'function') {
      const aud = (saved.audience || 'ALL').toUpperCase();
      const roles =
        aud === 'PARENTS' || aud === 'GUARDIANS'
          ? [RoleName.GUARDIAN]
          : aud === 'TEACHERS'
            ? [RoleName.TEACHER, RoleName.CO_TEACHER]
            : aud === 'STUDENTS'
              ? [RoleName.STUDENT, RoleName.GUARDIAN]
              : [RoleName.TEACHER, RoleName.CO_TEACHER, RoleName.STUDENT, RoleName.GUARDIAN];
      const userRoles =
        typeof this.userRoleRepo?.find === 'function'
          ? await this.userRoleRepo.find({ where: { institutionId, roleName: In(roles) } }).catch(() => [])
          : [];
      const recipients = Array.from(new Set(userRoles.map((ur) => ur.userId))).filter((uid) => uid !== adminId);
      for (const uid of recipients) {
        await this.notificationRepo
          .save(
            this.notificationRepo.create({
              userId: uid,
              courseId: null,
              category: NotificationCategory.NEW_ANNOUNCEMENT,
              priority: saved.isPinned ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
              title: `School Announcement: ${saved.title}`,
              body: saved.content.slice(0, 180),
              referenceType: 'school_announcement',
              referenceId: saved.id,
              isRead: false,
            }),
          )
          .catch(() => undefined);
      }
    }

    return saved;
  }

  async deleteSchoolAnnouncement(institutionId: string, adminId: string, id: string) {
    const item = await this.schoolAnnRepo.findOne({ where: { id, institutionId } });
    if (!item) throw new NotFoundException('School announcement not found');
    await this.schoolAnnRepo.remove(item);
    return { deleted: true };
  }

  /**
   * 7. Comprehensive School Reports & Analytics
   */
  async getComprehensiveReports(institutionId: string) {
    const [users, userRoles, courses] = await Promise.all([
      this.userRepo.find({
        where: { institutionId },
        select: { id: true, displayName: true, email: true, isActive: true },
      }),
      this.userRoleRepo.find({ where: { institutionId } }),
      this.getInstitutionCourses(institutionId),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const courseIds = courses.map((c) => c.id);

    const [enrollments, assignments, attSessions, exams] = courseIds.length
      ? await Promise.all([
          this.enrollmentRepo.find({ where: { courseId: In(courseIds) } }),
          this.assignRepo.find({ where: { courseId: In(courseIds) } }),
          this.attSessionRepo.find({
            where: { courseId: In(courseIds) },
            relations: { records: true },
          }),
          this.examRepo.find({
            where: { courseId: In(courseIds) },
            relations: { attempts: true },
          }),
        ])
      : [[], [], [], []];

    const assignIds = assignments.filter((a) => a.type !== AssignmentType.MATERIAL).map((a) => a.id);
    const submissions = assignIds.length
      ? await this.subRepo.find({
          where: { assignmentId: In(assignIds) },
          relations: { grade: true, assignment: true },
        })
      : [];

    // Student performance breakdown
    const studentIds = Array.from(
      new Set(userRoles.filter((r) => r.roleName === RoleName.STUDENT).map((r) => r.userId)),
    );
    const studentPerformance = studentIds.slice(0, 50).map((sid) => {
      const stu = userMap.get(sid);
      const stuSubs = submissions.filter((s) => s.studentId === sid);
      const completed = stuSubs.filter(
        (s) =>
          s.status === SubmissionStatus.SUBMITTED ||
          s.status === SubmissionStatus.GRADED ||
          s.status === SubmissionStatus.RETURNED,
      ).length;
      const graded = stuSubs.filter((s) => s.grade?.earnedPoints != null && Number(s.assignment?.points || 0) > 0);
      const avgGrade = graded.length
        ? Math.round(
            (graded.reduce(
              (acc, s) => acc + (Number(s.grade!.earnedPoints) / Number(s.assignment!.points)) * 100,
              0,
            ) /
              graded.length) *
              10,
          ) / 10
        : null;

      return {
        studentId: sid,
        displayName: stu?.displayName || 'Student',
        email: stu?.email || '',
        totalSubmissions: stuSubs.length,
        completedCount: completed,
        averagePercent: avgGrade,
      };
    });

    // Teacher performance breakdown
    const teacherIds = Array.from(
      new Set(
        userRoles
          .filter((r) => r.roleName === RoleName.TEACHER || r.roleName === RoleName.CO_TEACHER)
          .map((r) => r.userId),
      ),
    );
    const teacherPerformance = teacherIds.slice(0, 50).map((tid) => {
      const t = userMap.get(tid);
      const taughtCourses = courses.filter((c) => c.ownerId === tid);
      const createdAssignments = assignments.filter((a) => a.createdBy === tid).length;
      const markedSessions = attSessions.filter((s) => s.createdBy === tid).length;
      return {
        teacherId: tid,
        displayName: t?.displayName || 'Teacher',
        email: t?.email || '',
        classesCount: taughtCourses.length,
        assignmentsCreated: createdAssignments,
        attendanceSessionsHeld: markedSessions,
      };
    });

    // Classroom performance summary
    const classroomPerformance = courses.map((c) => {
      const cAssigns = assignments.filter((a) => a.courseId === c.id && a.type !== AssignmentType.MATERIAL);
      const cSubs = submissions.filter((s) => s.assignment?.courseId === c.id);
      const cDone = cSubs.filter(
        (s) =>
          s.status === SubmissionStatus.SUBMITTED ||
          s.status === SubmissionStatus.GRADED ||
          s.status === SubmissionStatus.RETURNED,
      ).length;
      const cMembers = enrollments.filter((e) => e.courseId === c.id && e.role === EnrollmentRole.STUDENT).length;
      return {
        courseId: c.id,
        courseName: c.name,
        studentCount: cMembers,
        assignmentsCount: cAssigns.length,
        submissionCompletionPercent: cSubs.length ? Math.round((cDone / cSubs.length) * 1000) / 10 : 0,
      };
    });

    // Exam summary
    const examResults = exams.map((ex) => {
      const atts = ex.attempts || [];
      const scored = atts.filter((a) => a.finalScore != null || a.autoScore != null);
      const avg = scored.length
        ? Math.round(
            (scored.reduce((sum, a) => sum + Number(a.finalScore ?? a.autoScore ?? 0), 0) /
              scored.length) *
              10,
          ) / 10
        : 0;
      return {
        examId: ex.id,
        title: ex.title,
        attemptsCount: atts.length,
        averageScore: avg,
      };
    });

    const allRecs = attSessions.flatMap((s) => s.records || []);
    return {
      studentPerformance,
      teacherPerformance,
      classroomPerformance,
      examResults,
      attendanceSummary: {
        sessionsCount: attSessions.length,
        totalRecords: allRecs.length,
        presentCount: allRecs.filter((r) => r.status === AttendanceStatus.PRESENT).length,
        absentCount: allRecs.filter((r) => r.status === AttendanceStatus.ABSENT).length,
        lateCount: allRecs.filter((r) => r.status === AttendanceStatus.LATE).length,
        excusedCount: allRecs.filter((r) => r.status === AttendanceStatus.EXCUSED).length,
      },
      assignmentCompletionSummary: {
        totalAssignments: assignIds.length,
        totalSubmissions: submissions.length,
        completedCount: submissions.filter(
          (s) =>
            s.status === SubmissionStatus.SUBMITTED ||
            s.status === SubmissionStatus.GRADED ||
            s.status === SubmissionStatus.RETURNED,
        ).length,
      },
    };
  }

  /**
   * 8. Full Institution Settings (profile, branding, academic year, notifications, communication & security)
   * Note: Strictly isolated to actor's institutionId — NEVER touches platform_settings!
   */
  async getInstitutionSettings(institutionId: string) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');

    const s = inst.settings || {};
    return {
      institutionId: inst.id,
      name: inst.name,
      slug: inst.slug,
      domain: inst.domain || '',
      contactEmail: inst.contactEmail || '',
      academicYear: s.academicYear || '2026-2027',
      brandingPrimaryColor: s.brandingPrimaryColor || '#137333',
      brandingTagline: s.brandingTagline || '',
      brandingLogoUrl: s.brandingLogoUrl || '',
      requireTeacherApproval: Boolean(s.requireTeacherApproval),
      enforceMfaForStaff: Boolean(s.enforceMfaForStaff),
      allowSelfRegistration: s.allowSelfRegistration !== false,
      emailDigestsEnabled: s.emailDigestsEnabled !== false,
      pushAnnouncementsEnabled: s.pushAnnouncementsEnabled !== false,
      attendanceAlertsEnabled: s.attendanceAlertsEnabled !== false,
      allowMultipleGuardians: s.allowMultipleGuardians !== false,
      requireAdminGuardianApproval: Boolean(s.requireAdminGuardianApproval),
      communicationPolicies: {
        studentMessagingEnabled: true,
        privateMessagingEnabled: true,
        groupDiscussionsEnabled: true,
        parentTeacherMessagingEnabled: true,
        ...(s.communicationPolicies || {}),
      },
    };
  }

  async updateInstitutionSettings(
    institutionId: string,
    adminId: string,
    dto: AdminInstitutionSettingsDto,
  ) {
    const inst = await this.instRepo.findOne({ where: { id: institutionId } });
    if (!inst) throw new NotFoundException('Institution not found');

    if (typeof this.platformSettingRepo?.findOne === 'function') {
      const platform = await this.platformSettingRepo.findOne({ where: { key: 'global' } }).catch(() => null);
      if (platform) {
        if (platform.allowUserSelfRegistration === false && dto.allowSelfRegistration === true) {
          throw new ForbiddenException('Cannot override platform restriction: self-registration is disabled globally');
        }
        if (platform.enforceMfaForAdmins === true && dto.enforceMfaForStaff === false) {
          throw new ForbiddenException('Cannot override platform security policy: MFA enforcement is enabled globally');
        }
        if (platform.emailNotificationsEnabled === false && dto.emailDigestsEnabled === true) {
          throw new ForbiddenException('Cannot override platform notification policy: email notifications are disabled globally');
        }
        if (platform.pushNotificationsEnabled === false && dto.pushAnnouncementsEnabled === true) {
          throw new ForbiddenException('Cannot override platform notification policy: push notifications are disabled globally');
        }
      }
    }

    if (dto.name !== undefined) inst.name = dto.name.trim();
    if (dto.domain !== undefined) inst.domain = dto.domain.trim();
    if (dto.contactEmail !== undefined) {
      inst.contactEmail = dto.contactEmail.trim()
        ? validateAndNormalizeEmail(dto.contactEmail)
        : null;
    }

    const curr = inst.settings || {};
    inst.settings = {
      ...curr,
      ...(dto.academicYear !== undefined ? { academicYear: dto.academicYear.trim() } : {}),
      ...(dto.brandingPrimaryColor !== undefined ? { brandingPrimaryColor: dto.brandingPrimaryColor.trim() } : {}),
      ...(dto.brandingTagline !== undefined ? { brandingTagline: dto.brandingTagline.trim() } : {}),
      ...(dto.brandingLogoUrl !== undefined ? { brandingLogoUrl: dto.brandingLogoUrl.trim() } : {}),
      ...(dto.requireTeacherApproval !== undefined ? { requireTeacherApproval: dto.requireTeacherApproval } : {}),
      ...(dto.enforceMfaForStaff !== undefined ? { enforceMfaForStaff: dto.enforceMfaForStaff } : {}),
      ...(dto.allowSelfRegistration !== undefined ? { allowSelfRegistration: dto.allowSelfRegistration } : {}),
      ...(dto.emailDigestsEnabled !== undefined ? { emailDigestsEnabled: dto.emailDigestsEnabled } : {}),
      ...(dto.pushAnnouncementsEnabled !== undefined ? { pushAnnouncementsEnabled: dto.pushAnnouncementsEnabled } : {}),
      ...(dto.attendanceAlertsEnabled !== undefined ? { attendanceAlertsEnabled: dto.attendanceAlertsEnabled } : {}),
      ...(dto.allowMultipleGuardians !== undefined ? { allowMultipleGuardians: dto.allowMultipleGuardians } : {}),
      ...(dto.requireAdminGuardianApproval !== undefined ? { requireAdminGuardianApproval: dto.requireAdminGuardianApproval } : {}),
      ...(dto.communicationPolicies !== undefined
        ? {
            communicationPolicies: {
              ...(curr.communicationPolicies || {}),
              ...dto.communicationPolicies,
            },
          }
        : {}),
    };

    await this.instRepo.save(inst);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'INSTITUTION_SETTINGS_UPDATED',
      resourceType: 'institution',
      resourceId: institutionId,
      details: dto as Record<string, any>,
    });

    return this.getInstitutionSettings(institutionId);
  }

  // ========================================================================
  // Financial Records Management (Strictly School Admin Only)
  // ========================================================================

  private resolveFinancialPartyGroup(record: Partial<FinancialRecord>): FinancialPartyGroup {
    if (record.partyGroup && Object.values(FinancialPartyGroup).includes(record.partyGroup)) {
      return record.partyGroup;
    }
    if (record.recordType === FinancialRecordType.STAFF_PAYROLL) {
      return FinancialPartyGroup.TEACHER;
    }
    if (
      record.recordType === FinancialRecordType.EXPENSE ||
      record.recordType === FinancialRecordType.OTHER_INCOME
    ) {
      return FinancialPartyGroup.INSTITUTION_MANAGEMENT;
    }
    return FinancialPartyGroup.STUDENT;
  }

  private summarizeFinancialSlice(records: FinancialRecord[]) {
    const active = records.filter((r) => r.status !== FinancialStatus.CANCELLED);
    let totalCollected = 0;
    let totalPending = 0;
    let totalOverdue = 0;
    let totalExpenses = 0;
    let totalPayroll = 0;

    for (const r of active) {
      const amt = Number(r.amount || 0);
      const isIncome =
        r.recordType === FinancialRecordType.TUITION_FEE ||
        r.recordType === FinancialRecordType.OTHER_INCOME;

      if (isIncome) {
        if (r.status === FinancialStatus.PAID) totalCollected += amt;
        else if (r.status === FinancialStatus.OVERDUE) totalOverdue += amt;
        else totalPending += amt;
      } else if (r.recordType === FinancialRecordType.STAFF_PAYROLL) {
        if (r.status === FinancialStatus.PAID) totalPayroll += amt;
        else if (r.status === FinancialStatus.OVERDUE) totalOverdue += amt;
        else totalPending += amt;
      } else {
        if (r.status === FinancialStatus.PAID) totalExpenses += amt;
        else if (r.status === FinancialStatus.OVERDUE) totalOverdue += amt;
        else totalPending += amt;
      }
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;
    return {
      totalCollected: round2(totalCollected),
      totalPending: round2(totalPending),
      totalOverdue: round2(totalOverdue),
      totalPayroll: round2(totalPayroll),
      totalExpenses: round2(totalExpenses),
      netBalance: round2(totalCollected - totalPayroll - totalExpenses),
      recordsCount: active.length,
      currency: 'INR',
    };
  }

  async computeFinancialSummary(institutionId: string) {
    const records = this.financialRepo
      ? await this.financialRepo.find({ where: { institutionId } }).catch(() => [])
      : [];
    const overall = this.summarizeFinancialSlice(records);
    const byGroup: Record<FinancialPartyGroup, ReturnType<typeof this.summarizeFinancialSlice>> = {
      [FinancialPartyGroup.TEACHER]: this.summarizeFinancialSlice(
        records.filter((r) => this.resolveFinancialPartyGroup(r) === FinancialPartyGroup.TEACHER),
      ),
      [FinancialPartyGroup.STUDENT]: this.summarizeFinancialSlice(
        records.filter((r) => this.resolveFinancialPartyGroup(r) === FinancialPartyGroup.STUDENT),
      ),
      [FinancialPartyGroup.OFFICE_STAFF]: this.summarizeFinancialSlice(
        records.filter((r) => this.resolveFinancialPartyGroup(r) === FinancialPartyGroup.OFFICE_STAFF),
      ),
      [FinancialPartyGroup.INSTITUTION_MANAGEMENT]: this.summarizeFinancialSlice(
        records.filter(
          (r) => this.resolveFinancialPartyGroup(r) === FinancialPartyGroup.INSTITUTION_MANAGEMENT,
        ),
      ),
    };
    return { ...overall, byGroup };
  }

  async listFinancialRecords(
    institutionId: string,
    filters?: { recordType?: string; status?: string; partyGroup?: string },
  ) {
    const all = this.financialRepo
      ? await this.financialRepo.find({
          where: { institutionId },
          order: { createdAt: 'DESC' },
        })
      : [];
    const normalized = all.map((r) => ({
      ...r,
      partyGroup: this.resolveFinancialPartyGroup(r),
      currency: 'INR',
    }));
    const items = normalized.filter((r) => {
      if (filters?.partyGroup && filters.partyGroup !== 'ALL' && r.partyGroup !== filters.partyGroup) {
        return false;
      }
      if (filters?.recordType && filters.recordType !== 'ALL' && r.recordType !== filters.recordType) {
        return false;
      }
      if (filters?.status && filters.status !== 'ALL' && r.status !== filters.status) {
        return false;
      }
      return true;
    });
    const summary = await this.computeFinancialSummary(institutionId);
    return { summary, items };
  }

  async createFinancialRecord(
    institutionId: string,
    adminId: string,
    dto: CreateFinancialRecordDto,
  ) {
    if (!this.financialRepo) {
      throw new BadRequestException('Financial repository is unavailable');
    }
    const status = dto.status ?? FinancialStatus.PENDING;
    const partyGroup = this.resolveFinancialPartyGroup({
      partyGroup: dto.partyGroup,
      recordType: dto.recordType,
    });
    const record = this.financialRepo.create({
      institutionId,
      partyGroup,
      recordType: dto.recordType,
      title: dto.title.trim(),
      description: dto.description?.trim() ?? null,
      amount: Number(dto.amount),
      currency: (dto.currency || 'INR').toUpperCase().trim(),
      status,
      category: dto.category?.trim() ?? null,
      userId: dto.userId ?? null,
      userName: dto.userName?.trim() ?? null,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      paidAt: status === FinancialStatus.PAID ? new Date() : null,
      referenceNumber: dto.referenceNumber?.trim() ?? null,
      createdBy: adminId,
    });
    const saved = await this.financialRepo.save(record);

    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'FINANCIAL_RECORD_CREATED',
      resourceType: 'financial_record',
      resourceId: saved.id,
      details: {
        partyGroup: saved.partyGroup,
        recordType: saved.recordType,
        amount: saved.amount,
        status: saved.status,
      },
    });

    return saved;
  }

  async updateFinancialRecord(
    institutionId: string,
    adminId: string,
    id: string,
    dto: UpdateFinancialRecordDto,
  ) {
    if (!this.financialRepo) {
      throw new BadRequestException('Financial repository is unavailable');
    }
    const existing = await this.financialRepo.findOne({ where: { id, institutionId } });
    if (!existing) throw new NotFoundException('Financial record not found in institution');

    if (dto.partyGroup !== undefined) existing.partyGroup = dto.partyGroup;
    if (dto.title !== undefined) existing.title = dto.title.trim();
    if (dto.description !== undefined) existing.description = dto.description?.trim() ?? null;
    if (dto.amount !== undefined) existing.amount = Number(dto.amount);
    if (dto.category !== undefined) existing.category = dto.category?.trim() ?? null;
    if (dto.dueDate !== undefined) existing.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    if (dto.referenceNumber !== undefined) existing.referenceNumber = dto.referenceNumber?.trim() ?? null;
    if (dto.status !== undefined) {
      existing.status = dto.status;
      if (dto.status === FinancialStatus.PAID && !existing.paidAt) {
        existing.paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
      }
    }
    if (dto.paidAt !== undefined) {
      existing.paidAt = dto.paidAt ? new Date(dto.paidAt) : null;
    }

    const saved = await this.financialRepo.save(existing);
    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'FINANCIAL_RECORD_UPDATED',
      resourceType: 'financial_record',
      resourceId: saved.id,
      details: { status: saved.status, amount: saved.amount },
    });
    return saved;
  }

  async deleteFinancialRecord(institutionId: string, adminId: string, id: string) {
    if (!this.financialRepo) {
      throw new BadRequestException('Financial repository is unavailable');
    }
    const existing = await this.financialRepo.findOne({ where: { id, institutionId } });
    if (!existing) throw new NotFoundException('Financial record not found in institution');

    await this.financialRepo.remove(existing);
    await this.safeAuditLog({
      institutionId,
      actorId: adminId,
      eventType: 'FINANCIAL_RECORD_DELETED',
      resourceType: 'financial_record',
      resourceId: id,
    });
    return { deleted: true, id };
  }

  private async safeAuditLog(params: {
    institutionId: string;
    actorId?: string | null;
    actorEmail?: string | null;
    eventType: string;
    resourceType?: string | null;
    resourceId?: string | null;
    details?: Record<string, any> | null;
  }) {
    if (!this.auditService) return;
    await this.auditService.log(params).catch(() => undefined);
  }
}
