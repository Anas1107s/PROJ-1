import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Unique, Check
} from 'typeorm';
import { Course } from './course.entity';

@Entity('grading_categories')
@Unique(['courseId', 'name'])
@Check('"weight" >= 0 AND "weight" <= 100')
export class GradingCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  courseId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  weight: number;

  @ManyToOne(() => Course, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'courseId' })
  course: Course;
}
