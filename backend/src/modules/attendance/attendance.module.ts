import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttendanceSession } from '../../database/entities/attendance-session.entity';
import { AttendanceRecord } from '../../database/entities/attendance-record.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Institution } from '../../database/entities/institution.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AttendanceSession,
      AttendanceRecord,
      Course,
      Enrollment,
      Institution,
      GuardianRelationship,
    ]),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
