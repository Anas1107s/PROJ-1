import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Question } from '../../database/entities/question.entity';
import { QuestionOption } from '../../database/entities/question-option.entity';
import { Exam } from '../../database/entities/exam.entity';
import { ExamQuestion } from '../../database/entities/exam-question.entity';
import { ExamAttempt } from '../../database/entities/exam-attempt.entity';
import { ExamAnswer } from '../../database/entities/exam-answer.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Question,
      QuestionOption,
      Exam,
      ExamQuestion,
      ExamAttempt,
      ExamAnswer,
      Course,
      Enrollment,
      GuardianRelationship,
    ]),
  ],
  controllers: [ExamsController],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
