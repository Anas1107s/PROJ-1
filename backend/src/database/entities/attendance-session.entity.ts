import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, OneToMany
} from 'typeorm';
import { Course } from './course.entity';
import { User } from './user.entity';
import { AttendanceRecord } from './attendance-record.entity';

@Entity('attendance_sessions')
export class AttendanceSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  courseId: string;

  @Column('uuid')
  createdBy: string;

  @Column({ length: 255, nullable: true })
  title: string;

  @Column({ type: 'date' })
  sessionDate: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdBy' })
  creator: User;

  @OneToMany(() => AttendanceRecord, ar => ar.session)
  records: AttendanceRecord[];
}
