import {
  Injectable, NotFoundException, ForbiddenException, Optional
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { IsArray, IsDateString, IsEnum, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord, AttendanceStatus } from '../../database/entities/attendance-record.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment, EnrollmentRole } from '../../database/entities/enrollment.entity';
import { Institution } from '../../database/entities/institution.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { NotificationCategory } from '../../database/entities/notification.entity';
import { RoleName } from '../../database/entities/user-role.entity';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirestoreDatasetService } from '../../common/firebase/firestore-dataset.service';

export class CreateAttendanceSessionDto {
  @IsOptional() @IsString() title?: string;
  @IsDateString() sessionDate: string;
}

export class AttendanceRecordInputDto {
  @IsUUID() studentId: string;
  @IsEnum(AttendanceStatus) status: AttendanceStatus;
  @IsOptional() @IsString() note?: string;
}

export class RecordAttendanceDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => AttendanceRecordInputDto)
  records: AttendanceRecordInputDto[];
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(AttendanceSession) private readonly sessionRepo: Repository<AttendanceSession>,
    @InjectRepository(AttendanceRecord) private readonly recordRepo: Repository<AttendanceRecord>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @Optional() private readonly firestoreDataset?: FirestoreDatasetService,
    @Optional() @InjectRepository(Institution) private readonly instRepo?: Repository<Institution>,
    @Optional() @InjectRepository(GuardianRelationship) private readonly guardianRepo?: Repository<GuardianRelationship>,
  ) {}

  private async assertTeacher(courseId: string, user: AuthUser) {
    const course = await this.courseRepo.findOne({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Class not found');
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      course.ownerId === user.id ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;
    if (!isTeacher) throw new ForbiddenException('Only teachers can manage attendance');
    return course;
  }

  async createSession(courseId: string, user: AuthUser, dto: CreateAttendanceSessionDto) {
    await this.assertTeacher(courseId, user);
    const session = this.sessionRepo.create({
      courseId,
      createdBy: user.id,
      title: dto.title ?? `Session ${dto.sessionDate}`,
      sessionDate: dto.sessionDate,
    });
    const saved = await this.sessionRepo.save(session);
    await this.firestoreDataset?.upsertAttendanceSession(user.institutionId, saved);
    return saved;
  }

  async listSessions(courseId: string, user: AuthUser) {
    const enrollment = await this.enrollmentRepo.findOne({ where: { courseId, userId: user.id } });
    const isTeacher =
      user.roles.includes(RoleName.ADMIN) ||
      enrollment?.role === EnrollmentRole.TEACHER ||
      enrollment?.role === EnrollmentRole.CO_TEACHER;

    const sessions = await this.sessionRepo.find({
      where: { courseId },
      relations: { records: { student: true } },
      order: { sessionDate: 'DESC', createdAt: 'DESC' },
    });

    if (isTeacher) return sessions;
    // Students only see their own attendance record inside each session
    return sessions.map((s) => ({
      ...s,
      records: s.records?.filter((r) => r.studentId === user.id) ?? [],
    }));
  }

  async recordAttendance(sessionId: string, user: AuthUser, dto: RecordAttendanceDto) {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId },
      relations: { course: true },
    });
    if (!session) throw new NotFoundException('Attendance session not found');
    await this.assertTeacher(session.courseId, user);

    await this.dataSource.transaction(async (manager) => {
      for (const item of dto.records) {
        let rec = await manager.findOne(AttendanceRecord, {
          where: { sessionId, studentId: item.studentId },
        });
        if (!rec) {
          rec = manager.create(AttendanceRecord, {
            sessionId,
            studentId: item.studentId,
            status: item.status,
            note: item.note ?? null,
            recordedBy: user.id,
          });
        } else {
          rec.status = item.status;
          rec.note = item.note ?? null;
          rec.recordedBy = user.id;
        }
        await manager.save(rec);
      }
    });

    for (const item of dto.records) {
      await this.notificationsService.dispatch({
        userId: item.studentId,
        courseId: session.courseId,
        category: NotificationCategory.ATTENDANCE_UPDATE,
        title: `${session.course?.name || 'Class'}: Attendance Updated`,
        body: `${session.sessionDate}: Marked ${item.status}`,
        referenceType: 'attendance',
        referenceId: sessionId,
        idempotencyKey: `att:${sessionId}:${item.studentId}:${item.status}`,
      });

      // Notify APPROVED linked parents on absence if institution & course policies permit
      if (
        item.status === AttendanceStatus.ABSENT &&
        typeof this.guardianRepo?.find === 'function'
      ) {
        const inst = typeof this.instRepo?.findOne === 'function'
          ? await this.instRepo.findOne({ where: { id: user.institutionId } })
          : null;
        const alertsEnabled = inst?.settings?.attendanceAlertsEnabled !== false;
        if (alertsEnabled) {
          const parentLinks = await this.guardianRepo.find({
            where: {
              studentId: item.studentId,
              institutionId: user.institutionId,
              status: GuardianStatus.APPROVED,
            },
          });
          for (const link of parentLinks) {
            await this.notificationsService.dispatch({
              userId: link.guardianId,
              courseId: session.courseId,
              category: NotificationCategory.ATTENDANCE_UPDATE,
              title: `${session.course?.name || 'Class'}: Student Absence Notice`,
              body: `Your student was marked ABSENT on ${session.sessionDate}.`,
              referenceType: 'attendance',
              referenceId: sessionId,
              idempotencyKey: `att-parent:${sessionId}:${link.guardianId}:${item.studentId}`,
            });
          }
        }
      }
    }

    await this.auditService.log({
      institutionId: user.institutionId,
      actorId: user.id,
      eventType: 'ATTENDANCE_RECORDED',
      resourceType: 'attendance_session',
      resourceId: sessionId,
      details: { count: dto.records.length },
    });

    return this.sessionRepo.findOne({ where: { id: sessionId }, relations: { records: true } });
  }

  async getStudentSummary(studentId: string, user: AuthUser, courseId?: string) {
    let taughtCourseIds: string[] | null = null;
    if (studentId !== user.id && !user.roles.includes(RoleName.ADMIN)) {
      let authorizedAsGuardian = false;
      if (user.roles.includes(RoleName.GUARDIAN) && typeof this.guardianRepo?.findOne === 'function') {
        const link = await this.guardianRepo.findOne({
          where: {
            guardianId: user.id,
            studentId,
            institutionId: user.institutionId,
            status: GuardianStatus.APPROVED,
          },
        });
        if (link) {
          authorizedAsGuardian = true;
        }
      }

      if (!authorizedAsGuardian) {
        const studentEnrollments = await this.enrollmentRepo.find({
          where: courseId ? { userId: studentId, courseId } : { userId: studentId },
          relations: { course: true },
        });
        const candidateCourseIds = studentEnrollments
          .filter((e) => e.course?.institutionId === user.institutionId)
          .map((e) => e.courseId);

        if (candidateCourseIds.length === 0) {
          throw new ForbiddenException('Access denied: no shared class enrollment with this student');
        }

        const teacherEnrollments = await this.enrollmentRepo.find({
          where: {
            userId: user.id,
            courseId: In(candidateCourseIds),
            role: In([EnrollmentRole.TEACHER, EnrollmentRole.CO_TEACHER]),
          },
        });
        const ownedCourses = await this.courseRepo.find({
          where: {
            id: In(candidateCourseIds),
            ownerId: user.id,
            institutionId: user.institutionId,
          },
        });
        taughtCourseIds = Array.from(
          new Set([
            ...teacherEnrollments.map((e) => e.courseId),
            ...ownedCourses.map((c) => c.id),
          ]),
        );
        if (taughtCourseIds.length === 0) {
          throw new ForbiddenException('Access denied: you do not teach this student in the requested class');
        }
      }
    }

    const qb = this.recordRepo
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.session', 's')
      .innerJoin('s.course', 'c')
      .where('r.studentId = :studentId', { studentId })
      .andWhere('c.institutionId = :instId', { instId: user.institutionId });

    if (courseId) qb.andWhere('s.courseId = :courseId', { courseId });
    if (taughtCourseIds) qb.andWhere('s.courseId IN (:...taughtCourseIds)', { taughtCourseIds });

    const records = await qb.orderBy('s.sessionDate', 'DESC').getMany();
    const present = records.filter((r) => r.status === AttendanceStatus.PRESENT).length;
    const late = records.filter((r) => r.status === AttendanceStatus.LATE).length;
    const absent = records.filter((r) => r.status === AttendanceStatus.ABSENT).length;
    const excused = records.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
    const total = records.length;
    const attendanceRatePercent = total > 0 ? Math.round(((present + late) / total) * 10000) / 100 : 100;

    return { total, present, late, absent, excused, attendanceRatePercent, records };
  }

  /**
   * Section 5: Generates classroom-wide attendance report for assigned classroom teachers/admins.
   */
  async getCourseAttendanceReport(courseId: string, user: AuthUser) {
    const course = await this.assertTeacher(courseId, user);
    const sessions = await this.sessionRepo.find({
      where: { courseId },
      relations: { records: { student: true } },
      order: { sessionDate: 'DESC' },
    });
    const enrollments = await this.enrollmentRepo.find({
      where: { courseId, role: EnrollmentRole.STUDENT },
      relations: { user: true },
    });

    const allRecs = sessions.flatMap((s) => s.records || []);
    const byStudent = enrollments.map((e) => {
      const recs = allRecs.filter((r) => r.studentId === e.userId);
      const present = recs.filter((r) => r.status === AttendanceStatus.PRESENT).length;
      const late = recs.filter((r) => r.status === AttendanceStatus.LATE).length;
      const absent = recs.filter((r) => r.status === AttendanceStatus.ABSENT).length;
      const excused = recs.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
      const total = recs.length;
      return {
        studentId: e.userId,
        displayName: e.user?.displayName || 'Student',
        email: e.user?.email || '',
        totalSessions: total,
        present,
        late,
        absent,
        excused,
        attendanceRatePercent: total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 100,
      };
    });

    const overallPresentOrLate = allRecs.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;

    return {
      courseId,
      courseName: course.name,
      sessionsCount: sessions.length,
      totalRecords: allRecs.length,
      overallAttendanceRatePercent: allRecs.length
        ? Math.round((overallPresentOrLate / allRecs.length) * 1000) / 10
        : 100,
      students: byStudent,
    };
  }
}
