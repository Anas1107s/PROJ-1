-- 008_teacher_classroom_settings.sql
-- Adds configurable maxAttempts column to assignments for teacher-level submission attempt enforcement.

ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS "maxAttempts" integer NULL;
