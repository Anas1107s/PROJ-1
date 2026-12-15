import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Grade } from '../../database/entities/grade.entity';
import { GradeHistory } from '../../database/entities/grade-history.entity';
import { GradingCategory } from '../../database/entities/grading-category.entity';
import { RubricScore } from '../../database/entities/rubric-score.entity';
import { CommentBankEntry } from '../../database/entities/comment-bank-entry.entity';
import { Submission } from '../../database/entities/submission.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { GradingController } from './grading.controller';
import { GradingService } from './grading.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Grade,
      GradeHistory,
      GradingCategory,
      RubricScore,
      CommentBankEntry,
      Submission,
      Assignment,
      Course,
      Enrollment,
      GuardianRelationship,
    ]),
  ],
  controllers: [GradingController],
  providers: [GradingService],
  exports: [GradingService],
})
export class GradingModule {}
