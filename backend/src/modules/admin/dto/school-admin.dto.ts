import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ClassStatus, StreamPermission } from '../../../database/entities/course.entity';
import { EnrollmentRole } from '../../../database/entities/enrollment.entity';
import { ExamStatus } from '../../../database/entities/exam.entity';
import { RoleName } from '../../../database/entities/user-role.entity';
import { FinancialPartyGroup, FinancialRecordType, FinancialStatus } from '../../../database/entities/financial-record.entity';
import { IsNumber } from 'class-validator';

export class AdminUpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isMessagingRestricted?: boolean;
}

export class AdminParentStudentLinkDto {
  @IsEmail()
  guardianEmail: string;

  @IsEmail()
  studentEmail: string;

  @IsOptional()
  @IsString()
  summaryFrequency?: string;
}

export class AdminCreateClassroomDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  section?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  room?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  termId?: string;
}

export class AdminUpdateClassroomDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  section?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  room?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @IsOptional()
  @IsUUID()
  termId?: string | null;

  @IsOptional()
  @IsEnum(ClassStatus)
  status?: ClassStatus;

  @IsOptional()
  @IsEnum(StreamPermission)
  streamPermission?: StreamPermission;
}

export class AdminAssignClassroomMemberDto {
  @IsUUID()
  userId: string;

  @IsEnum(EnrollmentRole)
  role: EnrollmentRole;
}

export class AdminTransferStudentDto {
  @IsUUID()
  studentId: string;

  @IsUUID()
  fromCourseId: string;

  @IsUUID()
  toCourseId: string;
}

export class AdminCreateSubjectDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class AdminUpdateExamScheduleDto {
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;
}

export class AdminCommunicationPolicyDto {
  @IsOptional()
  @IsBoolean()
  studentMessagingEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  privateMessagingEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  groupDiscussionsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  parentTeacherMessagingEnabled?: boolean;
}

export class AdminUserMessagingRestrictionDto {
  @IsBoolean()
  restricted: boolean;
}

export class AdminPublishSchoolAnnouncementDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  title: string;

  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  content: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  audience?: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;
}

export class AdminInstitutionSettingsDto {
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
  @IsString()
  @MaxLength(255)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  academicYear?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  brandingPrimaryColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  brandingTagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  brandingLogoUrl?: string;

  @IsOptional()
  @IsBoolean()
  requireTeacherApproval?: boolean;

  @IsOptional()
  @IsBoolean()
  enforceMfaForStaff?: boolean;

  @IsOptional()
  @IsBoolean()
  allowSelfRegistration?: boolean;

  @IsOptional()
  @IsBoolean()
  emailDigestsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pushAnnouncementsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  attendanceAlertsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMultipleGuardians?: boolean;

  @IsOptional()
  @IsBoolean()
  requireAdminGuardianApproval?: boolean;

  @IsOptional()
  @IsObject()
  communicationPolicies?: {
    studentMessagingEnabled?: boolean;
    privateMessagingEnabled?: boolean;
    groupDiscussionsEnabled?: boolean;
    parentTeacherMessagingEnabled?: boolean;
  };
}

export class AdminBulkAssignRoleDto {
  @IsEnum(RoleName)
  role: RoleName;
}

export class CreateFinancialRecordDto {
  @IsOptional()
  @IsEnum(FinancialPartyGroup)
  partyGroup?: FinancialPartyGroup;

  @IsEnum(FinancialRecordType)
  recordType: FinancialRecordType;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  currency?: string;

  @IsOptional()
  @IsEnum(FinancialStatus)
  status?: FinancialStatus;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  userName?: string | null;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string | null;
}

export class UpdateFinancialRecordDto {
  @IsOptional()
  @IsEnum(FinancialPartyGroup)
  partyGroup?: FinancialPartyGroup;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsEnum(FinancialStatus)
  status?: FinancialStatus;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsDateString()
  paidAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string | null;
}
