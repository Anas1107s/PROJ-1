import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Submission } from './submission.entity';
import { FileObject } from './file-object.entity';
import { SubmissionVersion } from './submission-version.entity';

@Entity('submission_attachments')
export class SubmissionAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  submissionId: string;

  @Column('uuid')
  fileObjectId: string;

  @Column('uuid', { nullable: true })
  versionId: string;

  @CreateDateColumn({ type: 'timestamptz' })
  addedAt: Date;

  @ManyToOne(() => Submission, s => s.attachments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submissionId' })
  submission: Submission;

  @ManyToOne(() => FileObject, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'fileObjectId' })
  fileObject: FileObject;

  @ManyToOne(() => SubmissionVersion, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'versionId' })
  version: SubmissionVersion;
}
