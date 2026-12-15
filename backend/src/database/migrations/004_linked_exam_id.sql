-- 004_linked_exam_id.sql
-- Persists direct Quiz Assignment -> Timed Exam link for one-tap launch.
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS "linkedExamId" uuid NULL REFERENCES exams(id) ON DELETE SET NULL;
