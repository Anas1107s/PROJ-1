import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileObject } from '../../database/entities/file-object.entity';
import { SubmissionAttachment } from '../../database/entities/submission-attachment.entity';
import { AssignmentAttachment } from '../../database/entities/assignment-attachment.entity';
import { AnnouncementAttachment } from '../../database/entities/announcement-attachment.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FileObject,
      SubmissionAttachment,
      AssignmentAttachment,
      AnnouncementAttachment,
      Enrollment,
    ]),
  ],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService],
})
export class FilesModule {}
