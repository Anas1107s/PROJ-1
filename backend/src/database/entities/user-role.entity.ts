import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  ManyToOne, JoinColumn, Index, Unique
} from 'typeorm';
import { User } from './user.entity';
import { Institution } from './institution.entity';

export enum RoleName {
  PLATFORM_SUPER_ADMIN = 'PLATFORM_SUPER_ADMIN',
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  CO_TEACHER = 'CO_TEACHER',
  ADMIN = 'ADMIN',
  GUARDIAN = 'GUARDIAN',
  INTEGRATION = 'INTEGRATION',
}

@Entity('user_roles')
@Unique(['userId', 'institutionId', 'roleName'])
export class UserRole {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  userId: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Column({ type: 'enum', enum: RoleName })
  roleName: RoleName;

  @Column('uuid', { nullable: true })
  grantedBy: string;

  @CreateDateColumn()
  grantedAt: Date;

  @ManyToOne(() => User, u => u.userRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Institution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;
}
