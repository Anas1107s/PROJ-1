-- Migration 002: Safe additive enhancements for both fresh and existing databases
-- 1) Offline submission optimistic locking version
ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

-- 2) Individual student deadline extensions
ALTER TABLE assignment_students
  ADD COLUMN IF NOT EXISTS "extendedDueAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "extensionReason" VARCHAR(500);

-- 3) Academic Timetable slots with room/teacher conflict lookup index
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
