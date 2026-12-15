import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany
} from 'typeorm';
import { Course } from './course.entity';
import { User } from './user.entity';
import { AnnouncementAttachment } from './announcement-attachment.entity';
import { Comment } from './comment.entity';

export enum PostStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  PUBLISHED = 'PUBLISHED',
  DELETED = 'DELETED',
}

@Entity('announcements')
export class Announcement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Column('uuid')
  authorId: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'enum', enum: PostStatus, default: PostStatus.DRAFT })
  status: PostStatus;

  @Column({ default: false })
  isPinned: boolean;

  @Column({ default: false })
  isImportant: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledAt: Date;

  @Index()
  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Course, c => c.announcements, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'authorId' })
  author: User;

  @OneToMany(() => AnnouncementAttachment, aa => aa.announcement)
  attachments: AnnouncementAttachment[];

  @OneToMany(() => Comment, c => c.announcement)
  comments: Comment[];
}
