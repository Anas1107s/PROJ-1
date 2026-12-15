import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Assignment } from '../../database/entities/assignment.entity';
import { AssignmentAttachment } from '../../database/entities/assignment-attachment.entity';
import { AssignmentStudent } from '../../database/entities/assignment-student.entity';
import { Topic } from '../../database/entities/topic.entity';
import { Course } from '../../database/entities/course.entity';
import { Institution } from '../../database/entities/institution.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Submission } from '../../database/entities/submission.entity';
import { ClassworkBookmark } from '../../database/entities/classwork-bookmark.entity';
import { Comment } from '../../database/entities/comment.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Assignment,
      AssignmentAttachment,
      AssignmentStudent,
      Topic,
      Course,
      Institution,
      Enrollment,
      Submission,
      ClassworkBookmark,
      Comment,
      GuardianRelationship,
    ]),
  ],
  controllers: [AssignmentsController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
