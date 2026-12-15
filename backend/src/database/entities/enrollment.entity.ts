import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, Unique
} from 'typeorm';
import { Course } from './course.entity';
import { User } from './user.entity';

export enum EnrollmentRole {
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  CO_TEACHER = 'CO_TEACHER',
}

@Entity('enrollments')
@Unique(['courseId', 'userId'])
export class Enrollment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Index()
  @Column('uuid')
  userId: string;

  @Column({ type: 'enum', enum: EnrollmentRole, default: EnrollmentRole.STUDENT })
  role: EnrollmentRole;

  @Column({ default: false })
  isMuted: boolean;

  @CreateDateColumn()
  enrolledAt: Date;

  @ManyToOne(() => Course, c => c.enrollments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;
}
