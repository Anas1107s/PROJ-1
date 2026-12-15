import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Submission } from '../../database/entities/submission.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { AttendanceRecord } from '../../database/entities/attendance-record.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { User } from '../../database/entities/user.entity';
import { Department } from '../../database/entities/department.entity';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { Comment } from '../../database/entities/comment.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { GuardianRelationship, GuardianStatus } from '../../database/entities/guardian-relationship.entity';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Submission,
      Assignment,
      AttendanceRecord,
      ExamAttempt,
      Course,
      Enrollment,
      User,
      Department,
      AuditEvent,
      Comment,
      GradeHistory,
      GuardianRelationship,
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
