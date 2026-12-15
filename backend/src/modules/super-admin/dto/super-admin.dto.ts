import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  SubscriptionPlan,
  SubscriptionStatus,
} from '../../../database/entities/institution.entity';
import { InstitutionRegistrationMode } from '../../../database/entities/platform-setting.entity';

export class CreatePlatformInstitutionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  slug: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  subscriptionPlan?: SubscriptionPlan;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100000)
  maxClassrooms?: number;

  @IsOptional()
  @IsEmail()
  initialAdminEmail?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  initialAdminPassword?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  initialAdminName?: string;
}

export class UpdatePlatformInstitutionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  subscriptionPlan?: SubscriptionPlan;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  subscriptionStatus?: SubscriptionStatus;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100000)
  maxClassrooms?: number;

  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;
}

export class InstitutionActionReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ProvisionInstitutionAdminDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName?: string;
}

export class CreateSuperAdminAccountDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName: string;
}

export class UpdatePlatformSettingsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  platformName?: string;

  @IsOptional()
  @IsEmail()
  supportEmail?: string;

  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  maintenanceMessage?: string | null;

  @IsOptional()
  @IsBoolean()
  allowUserSelfRegistration?: boolean;

  @IsOptional()
  @IsBoolean()
  requireEmailVerification?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  defaultUserRole?: string;

  @IsOptional()
  @IsBoolean()
  enforceMfaForAdmins?: boolean;

  @IsOptional()
  @IsInt()
  @Min(8)
  @Max(64)
  minPasswordLength?: number;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(43200)
  sessionTimeoutMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(50)
  maxLoginAttempts?: number;

  @IsOptional()
  @IsBoolean()
  emailNotificationsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pushNotificationsEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  globalAnnouncementBanner?: string | null;

  @IsOptional()
  @IsEnum(InstitutionRegistrationMode)
  institutionRegistrationMode?: InstitutionRegistrationMode;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  defaultTrialDays?: number;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  defaultSubscriptionPlan?: SubscriptionPlan;

  @IsOptional()
  @IsBoolean()
  paidSubscriptionsEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  billingCurrency?: string;
}
