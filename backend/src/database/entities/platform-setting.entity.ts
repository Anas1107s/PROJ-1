import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index,
} from 'typeorm';

export enum InstitutionRegistrationMode {
  OPEN = 'OPEN',
  APPROVAL_REQUIRED = 'APPROVAL_REQUIRED',
  INVITE_ONLY = 'INVITE_ONLY',
}

@Entity('platform_settings')
export class PlatformSetting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 64, unique: true, default: 'global' })
  key: string;

  @Column({ length: 160, default: 'SmartClass Global Platform' })
  platformName: string;

  @Column({ length: 255, default: 'support@smartclass.edu' })
  supportEmail: string;

  @Column({ default: false })
  maintenanceMode: boolean;

  @Column({ type: 'text', nullable: true })
  maintenanceMessage: string | null;

  // Registration settings
  @Column({ default: true })
  allowUserSelfRegistration: boolean;

  @Column({ default: true })
  requireEmailVerification: boolean;

  @Column({ length: 32, default: 'STUDENT' })
  defaultUserRole: string;

  // Security settings
  @Column({ default: false })
  enforceMfaForAdmins: boolean;

  @Column({ type: 'int', default: 10 })
  minPasswordLength: number;

  @Column({ type: 'int', default: 10080 })
  sessionTimeoutMinutes: number;

  @Column({ type: 'int', default: 10 })
  maxLoginAttempts: number;

  // Global notification settings
  @Column({ default: true })
  emailNotificationsEnabled: boolean;

  @Column({ default: true })
  pushNotificationsEnabled: boolean;

  @Column({ type: 'text', nullable: true })
  globalAnnouncementBanner: string | null;

  // Institution registration policy
  @Column({
    type: 'varchar',
    length: 32,
    default: InstitutionRegistrationMode.OPEN,
  })
  institutionRegistrationMode: InstitutionRegistrationMode;

  @Column({ type: 'int', default: 14 })
  defaultTrialDays: number;

  // Subscription management
  @Column({ length: 32, default: 'STANDARD' })
  defaultSubscriptionPlan: string;

  @Column({ default: false })
  paidSubscriptionsEnabled: boolean;

  @Column({ length: 12, default: 'USD' })
  billingCurrency: string;

  @Column({ type: 'jsonb', default: {} })
  extraConfig: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
