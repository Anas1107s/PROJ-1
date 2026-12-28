import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Institution } from './institution.entity';

export enum FinancialRecordType {
  TUITION_FEE = 'TUITION_FEE',
  STAFF_PAYROLL = 'STAFF_PAYROLL',
  EXPENSE = 'EXPENSE',
  SCHOLARSHIP = 'SCHOLARSHIP',
  OTHER_INCOME = 'OTHER_INCOME',
}

export enum FinancialPartyGroup {
  TEACHER = 'TEACHER',
  STUDENT = 'STUDENT',
  OFFICE_STAFF = 'OFFICE_STAFF',
  INSTITUTION_MANAGEMENT = 'INSTITUTION_MANAGEMENT',
}

export enum FinancialStatus {
  PAID = 'PAID',
  PENDING = 'PENDING',
  OVERDUE = 'OVERDUE',
  CANCELLED = 'CANCELLED',
}

@Entity('financial_records')
export class FinancialRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column('uuid')
  institutionId: string;

  @Index()
  @Column({ type: 'varchar', length: 32, default: FinancialPartyGroup.STUDENT })
  partyGroup: FinancialPartyGroup;

  @Column({ type: 'varchar', length: 32, default: FinancialRecordType.TUITION_FEE })
  recordType: FinancialRecordType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Column({ length: 12, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 24, default: FinancialStatus.PENDING })
  status: FinancialStatus;

  @Column({ type: 'varchar', length: 80, nullable: true })
  category: string | null;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userName: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  dueDate: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  referenceNumber: string | null;

  @Column('uuid')
  createdBy: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Institution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'institutionId' })
  institution: Institution;
}
