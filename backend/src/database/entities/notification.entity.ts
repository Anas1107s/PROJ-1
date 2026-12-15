import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index
} from 'typeorm';
import { User } from './user.entity';
import { Course } from './course.entity';

export enum NotificationCategory {
  NEW_ASSIGNMENT = 'NEW_ASSIGNMENT',
  UPCOMING_DEADLINE = 'UPCOMING_DEADLINE',
  MISSING_ASSIGNMENT = 'MISSING_ASSIGNMENT',
  NEW_ANNOUNCEMENT = 'NEW_ANNOUNCEMENT',
  NEW_COMMENT = 'NEW_COMMENT',
  GRADE_PUBLISHED = 'GRADE_PUBLISHED',
  ASSIGNMENT_RETURNED = 'ASSIGNMENT_RETURNED',
  CLASS_INVITATION = 'CLASS_INVITATION',
  EXAMINATION = 'EXAMINATION',
  ATTENDANCE_UPDATE = 'ATTENDANCE_UPDATE',
}

export enum NotificationPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
}

@Entity('notifications')
@Index(['userId', 'isRead', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  userId: string;

  @Column('uuid', { nullable: true })
  courseId: string | null;

  @Column({ type: 'enum', enum: NotificationCategory })
  category: NotificationCategory;

  @Column({ type: 'enum', enum: NotificationPriority, default: NotificationPriority.NORMAL })
  priority: NotificationPriority;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ length: 50, nullable: true })
  referenceType: string | null;

  @Column('uuid', { nullable: true })
  referenceId: string | null;

  @Column({ default: false })
  isRead: boolean;

  @Column({ default: false })
  digestSent: boolean;

  @Index({ unique: true })
  @Column({ length: 255, unique: true, nullable: true })
  idempotencyKey: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Course, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'courseId' })
  course: Course | null;
}
