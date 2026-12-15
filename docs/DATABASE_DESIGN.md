# DATABASE_DESIGN.md — SmartClass LMS
> PostgreSQL relational schema with entities, relationships, indexes, constraints, and transactions

---

## 1. Schema Overview

```
Institution → Department → AcademicTerm
           ↓
         User ←→ Role ←→ Membership
           ↓
     Course/Class ← Enrollment ← Invitation
           ↓
   Topic ← Announcement ← Comment
         ← Material ← FileObject
         ← Assignment ← AssignmentAttachment
                      ← Submission ← SubmissionVersion
                                   ← Grade ← GradeHistory
                                   ← Comment (private)
         ← Rubric ← RubricCriterion
         ← QuestionBank ← Question
         ← Exam ← ExamAttempt ← ExamAnswer
           ↓
   AttendanceSession ← AttendanceRecord
           ↓
   Notification ← NotificationSettings
           ↓
   GuardianRelationship
           ↓
   AuditEvent
   FileObject
   IntegrationConnection
```

---

## 2. Entity Definitions

### institutions
```sql
CREATE TABLE institutions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255) NOT NULL,
  slug          VARCHAR(100) UNIQUE NOT NULL,
  domain        VARCHAR(255),
  settings      JSONB NOT NULL DEFAULT '{}',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_institutions_slug ON institutions(slug);
```

### departments
```sql
CREATE TABLE departments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name            VARCHAR(255) NOT NULL,
  code            VARCHAR(50),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(institution_id, name)
);
CREATE INDEX idx_departments_institution ON departments(institution_id);
```

### academic_terms
```sql
CREATE TABLE academic_terms (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name            VARCHAR(100) NOT NULL,
  start_date      DATE NOT NULL,
  end_date        DATE NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT term_dates_valid CHECK (end_date > start_date)
);
CREATE INDEX idx_terms_institution ON academic_terms(institution_id);
```

### users
```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  email           VARCHAR(255) UNIQUE NOT NULL,
  password_hash   VARCHAR(255),          -- Argon2id; NULL if OAuth only
  display_name    VARCHAR(255) NOT NULL,
  avatar_url      VARCHAR(500),
  phone           VARCHAR(30),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified     BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_institution ON users(institution_id);
CREATE INDEX idx_users_email ON users(email);
```

### roles
```sql
CREATE TYPE role_name AS ENUM ('STUDENT', 'TEACHER', 'CO_TEACHER', 'ADMIN', 'GUARDIAN', 'INTEGRATION');
CREATE TABLE roles (
  id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name  role_name UNIQUE NOT NULL
);
```

### user_roles (institution-level role assignment)
```sql
CREATE TABLE user_roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  role_id         UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  granted_by      UUID REFERENCES users(id),
  granted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, institution_id, role_id)
);
CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_institution ON user_roles(institution_id);
```

### sessions
```sql
CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      VARCHAR(255) UNIQUE NOT NULL,  -- hashed refresh token
  device_info     JSONB,
  ip_address      INET,
  expires_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at      TIMESTAMPTZ
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_token ON sessions(token_hash);
```

### mfa_credentials
```sql
CREATE TABLE mfa_credentials (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(20) NOT NULL,  -- 'TOTP' | 'PASSKEY'
  secret      BYTEA NOT NULL,        -- encrypted
  is_active   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### password_reset_tokens
```sql
CREATE TABLE password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(255) NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_prt_user ON password_reset_tokens(user_id);
```

### courses (classes)
```sql
CREATE TYPE class_status AS ENUM ('ACTIVE', 'ARCHIVED', 'DELETED');
CREATE TABLE courses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  department_id   UUID REFERENCES departments(id) ON DELETE SET NULL,
  term_id         UUID REFERENCES academic_terms(id) ON DELETE SET NULL,
  owner_id        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,  -- primary teacher
  name            VARCHAR(255) NOT NULL,
  section         VARCHAR(100),
  subject         VARCHAR(100),
  room            VARCHAR(100),
  description     TEXT,
  class_code      VARCHAR(20) UNIQUE,
  code_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  status          class_status NOT NULL DEFAULT 'ACTIVE',
  meeting_link    VARCHAR(500),
  stream_permission VARCHAR(30) NOT NULL DEFAULT 'STUDENTS_CAN_COMMENT',
  settings        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_courses_institution ON courses(institution_id);
CREATE INDEX idx_courses_owner ON courses(owner_id);
CREATE INDEX idx_courses_code ON courses(class_code);
```

### enrollments
```sql
CREATE TYPE enrollment_role AS ENUM ('STUDENT', 'TEACHER', 'CO_TEACHER');
CREATE TABLE enrollments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        enrollment_role NOT NULL DEFAULT 'STUDENT',
  is_muted    BOOLEAN NOT NULL DEFAULT FALSE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(course_id, user_id)
);
CREATE INDEX idx_enrollments_course ON enrollments(course_id);
CREATE INDEX idx_enrollments_user ON enrollments(user_id);
```

### invitations
```sql
CREATE TYPE invitation_status AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED');
CREATE TABLE invitations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  inviter_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  email       VARCHAR(255),
  token       VARCHAR(255) UNIQUE NOT NULL,
  role        enrollment_role NOT NULL DEFAULT 'STUDENT',
  status      invitation_status NOT NULL DEFAULT 'PENDING',
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ
);
CREATE INDEX idx_invitations_course ON invitations(course_id);
CREATE INDEX idx_invitations_token ON invitations(token);
```

### topics
```sql
CREATE TABLE topics (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name        VARCHAR(255) NOT NULL,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(course_id, name)
);
CREATE INDEX idx_topics_course ON topics(course_id);
```

### file_objects
```sql
CREATE TYPE file_status AS ENUM ('PENDING_SCAN', 'AVAILABLE', 'QUARANTINED', 'DELETED');
CREATE TABLE file_objects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  uploaded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  original_name   VARCHAR(500) NOT NULL,
  mime_type       VARCHAR(100) NOT NULL,
  size_bytes      BIGINT NOT NULL,
  sha256_hash     VARCHAR(64) NOT NULL,
  storage_key     VARCHAR(500) UNIQUE NOT NULL,  -- private object storage key
  status          file_status NOT NULL DEFAULT 'PENDING_SCAN',
  uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_file_objects_uploader ON file_objects(uploaded_by);
CREATE INDEX idx_file_objects_institution ON file_objects(institution_id);
```

### announcements
```sql
CREATE TYPE post_status AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'DELETED');
CREATE TABLE announcements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  author_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content         TEXT NOT NULL,
  status          post_status NOT NULL DEFAULT 'DRAFT',
  is_pinned       BOOLEAN NOT NULL DEFAULT FALSE,
  is_important    BOOLEAN NOT NULL DEFAULT FALSE,
  scheduled_at    TIMESTAMPTZ,
  published_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_announcements_course ON announcements(course_id);
CREATE INDEX idx_announcements_published ON announcements(course_id, published_at DESC) WHERE status = 'PUBLISHED';
```

### announcement_attachments
```sql
CREATE TABLE announcement_attachments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  file_object_id  UUID REFERENCES file_objects(id) ON DELETE SET NULL,
  url             VARCHAR(500),   -- for external links/YouTube
  attachment_type VARCHAR(20) NOT NULL,  -- FILE | LINK | YOUTUBE
  display_name    VARCHAR(255),
  position        INTEGER NOT NULL DEFAULT 0
);
```

### comments
```sql
CREATE TABLE comments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content         TEXT NOT NULL,
  -- polymorphic parent
  announcement_id UUID REFERENCES announcements(id) ON DELETE CASCADE,
  submission_id   UUID REFERENCES submissions(id) ON DELETE CASCADE,
  is_private      BOOLEAN NOT NULL DEFAULT FALSE,  -- private = teacher↔student only
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT one_parent CHECK (
    (announcement_id IS NOT NULL)::INT +
    (submission_id IS NOT NULL)::INT = 1
  )
);
CREATE INDEX idx_comments_announcement ON comments(announcement_id);
CREATE INDEX idx_comments_submission ON comments(submission_id, is_private);
```

### assignments
```sql
CREATE TYPE assignment_type AS ENUM ('ASSIGNMENT', 'QUIZ_ASSIGNMENT', 'QUESTION', 'MATERIAL', 'EXAM');
CREATE TYPE assignment_status AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');
CREATE TABLE assignments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id         UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  topic_id          UUID REFERENCES topics(id) ON DELETE SET NULL,
  created_by        UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type              assignment_type NOT NULL,
  title             VARCHAR(500) NOT NULL,
  instructions      TEXT,
  points            DECIMAL(8,2),  -- NULL = ungraded
  due_at            TIMESTAMPTZ,
  scheduled_at      TIMESTAMPTZ,
  status            assignment_status NOT NULL DEFAULT 'DRAFT',
  assign_to_all     BOOLEAN NOT NULL DEFAULT TRUE,
  individual_copies BOOLEAN NOT NULL DEFAULT FALSE,
  rubric_id         UUID REFERENCES rubrics(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_assignments_course ON assignments(course_id);
CREATE INDEX idx_assignments_due ON assignments(course_id, due_at);
CREATE INDEX idx_assignments_status ON assignments(course_id, status);
-- Full-text search
CREATE INDEX idx_assignments_fts ON assignments USING GIN(to_tsvector('english', title || ' ' || COALESCE(instructions, '')));
```

### assignment_attachments
```sql
CREATE TABLE assignment_attachments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id   UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  file_object_id  UUID REFERENCES file_objects(id) ON DELETE SET NULL,
  url             VARCHAR(500),
  attachment_type VARCHAR(20) NOT NULL,
  display_name    VARCHAR(255),
  position        INTEGER NOT NULL DEFAULT 0
);
```

### assignment_students (for selective assign)
```sql
CREATE TABLE assignment_students (
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, student_id)
);
```

### submissions
```sql
CREATE TYPE submission_status AS ENUM (
  'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'TO_REVIEW', 'GRADED', 'RETURNED', 
  'RECLAIMED', 'MISSING', 'RESUBMITTED'
);
CREATE TABLE submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id   UUID NOT NULL REFERENCES assignments(id) ON DELETE RESTRICT,
  student_id      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status          submission_status NOT NULL DEFAULT 'ASSIGNED',
  turned_in_at    TIMESTAMPTZ,
  returned_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(assignment_id, student_id)
);
CREATE INDEX idx_submissions_assignment ON submissions(assignment_id);
CREATE INDEX idx_submissions_student ON submissions(student_id);
CREATE INDEX idx_submissions_status ON submissions(assignment_id, status);
```

### submission_versions
```sql
CREATE TABLE submission_versions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id   UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  version_number  INTEGER NOT NULL,
  turned_in_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(submission_id, version_number)
);
CREATE INDEX idx_sv_submission ON submission_versions(submission_id);
```

### submission_attachments
```sql
CREATE TABLE submission_attachments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id   UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  file_object_id  UUID NOT NULL REFERENCES file_objects(id) ON DELETE RESTRICT,
  version_id      UUID REFERENCES submission_versions(id) ON DELETE SET NULL,
  added_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sa_submission ON submission_attachments(submission_id);
```

### grades
```sql
CREATE TABLE grades (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id   UUID UNIQUE NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  grader_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  earned_points   DECIMAL(8,2),
  is_excused      BOOLEAN NOT NULL DEFAULT FALSE,
  graded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### grade_history
```sql
CREATE TABLE grade_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grade_id        UUID NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
  grader_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  old_points      DECIMAL(8,2),
  new_points      DECIMAL(8,2),
  changed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  change_reason   TEXT
);
CREATE INDEX idx_grade_history_grade ON grade_history(grade_id);
```

### grading_categories
```sql
CREATE TABLE grading_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name        VARCHAR(100) NOT NULL,
  weight      DECIMAL(5,2) NOT NULL,
  CONSTRAINT weight_range CHECK (weight >= 0 AND weight <= 100),
  UNIQUE(course_id, name)
);
```

### rubrics
```sql
CREATE TABLE rubrics (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title       VARCHAR(255) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_rubrics_course ON rubrics(course_id);
```

### rubric_criteria
```sql
CREATE TABLE rubric_criteria (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rubric_id   UUID NOT NULL REFERENCES rubrics(id) ON DELETE CASCADE,
  title       VARCHAR(255) NOT NULL,
  description TEXT,
  max_points  DECIMAL(8,2) NOT NULL,
  position    INTEGER NOT NULL DEFAULT 0
);
```

### rubric_levels
```sql
CREATE TABLE rubric_levels (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criterion_id    UUID NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  points          DECIMAL(8,2) NOT NULL,
  position        INTEGER NOT NULL DEFAULT 0
);
```

### rubric_scores (per submission)
```sql
CREATE TABLE rubric_scores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id   UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  criterion_id    UUID NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
  level_id        UUID REFERENCES rubric_levels(id) ON DELETE SET NULL,
  score           DECIMAL(8,2) NOT NULL,
  UNIQUE(submission_id, criterion_id)
);
```

### question_bank
```sql
CREATE TYPE question_type AS ENUM ('MCQ', 'MULTI_SELECT', 'SHORT_ANSWER', 'LONG_ANSWER', 'TRUE_FALSE');
CREATE TABLE questions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type            question_type NOT NULL,
  content         TEXT NOT NULL,
  explanation     TEXT,
  points          DECIMAL(8,2) NOT NULL DEFAULT 1,
  tags            TEXT[],
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_questions_course ON questions(course_id);
CREATE INDEX idx_questions_fts ON questions USING GIN(to_tsvector('english', content));
```

### question_options (for MCQ, MULTI_SELECT, TRUE_FALSE)
```sql
CREATE TABLE question_options (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  is_correct  BOOLEAN NOT NULL DEFAULT FALSE,
  position    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_options_question ON question_options(question_id);
```

### exams
```sql
CREATE TYPE exam_status AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDED', 'RESULTS_RELEASED');
CREATE TABLE exams (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  topic_id        UUID REFERENCES topics(id) ON DELETE SET NULL,
  created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title           VARCHAR(500) NOT NULL,
  instructions    TEXT,
  duration_minutes INTEGER NOT NULL,
  starts_at       TIMESTAMPTZ NOT NULL,
  ends_at         TIMESTAMPTZ NOT NULL,
  status          exam_status NOT NULL DEFAULT 'DRAFT',
  randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
  randomize_options   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT exam_time_valid CHECK (ends_at > starts_at)
);
CREATE INDEX idx_exams_course ON exams(course_id);
CREATE INDEX idx_exams_starts ON exams(starts_at);
```

### exam_questions
```sql
CREATE TABLE exam_questions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id     UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  position    INTEGER NOT NULL DEFAULT 0,
  UNIQUE(exam_id, question_id)
);
```

### exam_attempts
```sql
CREATE TYPE attempt_status AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT', 'GRADED', 'RETURNED');
CREATE TABLE exam_attempts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id         UUID NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
  student_id      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status          attempt_status NOT NULL DEFAULT 'IN_PROGRESS',
  started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at    TIMESTAMPTZ,
  auto_score      DECIMAL(8,2),
  final_score     DECIMAL(8,2),
  UNIQUE(exam_id, student_id)
);
CREATE INDEX idx_attempts_exam ON exam_attempts(exam_id);
CREATE INDEX idx_attempts_student ON exam_attempts(student_id);
```

### exam_answers
```sql
CREATE TABLE exam_answers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id      UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id     UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  selected_options UUID[],      -- for MCQ/MULTI_SELECT
  text_answer     TEXT,         -- for SHORT/LONG answer
  is_correct      BOOLEAN,      -- set after auto-marking
  awarded_points  DECIMAL(8,2), -- set after marking
  saved_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(attempt_id, question_id)
);
CREATE INDEX idx_answers_attempt ON exam_answers(attempt_id);
```

### attendance_sessions
```sql
CREATE TABLE attendance_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title       VARCHAR(255),
  session_date DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_att_sessions_course ON attendance_sessions(course_id);
```

### attendance_records
```sql
CREATE TYPE attendance_status AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
CREATE TABLE attendance_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status          attendance_status NOT NULL,
  note            TEXT,
  recorded_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(session_id, student_id)
);
CREATE INDEX idx_att_records_session ON attendance_records(session_id);
CREATE INDEX idx_att_records_student ON attendance_records(student_id);
```

### notifications
```sql
CREATE TYPE notification_category AS ENUM (
  'NEW_ASSIGNMENT', 'UPCOMING_DEADLINE', 'MISSING_ASSIGNMENT', 'NEW_ANNOUNCEMENT',
  'NEW_COMMENT', 'GRADE_PUBLISHED', 'ASSIGNMENT_RETURNED', 'CLASS_INVITATION',
  'EXAMINATION', 'ATTENDANCE_UPDATE'
);
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id       UUID REFERENCES courses(id) ON DELETE SET NULL,
  category        notification_category NOT NULL,
  title           VARCHAR(255) NOT NULL,
  body            TEXT NOT NULL,
  reference_type  VARCHAR(50),   -- 'assignment' | 'submission' | 'exam' | ...
  reference_id    UUID,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key VARCHAR(255) UNIQUE,  -- prevents duplicates
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_idempotency ON notifications(idempotency_key);
```

### notification_settings
```sql
CREATE TABLE notification_settings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id       UUID REFERENCES courses(id) ON DELETE CASCADE,  -- NULL = global
  category        notification_category,  -- NULL = all categories
  push_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  email_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_start     TIME,
  quiet_end       TIME,
  daily_digest    BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE(user_id, course_id, category)
);
```

### fcm_tokens
```sql
CREATE TABLE fcm_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token       VARCHAR(500) UNIQUE NOT NULL,
  device_id   VARCHAR(255),
  platform    VARCHAR(20) NOT NULL,  -- 'ANDROID' | 'IOS'
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_fcm_tokens_user ON fcm_tokens(user_id);
```

### guardian_relationships
```sql
CREATE TYPE guardian_status AS ENUM ('PENDING', 'APPROVED', 'REVOKED');
CREATE TABLE guardian_relationships (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  status          guardian_status NOT NULL DEFAULT 'PENDING',
  approved_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(guardian_id, student_id)
);
CREATE INDEX idx_guardian_student ON guardian_relationships(student_id);
```

### audit_events
```sql
CREATE TABLE audit_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email     VARCHAR(255),  -- denormalized for log persistence
  event_type      VARCHAR(100) NOT NULL,
  resource_type   VARCHAR(50),
  resource_id     UUID,
  details         JSONB,
  ip_address      INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  -- No UPDATE/DELETE permitted on this table (enforced by DB role permissions)
);
CREATE INDEX idx_audit_institution ON audit_events(institution_id, created_at DESC);
CREATE INDEX idx_audit_actor ON audit_events(actor_id);
CREATE INDEX idx_audit_event_type ON audit_events(event_type);
```

### integration_connections
```sql
CREATE TABLE integration_connections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  service_name    VARCHAR(100) NOT NULL,
  authorized_scopes TEXT[] NOT NULL,
  config          JSONB,
  is_active       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### comment_bank
```sql
CREATE TABLE comment_bank_entries (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_comment_bank_course ON comment_bank_entries(course_id, created_by);
```

---

## 3. Relationship Summary

| Table | Foreign Keys |
|---|---|
| departments | institution_id → institutions |
| academic_terms | institution_id → institutions |
| users | institution_id → institutions |
| user_roles | user_id → users, institution_id → institutions, role_id → roles |
| sessions | user_id → users |
| courses | institution_id, owner_id → users |
| enrollments | course_id → courses, user_id → users |
| invitations | course_id → courses, inviter_id → users |
| topics | course_id → courses |
| announcements | course_id → courses, author_id → users |
| assignments | course_id → courses, topic_id → topics, rubric_id → rubrics |
| submissions | assignment_id → assignments, student_id → users |
| grades | submission_id → submissions, grader_id → users |
| grade_history | grade_id → grades, grader_id → users |
| rubric_criteria | rubric_id → rubrics |
| questions | course_id → courses, created_by → users |
| exams | course_id → courses, created_by → users |
| exam_attempts | exam_id → exams, student_id → users |
| exam_answers | attempt_id → exam_attempts, question_id → questions |
| attendance_sessions | course_id → courses, created_by → users |
| attendance_records | session_id → attendance_sessions, student_id → users |
| notifications | user_id → users, course_id → courses |
| guardian_relationships | guardian_id → users, student_id → users |
| audit_events | institution_id → institutions, actor_id → users |

---

## 4. Transaction Requirements

| Operation | Transaction Boundary |
|---|---|
| Submit assignment | UPDATE submission status + INSERT submission_version + INSERT audit_event |
| Grade and return | UPDATE grade + INSERT grade_history + UPDATE submission status + INSERT notification |
| Exam submission | UPDATE exam_attempt status + UPDATE exam_answers.is_correct (auto-mark) |
| Class creation | INSERT course + INSERT enrollment (owner as teacher) + INSERT audit_event |
| User registration | INSERT user + INSERT user_role + INSERT audit_event |
| File upload (complete) | INSERT file_object + enqueue malware scan job |

---

## 5. Database Security Rules

- Audit events table: `REVOKE UPDATE, DELETE ON audit_events FROM app_user;`
- File objects: storage keys never exposed in API responses; only pre-signed tokens served
- Institution isolation enforced at every query via `institution_id` filter
- Parameterized queries only (no dynamic SQL)
- Database user `app_user` has no `SUPERUSER`, `CREATEDB`, or `CREATEROLE`
- Encrypted backups with separate key management
