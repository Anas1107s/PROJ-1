import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Institution } from '../../database/entities/institution.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { Exam } from '../../database/entities/exam.entity';
import { Notification } from '../../database/entities/notification.entity';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord } from '../../database/entities/attendance-record.entity';
import { TimetableSlot } from '../../database/entities/timetable-slot.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { ClassesController } from './classes.controller';
import { DashboardController } from './dashboard.controller';
import { ClassesService } from './classes.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Institution,
      User,
      UserRole,
      Course,
      Enrollment,
      Assignment,
      Submission,
      Announcement,
      Exam,
      Notification,
      AttendanceSession,
      AttendanceRecord,
      TimetableSlot,
      GuardianRelationship,
    ]),
  ],
  controllers: [ClassesController, DashboardController],
  providers: [ClassesService],
  exports: [ClassesService, TypeOrmModule],
})
export class ClassesModule {}
