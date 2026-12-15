-- 007_school_admin_policies.sql
-- Adds teacher approval status, user messaging restriction flag, institutional subjects, and school-wide announcements.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS "approvalStatus" varchar(24) NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN IF NOT EXISTS "isMessagingRestricted" boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name varchar(160) NOT NULL,
  code varchar(40) NULL,
  "departmentId" uuid NULL REFERENCES departments(id) ON DELETE SET NULL,
  description text NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subjects_institution ON subjects ("institutionId");

CREATE TABLE IF NOT EXISTS school_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  "authorId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  content text NOT NULL,
  audience varchar(32) NOT NULL DEFAULT 'ALL',
  "isPinned" boolean NOT NULL DEFAULT false,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_announcements_institution ON school_announcements ("institutionId", "createdAt" DESC);
