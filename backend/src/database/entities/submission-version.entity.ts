import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, Unique
} from 'typeorm';
import { Submission } from './submission.entity';

@Entity('submission_versions')
@Unique(['submissionId', 'versionNumber'])
export class SubmissionVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  submissionId: string;

  @Column()
  versionNumber: number;

  @Column({ type: 'text', nullable: true })
  textResponse: string;

  @Column({ type: 'jsonb', default: [] })
  attachmentSnapshot: Record<string, any>[];

  @CreateDateColumn({ type: 'timestamptz' })
  turnedInAt: Date;

  @ManyToOne(() => Submission, s => s.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submissionId' })
  submission: Submission;
}
