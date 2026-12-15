import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index
} from 'typeorm';
import { User } from './user.entity';
import { Announcement } from './announcement.entity';
import { Submission } from './submission.entity';
import { Assignment } from './assignment.entity';

@Entity('comments')
export class Comment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  authorId: string;

  @Column({ type: 'text' })
  content: string;

  @Index()
  @Column('uuid', { nullable: true })
  announcementId: string;

  @Index()
  @Column('uuid', { nullable: true })
  assignmentId: string;

  @Index()
  @Column('uuid', { nullable: true })
  submissionId: string;

  @Column({ default: false })
  isPrivate: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @ManyToOne(() => Announcement, a => a.comments, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'announcementId' })
  announcement: Announcement;

  @ManyToOne(() => Assignment, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Assignment;

  @ManyToOne(() => Submission, s => s.comments, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submissionId' })
  submission: Submission;
}
