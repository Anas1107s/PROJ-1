import { IsEmail, IsString, MinLength, MaxLength, IsOptional, IsEnum, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum SelfRegisterRole {
  STUDENT = 'STUDENT',
  GUARDIAN = 'GUARDIAN',
  TEACHER = 'TEACHER',
}

export enum LoginRoleFilter {
  STUDENT = 'STUDENT',
  GUARDIAN = 'GUARDIAN',
  TEACHER = 'TEACHER',
  CO_TEACHER = 'CO_TEACHER',
  ADMIN = 'ADMIN',
}

export enum EmailOtpPurpose {
  REGISTER = 'REGISTER',
  LOGIN = 'LOGIN',
}

export class SendEmailOtpDto {
  @ApiProperty({ example: 'student@gmail.com' })
  @IsEmail({}, { message: 'Enter a valid email address with @ and domain' })
  email: string;

  @ApiPropertyOptional({ enum: EmailOtpPurpose, default: EmailOtpPurpose.REGISTER })
  @IsOptional()
  @IsEnum(EmailOtpPurpose)
  purpose?: EmailOtpPurpose;
}

export class VerifyEmailOtpDto {
  @ApiProperty({ example: 'student@gmail.com' })
  @IsEmail({}, { message: 'Enter a valid email address with @ and domain' })
  email: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
  otp: string;

  @ApiPropertyOptional({ enum: EmailOtpPurpose, default: EmailOtpPurpose.REGISTER })
  @IsOptional()
  @IsEnum(EmailOtpPurpose)
  purpose?: EmailOtpPurpose;
}

export class EmailOtpLoginDto {
  @ApiProperty({ example: 'student@gmail.com' })
  @IsEmail({}, { message: 'Enter a valid email address with @ and domain' })
  email: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
  otp: string;

  @ApiPropertyOptional({ description: '6-digit TOTP code if MFA is enabled' })
  @IsOptional()
  @IsString()
  mfaCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceName?: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'student@school.edu' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10, { message: 'Password must be at least 10 characters' })
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Aarav Sharma' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName: string;

  @ApiPropertyOptional({ example: 'smartclass-workspace' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  institutionSlug?: string;

  @ApiPropertyOptional({ enum: SelfRegisterRole, default: SelfRegisterRole.STUDENT })
  @IsOptional()
  @IsEnum(SelfRegisterRole)
  role?: SelfRegisterRole;

  @ApiPropertyOptional({ description: 'Verified one-time email verification token from /auth/email-otp/verify' })
  @IsOptional()
  @IsString()
  emailVerificationToken?: string;

  @ApiPropertyOptional({ description: 'Direct 6-digit email OTP from Nodemailer' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Email OTP must be 6 digits' })
  emailOtp?: string;
}

export class BootstrapInstitutionDto {
  @ApiProperty({ example: 'Springfield High School' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  institutionName: string;

  @ApiPropertyOptional({ example: 'smartclass-workspace' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  institutionSlug?: string;

  @ApiProperty({ example: 'admin@springfield.edu' })
  @IsEmail()
  adminEmail: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10, { message: 'Password must be at least 10 characters' })
  @MaxLength(128)
  adminPassword: string;

  @ApiProperty({ example: 'Principal Admin' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  adminDisplayName: string;

  @ApiPropertyOptional({ description: 'Verified one-time email verification token from /auth/email-otp/verify' })
  @IsOptional()
  @IsString()
  emailVerificationToken?: string;

  @ApiPropertyOptional({ description: 'Direct 6-digit email OTP from Nodemailer' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Email OTP must be 6 digits' })
  emailOtp?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'student@school.edu' })
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  password: string;

  @ApiPropertyOptional({ enum: LoginRoleFilter, description: 'Optional expected RBAC role (up to School Admin) to verify during sign-in' })
  @IsOptional()
  @IsEnum(LoginRoleFilter)
  expectedRole?: LoginRoleFilter;

  @ApiPropertyOptional({ description: '6-digit TOTP code if MFA is enabled' })
  @IsOptional()
  @IsString()
  mfaCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceName?: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  token: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword: string;
}

export class VerifyMfaDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(8)
  code: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  currentPassword: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword: string;
}

export class FirebaseAuthDto {
  @ApiProperty({ description: 'Firebase ID token obtained from Firebase Auth on client' })
  @IsString()
  @MinLength(10)
  idToken: string;

  @ApiPropertyOptional({ example: 'smartclass-workspace', description: 'Optional workspace or institution code' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  institutionSlug?: string;

  @ApiPropertyOptional({ example: 'Aarav Sharma' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  displayName?: string;

  @ApiPropertyOptional({ enum: SelfRegisterRole, default: SelfRegisterRole.STUDENT })
  @IsOptional()
  @IsEnum(SelfRegisterRole)
  role?: SelfRegisterRole;

  @ApiPropertyOptional({ enum: LoginRoleFilter, description: 'Optional expected RBAC role (up to School Admin) to verify during sign-in' })
  @IsOptional()
  @IsEnum(LoginRoleFilter)
  expectedRole?: LoginRoleFilter;

  @ApiPropertyOptional({ description: '6-digit TOTP code if SmartClass MFA is enabled' })
  @IsOptional()
  @IsString()
  mfaCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deviceName?: string;
}
