import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Course } from '../../database/entities/course.entity';
import { Announcement } from '../../database/entities/announcement.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Topic } from '../../database/entities/topic.entity';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Grade } from '../../database/entities/grade.entity';
import { FinancialRecord } from '../../database/entities/financial-record.entity';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Enrollment,
      Course,
      Announcement,
      Assignment,
      Topic,
      User,
      UserRole,
      Submission,
      Grade,
      FinancialRecord,
    ]),
  ],
  controllers: [SearchController],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
