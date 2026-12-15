import {
  IsArray, IsBoolean, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ClassStatus, GradingMode, MissingWorkPolicy, StreamPermission
} from '../../../database/entities/course.entity';

export class CreateClassDto {
  @IsString() @MinLength(2) @MaxLength(255) name: string;
  @IsOptional() @IsString() @MaxLength(100) section?: string;
  @IsOptional() @IsString() @MaxLength(100) subject?: string;
  @IsOptional() @IsString() @MaxLength(100) room?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsUUID() termId?: string;
  @IsOptional() @IsString() @MaxLength(500) meetingLink?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) prerequisiteCourseIds?: string[];
}

export class ClassroomPermissionsSettingsDto {
  @IsOptional() @IsBoolean() studentToStudentMessaging?: boolean;
  @IsOptional() @IsBoolean() studentToTeacherMessaging?: boolean;
  @IsOptional() @IsBoolean() groupMessaging?: boolean;
  @IsOptional() @IsBoolean() classroomDiscussions?: boolean;
  @IsOptional() @IsBoolean() studentComments?: boolean;
  @IsOptional() @IsBoolean() defaultAllowLateSubmissions?: boolean;
  @IsOptional() @IsBoolean() defaultAllowResubmissions?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(50) defaultMaxAttempts?: number | null;
  @IsOptional() @IsBoolean() studentEditing?: boolean;
  @IsOptional() @IsBoolean() immediateMarksVisibility?: boolean;
  @IsOptional() @IsBoolean() liveClassParticipation?: boolean;
  @IsOptional() @IsBoolean() fileSharing?: boolean;
  @IsOptional() @IsBoolean() discussionParticipation?: boolean;
  @IsOptional() @IsBoolean() recordedLectureAccess?: boolean;
}

export class UpdateClassDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(255) name?: string;
  @IsOptional() @IsString() @MaxLength(100) section?: string;
  @IsOptional() @IsString() @MaxLength(100) subject?: string;
  @IsOptional() @IsString() @MaxLength(100) room?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(ClassStatus) status?: ClassStatus;
  @IsOptional() @IsString() @MaxLength(500) meetingLink?: string;
  @IsOptional() @IsEnum(StreamPermission) streamPermission?: StreamPermission;
  @IsOptional() @IsBoolean() showClassworkOnStream?: boolean;
  @IsOptional() @IsBoolean() guardianSummariesEnabled?: boolean;
  @IsOptional() @IsBoolean() showDeletedItemsToTeachers?: boolean;
  @IsOptional() @IsBoolean() codeEnabled?: boolean;
  @IsOptional() @IsEnum(GradingMode) gradingMode?: GradingMode;
  @IsOptional() @IsEnum(MissingWorkPolicy) missingWorkPolicy?: MissingWorkPolicy;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) prerequisiteCourseIds?: string[];
  @IsOptional() @ValidateNested() @Type(() => ClassroomPermissionsSettingsDto)
  classroomPermissions?: ClassroomPermissionsSettingsDto;
  @IsOptional() @IsObject() settings?: Record<string, any>;
}

export class TeacherDirectMessageDto {
  @IsUUID() recipientId: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsString() @MinLength(2) @MaxLength(160) subject: string;
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

export class StudentDirectMessageDto {
  @IsUUID() recipientId: string;
  @IsUUID() courseId: string;
  @IsString() @MinLength(2) @MaxLength(160) subject: string;
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

export class JoinClassByCodeDto {
  @IsString() @MinLength(5) @MaxLength(20) classCode: string;
}
