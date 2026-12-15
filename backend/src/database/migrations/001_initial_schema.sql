-- SmartClass LMS PostgreSQL Schema (Phase 10 Database Design)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE role_name AS ENUM ('STUDENT', 'TEACHER', 'CO_TEACHER', 'ADMIN', 'GUARDIAN', 'INTEGRATION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE class_status AS ENUM ('ACTIVE', 'ARCHIVED', 'DELETED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE stream_permission AS ENUM ('STUDENTS_CAN_POST', 'STUDENTS_CAN_COMMENT', 'ONLY_TEACHERS');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE grading_mode AS ENUM ('TOTAL_POINTS', 'WEIGHTED_CATEGORIES', 'NO_OVERALL_GRADE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE missing_work_policy AS ENUM ('EXCLUDE_UNTIL_GRADED', 'EXPLICIT_ZERO_BY_TEACHER', 'MARK_MISSING_NO_AUTO_ZERO');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE enrollment_role AS ENUM ('STUDENT', 'TEACHER', 'CO_TEACHER');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE invitation_status AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE file_status AS ENUM ('PENDING_SCAN', 'AVAILABLE', 'QUARANTINED', 'DELETED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE post_status AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'DELETED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE attachment_type AS ENUM ('FILE', 'LINK', 'YOUTUBE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE assignment_type AS ENUM ('ASSIGNMENT', 'QUIZ_ASSIGNMENT', 'QUESTION', 'MATERIAL', 'EXAM');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE assignment_status AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE submission_status AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'TO_REVIEW', 'GRADED', 'RETURNED', 'RECLAIMED', 'MISSING', 'RESUBMITTED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE question_type AS ENUM ('MCQ', 'MULTI_SELECT', 'SHORT_ANSWER', 'LONG_ANSWER', 'TRUE_FALSE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE exam_status AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDED', 'RESULTS_RELEASED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE attempt_status AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT', 'GRADED', 'RETURNED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE notification_category AS ENUM ('NEW_ASSIGNMENT', 'UPCOMING_DEADLINE', 'MISSING_ASSIGNMENT', 'NEW_ANNOUNCEMENT', 'NEW_COMMENT', 'GRADE_PUBLISHED', 'ASSIGNMENT_RETURNED', 'CLASS_INVITATION', 'EXAMINATION', 'ATTENDANCE_UPDATE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE notification_priority AS ENUM ('LOW', 'NORMAL', 'HIGH');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE guardian_status AS ENUM ('PENDING', 'APPROVED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Tables
CREATE TABLE IF NOT EXISTS institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  domain VARCHAR(255),
  settings JSONB NOT NULL DEFAULT '{}',
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(50),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("institutionId", name)
);
CREATE INDEX IF NOT EXISTS idx_departments_inst ON departments("institutionId");

CREATE TABLE IF NOT EXISTS academic_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT term_dates_valid CHECK ("endDate" > "startDate")
);
CREATE INDEX IF NOT EXISTS idx_terms_inst ON academic_terms("institutionId");

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  email VARCHAR(255) UNIQUE NOT NULL,
  "passwordHash" VARCHAR(255),
  "displayName" VARCHAR(255) NOT NULL,
  "avatarUrl" VARCHAR(500),
  phone VARCHAR(30),
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "isVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  "lastLoginAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_inst ON users("institutionId");
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  "roleName" role_name NOT NULL,
  "grantedBy" UUID REFERENCES users(id),
  "grantedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("userId", "institutionId", "roleName")
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "tokenHash" VARCHAR(255) UNIQUE NOT NULL,
  "deviceInfo" JSONB,
  "ipAddress" INET,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions("userId");

CREATE TABLE IF NOT EXISTS mfa_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL,
  secret BYTEA NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "tokenHash" VARCHAR(255) NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "usedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  "departmentId" UUID REFERENCES departments(id) ON DELETE SET NULL,
  "termId" UUID REFERENCES academic_terms(id) ON DELETE SET NULL,
  "ownerId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  section VARCHAR(100),
  subject VARCHAR(100),
  room VARCHAR(100),
  description TEXT,
  "classCode" VARCHAR(20) UNIQUE,
  "codeEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  status class_status NOT NULL DEFAULT 'ACTIVE',
  "meetingLink" VARCHAR(500),
  "streamPermission" stream_permission NOT NULL DEFAULT 'STUDENTS_CAN_COMMENT',
  "showClassworkOnStream" BOOLEAN NOT NULL DEFAULT TRUE,
  "guardianSummariesEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "showDeletedItemsToTeachers" BOOLEAN NOT NULL DEFAULT FALSE,
  "gradingMode" grading_mode NOT NULL DEFAULT 'TOTAL_POINTS',
  "missingWorkPolicy" missing_work_policy NOT NULL DEFAULT 'MARK_MISSING_NO_AUTO_ZERO',
  "prerequisiteCourseIds" JSONB NOT NULL DEFAULT '[]'::jsonb,
  settings JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_courses_inst ON courses("institutionId");
CREATE INDEX IF NOT EXISTS idx_courses_fts ON courses USING GIN(to_tsvector('english', name || ' ' || COALESCE(subject, '') || ' ' || COALESCE(description, '')));

CREATE TABLE IF NOT EXISTS enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role enrollment_role NOT NULL DEFAULT 'STUDENT',
  "isMuted" BOOLEAN NOT NULL DEFAULT FALSE,
  "enrolledAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("courseId", "userId")
);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments("courseId");
CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments("userId");

CREATE TABLE IF NOT EXISTS invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "inviterId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  email VARCHAR(255),
  token VARCHAR(255) UNIQUE NOT NULL,
  role enrollment_role NOT NULL DEFAULT 'STUDENT',
  status invitation_status NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "respondedAt" TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("courseId", name)
);

CREATE TABLE IF NOT EXISTS file_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  "uploadedBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  "originalName" VARCHAR(500) NOT NULL,
  "mimeType" VARCHAR(100) NOT NULL,
  "sizeBytes" BIGINT NOT NULL,
  "sha256Hash" VARCHAR(64) NOT NULL,
  "storageKey" VARCHAR(500) UNIQUE NOT NULL,
  status file_status NOT NULL DEFAULT 'PENDING_SCAN',
  "uploadedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "authorId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content TEXT NOT NULL,
  status post_status NOT NULL DEFAULT 'DRAFT',
  "isPinned" BOOLEAN NOT NULL DEFAULT FALSE,
  "isImportant" BOOLEAN NOT NULL DEFAULT FALSE,
  "scheduledAt" TIMESTAMPTZ,
  "publishedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_fts ON announcements USING GIN(to_tsvector('english', content));

CREATE TABLE IF NOT EXISTS announcement_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "announcementId" UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  "fileObjectId" UUID REFERENCES file_objects(id) ON DELETE SET NULL,
  url VARCHAR(500),
  "attachmentType" attachment_type NOT NULL DEFAULT 'FILE',
  "displayName" VARCHAR(255),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS grading_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  weight DECIMAL(5,2) NOT NULL CHECK (weight >= 0 AND weight <= 100),
  UNIQUE("courseId", name)
);

CREATE TABLE IF NOT EXISTS rubrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rubric_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "rubricId" UUID NOT NULL REFERENCES rubrics(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  "maxPoints" DECIMAL(8,2) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rubric_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "criterionId" UUID NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  points DECIMAL(8,2) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "topicId" UUID REFERENCES topics(id) ON DELETE SET NULL,
  "gradingCategoryId" UUID REFERENCES grading_categories(id) ON DELETE SET NULL,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type assignment_type NOT NULL,
  title VARCHAR(500) NOT NULL,
  instructions TEXT,
  points DECIMAL(8,2),
  "dueAt" TIMESTAMPTZ,
  "scheduledAt" TIMESTAMPTZ,
  "publishedAt" TIMESTAMPTZ,
  status assignment_status NOT NULL DEFAULT 'DRAFT',
  "assignToAll" BOOLEAN NOT NULL DEFAULT TRUE,
  "individualCopies" BOOLEAN NOT NULL DEFAULT FALSE,
  "allowUnsubmit" BOOLEAN NOT NULL DEFAULT TRUE,
  "allowResubmission" BOOLEAN NOT NULL DEFAULT TRUE,
  "allowLateSubmission" BOOLEAN NOT NULL DEFAULT FALSE,
  "questionOptions" JSONB,
  "contentHistory" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "rubricId" UUID REFERENCES rubrics(id) ON DELETE SET NULL,
  "reusedFromId" UUID,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assignments_fts ON assignments USING GIN(to_tsvector('english', title || ' ' || COALESCE(instructions, '')));

CREATE TABLE IF NOT EXISTS assignment_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "assignmentId" UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  "fileObjectId" UUID REFERENCES file_objects(id) ON DELETE SET NULL,
  url VARCHAR(500),
  "attachmentType" attachment_type NOT NULL DEFAULT 'FILE',
  "displayName" VARCHAR(255),
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assignment_students (
  "assignmentId" UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  "studentId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "extendedDueAt" TIMESTAMPTZ,
  "extensionReason" VARCHAR(500),
  PRIMARY KEY ("assignmentId", "studentId")
);

CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "assignmentId" UUID NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
  "studentId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status submission_status NOT NULL DEFAULT 'ASSIGNED',
  "textResponse" TEXT,
  "isMarkedDone" BOOLEAN NOT NULL DEFAULT FALSE,
  "isLate" BOOLEAN NOT NULL DEFAULT FALSE,
  "similarityScore" DECIMAL(5,2),
  "lastIdempotencyKey" VARCHAR(128),
  "turnedInAt" TIMESTAMPTZ,
  "returnedAt" TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("assignmentId", "studentId")
);

CREATE TABLE IF NOT EXISTS submission_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "submissionId" UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  "versionNumber" INTEGER NOT NULL,
  "textResponse" TEXT,
  "attachmentSnapshot" JSONB NOT NULL DEFAULT '[]',
  "turnedInAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("submissionId", "versionNumber")
);

CREATE TABLE IF NOT EXISTS submission_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "submissionId" UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  "fileObjectId" UUID NOT NULL REFERENCES file_objects(id) ON DELETE RESTRICT,
  "versionId" UUID REFERENCES submission_versions(id) ON DELETE SET NULL,
  "addedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "authorId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content TEXT NOT NULL,
  "announcementId" UUID REFERENCES announcements(id) ON DELETE CASCADE,
  "assignmentId" UUID REFERENCES assignments(id) ON DELETE CASCADE,
  "submissionId" UUID REFERENCES submissions(id) ON DELETE CASCADE,
  "isPrivate" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "submissionId" UUID UNIQUE NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  "graderId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  "earnedPoints" DECIMAL(8,2),
  "isExcused" BOOLEAN NOT NULL DEFAULT FALSE,
  "gradedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS grade_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "gradeId" UUID NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  "graderId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  "oldPoints" DECIMAL(8,2),
  "newPoints" DECIMAL(8,2),
  "changedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "changeReason" TEXT
);

CREATE TABLE IF NOT EXISTS rubric_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "submissionId" UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  "criterionId" UUID NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
  "levelId" UUID REFERENCES rubric_levels(id) ON DELETE SET NULL,
  score DECIMAL(8,2) NOT NULL,
  UNIQUE("submissionId", "criterionId")
);

CREATE TABLE IF NOT EXISTS comment_bank_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type question_type NOT NULL,
  content TEXT NOT NULL,
  explanation TEXT,
  points DECIMAL(8,2) NOT NULL DEFAULT 1,
  tags TEXT[] NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_questions_fts ON questions USING GIN(to_tsvector('english', content));

CREATE TABLE IF NOT EXISTS question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "questionId" UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  "isCorrect" BOOLEAN NOT NULL DEFAULT FALSE,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "topicId" UUID REFERENCES topics(id) ON DELETE SET NULL,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(500) NOT NULL,
  instructions TEXT,
  "durationMinutes" INTEGER NOT NULL,
  "startsAt" TIMESTAMPTZ NOT NULL,
  "endsAt" TIMESTAMPTZ NOT NULL,
  status exam_status NOT NULL DEFAULT 'DRAFT',
  "randomizeQuestions" BOOLEAN NOT NULL DEFAULT FALSE,
  "randomizeOptions" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT exam_time_valid CHECK ("endsAt" > "startsAt")
);

CREATE TABLE IF NOT EXISTS exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "examId" UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  "questionId" UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE("examId", "questionId")
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "examId" UUID NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
  "studentId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status attempt_status NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "submittedAt" TIMESTAMPTZ,
  "autoScore" DECIMAL(8,2),
  "finalScore" DECIMAL(8,2),
  "questionOrder" UUID[] NOT NULL DEFAULT '{}',
  UNIQUE("examId", "studentId")
);

CREATE TABLE IF NOT EXISTS exam_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "attemptId" UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  "questionId" UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  "selectedOptions" UUID[],
  "textAnswer" TEXT,
  "isCorrect" BOOLEAN,
  "awardedPoints" DECIMAL(8,2),
  "graderFeedback" TEXT,
  "savedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("attemptId", "questionId")
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "createdBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(255),
  "sessionDate" DATE NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "sessionId" UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  "studentId" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status attendance_status NOT NULL,
  note TEXT,
  "recordedBy" UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  "recordedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("sessionId", "studentId")
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "courseId" UUID REFERENCES courses(id) ON DELETE SET NULL,
  category notification_category NOT NULL,
  priority notification_priority NOT NULL DEFAULT 'NORMAL',
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  "referenceType" VARCHAR(50),
  "referenceId" UUID,
  "isRead" BOOLEAN NOT NULL DEFAULT FALSE,
  "digestSent" BOOLEAN NOT NULL DEFAULT FALSE,
  "idempotencyKey" VARCHAR(255) UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications("userId", "isRead", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS notification_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "courseId" UUID REFERENCES courses(id) ON DELETE CASCADE,
  category notification_category,
  "pushEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "quietStart" TIME,
  "quietEnd" TIME,
  "dailyDigest" BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE("userId", "courseId", "category")
);

CREATE TABLE IF NOT EXISTS fcm_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(500) UNIQUE NOT NULL,
  "deviceId" VARCHAR(255),
  platform VARCHAR(20) NOT NULL DEFAULT 'ANDROID',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guardian_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "guardianId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "studentId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  status guardian_status NOT NULL DEFAULT 'PENDING',
  "approvedBy" UUID REFERENCES users(id),
  "summaryFrequency" VARCHAR(20) NOT NULL DEFAULT 'WEEKLY',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("guardianId", "studentId")
);

CREATE TABLE IF NOT EXISTS audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  "actorId" UUID REFERENCES users(id) ON DELETE SET NULL,
  "actorEmail" VARCHAR(255),
  "eventType" VARCHAR(100) NOT NULL,
  "resourceType" VARCHAR(50),
  "resourceId" UUID,
  details JSONB,
  "ipAddress" INET,
  "prevHash" VARCHAR(64),
  "eventHash" VARCHAR(64),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_inst_created ON audit_events("institutionId", "createdAt" DESC);

-- Prevent UPDATE or DELETE on audit_events (tamper-evident append-only guarantee)
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events table is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_no_update ON audit_events;
CREATE TRIGGER trg_audit_no_update
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

CREATE TABLE IF NOT EXISTS integration_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  "serviceName" VARCHAR(100) NOT NULL,
  "authorizedScopes" TEXT[] NOT NULL DEFAULT '{}',
  config JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT FALSE,
  "connectionStatus" VARCHAR(50) NOT NULL DEFAULT 'DISCONNECTED',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$ BEGIN
  CREATE TYPE timetable_status AS ENUM ('SCHEDULED', 'CANCELLED', 'RESCHEDULED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS timetable_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  "courseId" UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  "teacherId" UUID REFERENCES users(id) ON DELETE SET NULL,
  "dayOfWeek" INTEGER NOT NULL CHECK ("dayOfWeek" BETWEEN 0 AND 6),
  "startTime" VARCHAR(5) NOT NULL,
  "endTime" VARCHAR(5) NOT NULL,
  room VARCHAR(120),
  subject VARCHAR(200),
  status timetable_status NOT NULL DEFAULT 'SCHEDULED',
  note TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_timetable_inst_day ON timetable_slots("institutionId", "dayOfWeek");
CREATE INDEX IF NOT EXISTS idx_timetable_course ON timetable_slots("courseId");

CREATE TABLE IF NOT EXISTS classwork_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "assignmentId" UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  "folderName" VARCHAR(100),
  "isFavourite" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE("userId", "assignmentId")
);
