import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { AttendanceRecord } from '../../database/entities/attendance-record.entity';
import { Exam } from '../../database/entities/exam.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import { SchoolAnnouncement } from '../../database/entities/school-admin.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { Comment } from '../../database/entities/comment.entity';
import { Notification } from '../../database/entities/notification.entity';
import { GuardianController } from './guardian.controller';
import { GuardianService } from './guardian.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GuardianRelationship,
      Institution,
      User,
      UserRole,
      Course,
      Enrollment,
      Assignment,
      Submission,
      Announcement,
      AttendanceRecord,
      Exam,
      ExamAttempt,
      TimetableSlot,
      SchoolAnnouncement,
      GradeHistory,
      Comment,
      Notification,
    ]),
  ],
  controllers: [GuardianController],
  providers: [GuardianService],
})
export class GuardianModule {}
