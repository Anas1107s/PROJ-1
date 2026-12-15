import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Submission } from '../../database/entities/submission.entity';
import { SubmissionVersion } from '../../database/entities/submission-version.entity';
import { SubmissionAttachment } from '../../database/entities/submission-attachment.entity';
import { Assignment } from '../../database/entities/assignment.entity';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Comment } from '../../database/entities/comment.entity';
import { FileObject } from '../../database/entities/file-object.entity';
import { GuardianRelationship } from '../../database/entities/guardian-relationship.entity';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Submission,
      SubmissionVersion,
      SubmissionAttachment,
      Assignment,
      Course,
      Enrollment,
      Comment,
      FileObject,
      GuardianRelationship,
    ]),
  ],
  controllers: [SubmissionsController],
  providers: [SubmissionsService],
  exports: [SubmissionsService],
})
export class SubmissionsModule {}
