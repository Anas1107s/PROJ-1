import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, ManyToOne, JoinColumn, Index
} from 'typeorm';
import { Institution } from './institution.entity';
import { Course } from './course.entity';
import { User } from './user.entity';

export enum TimetableStatus {
  SCHEDULED = 'SCHEDULED',
  CANCELLED = 'CANCELLED',
  RESCHEDULED = 'RESCHEDULED',
}

@Entity('timetable_slots')
export class TimetableSlot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Index()
  @Column('uuid', { nullable: true })
  teacherId: string | null;

  @Column({ type: 'int' })
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday

  @Column({ length: 5 })
  startTime: string; // HH:mm

  @Column({ length: 5 })
  endTime: string; // HH:mm

  @Column({ length: 120, nullable: true })
  room: string | null;

  @Column({ length: 200, nullable: true })
  subject: string | null;

  @Column({ type: 'enum', enum: TimetableStatus, default: TimetableStatus.SCHEDULED })
  status: TimetableStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Institution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'teacherId' })
  teacher: User | null;
}
