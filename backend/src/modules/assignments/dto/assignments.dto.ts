import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber,
  IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';
import { AssignmentStatus, AssignmentType } from '../../../database/entities/assignment.entity';
import { AttachmentInputDto } from '../../stream/stream.service';

export class CreateAssignmentDto {
  @IsEnum(AssignmentType) type: AssignmentType;
  @IsString() @MaxLength(500) title: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsNumber() @Min(0) points?: number | null;
  @IsOptional() @IsDateString() dueAt?: string | null;
  @IsOptional() @IsDateString() scheduledAt?: string | null;
  @IsOptional() @IsEnum(AssignmentStatus) status?: AssignmentStatus;
  @IsOptional() @IsUUID() topicId?: string | null;
  @IsOptional() @IsUUID() gradingCategoryId?: string | null;
  @IsOptional() @IsUUID() rubricId?: string | null;
  @IsOptional() @IsUUID() linkedExamId?: string | null;
  @IsOptional() @IsBoolean() assignToAll?: boolean;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) targetStudentIds?: string[];
  @IsOptional() @IsBoolean() individualCopies?: boolean;
  @IsOptional() @IsBoolean() allowUnsubmit?: boolean;
  @IsOptional() @IsBoolean() allowResubmission?: boolean;
  @IsOptional() @IsBoolean() allowLateSubmission?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(50) maxAttempts?: number | null;
  @IsOptional() @IsArray() @IsString({ each: true }) questionOptions?: string[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AttachmentInputDto)
  attachments?: AttachmentInputDto[];
}

export class UpdateAssignmentDto {
  @IsOptional() @IsString() @MaxLength(500) title?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsNumber() @Min(0) points?: number | null;
  @IsOptional() @IsDateString() dueAt?: string | null;
  @IsOptional() @IsDateString() scheduledAt?: string | null;
  @IsOptional() @IsEnum(AssignmentStatus) status?: AssignmentStatus;
  @IsOptional() @IsUUID() topicId?: string | null;
  @IsOptional() @IsUUID() gradingCategoryId?: string | null;
  @IsOptional() @IsUUID() rubricId?: string | null;
  @IsOptional() @IsUUID() linkedExamId?: string | null;
  @IsOptional() @IsBoolean() allowUnsubmit?: boolean;
  @IsOptional() @IsBoolean() allowResubmission?: boolean;
  @IsOptional() @IsBoolean() allowLateSubmission?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(50) maxAttempts?: number | null;
}

export class CreateTopicDto {
  @IsString() @MaxLength(255) name: string;
  @IsOptional() @IsNumber() position?: number;
}

export class BookmarkDto {
  @IsOptional() @IsString() @MaxLength(100) folderName?: string | null;
  @IsOptional() @IsBoolean() isFavourite?: boolean;
}

export class GrantExtensionDto {
  @IsUUID() studentId: string;
  @IsDateString() extendedDueAt: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
