import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Unique, Index
} from 'typeorm';
import { User } from './user.entity';
import { Assignment } from './assignment.entity';

@Entity('classwork_bookmarks')
@Unique(['userId', 'assignmentId'])
export class ClassworkBookmark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  userId: string;

  @Column('uuid')
  assignmentId: string;

  @Column({ length: 100, nullable: true })
  folderName: string | null;

  @Column({ default: true })
  isFavourite: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Assignment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assignmentId' })
  assignment: Assignment;
}
