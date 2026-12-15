import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Unique
} from 'typeorm';
import { User } from './user.entity';
import { Course } from './course.entity';
import { NotificationCategory } from './notification.entity';

@Entity('notification_settings')
@Unique(['userId', 'courseId', 'category'])
export class NotificationSetting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @Column('uuid', { nullable: true })
  courseId: string | null;

  @Column({ type: 'enum', enum: NotificationCategory, nullable: true })
  category: NotificationCategory | null;

  @Column({ default: true })
  pushEnabled: boolean;

  @Column({ default: true })
  emailEnabled: boolean;

  @Column({ type: 'time', nullable: true })
  quietStart: string | null;

  @Column({ type: 'time', nullable: true })
  quietEnd: string | null;

  @Column({ default: false })
  dailyDigest: boolean;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Course, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course | null;
}
