import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Department } from '../../database/entities/department.entity';
import { AcademicTerm } from '../../database/entities/academic-term.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Grade } from '../../database/entities/grade.entity';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord } from '../../database/entities/attendance-record.entity';
import { Exam } from '../../database/entities/exam.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { Comment } from '../../database/entities/comment.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { Session } from '../../database/entities/session.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { Notification } from '../../database/entities/notification.entity';
import { SchoolAnnouncement, Subject } from '../../database/entities/school-admin.entity';
import { FinancialRecord } from '../../database/entities/financial-record.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { SchoolAdminWorkspaceService } from './school-admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Institution,
      User,
      UserRole,
      Course,
      Enrollment,
      Department,
      AcademicTerm,
      Assignment,
      Submission,
      Grade,
      AttendanceSession,
      AttendanceRecord,
      Exam,
      ExamAttempt,
      Announcement,
      Comment,
      TimetableSlot,
      GuardianRelationship,
      Session,
      AuditEvent,
      PlatformSetting,
      Notification,
      Subject,
      SchoolAnnouncement,
      FinancialRecord,
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService, SchoolAdminWorkspaceService],
  exports: [AdminService, SchoolAdminWorkspaceService],
})
export class AdminModule {}
