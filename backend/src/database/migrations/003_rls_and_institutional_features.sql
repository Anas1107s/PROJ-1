-- Migration 003: Course prerequisites, Content version history, Tenant composite constraints & PostgreSQL Row-Level Security (RLS)
ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS "prerequisiteCourseIds" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS "contentHistory" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Tenant-scoped composite indexes for strict institution isolation
CREATE INDEX IF NOT EXISTS idx_courses_id_institution ON courses(id, "institutionId");
CREATE INDEX IF NOT EXISTS idx_submissions_assignment_student ON submissions("assignmentId", "studentId");
CREATE INDEX IF NOT EXISTS idx_guardian_inst_status ON guardian_relationships("institutionId", status);

-- Database-level Row-Level Security (RLS) keyed by app.current_institution_id session variable
-- When session variable is unset (default connection pool), existing app-level guards still isolate traffic;
-- when SET LOCAL app.current_institution_id = '<uuid>' is set per request, DB rejects any cross-tenant query.
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_courses ON courses;
CREATE POLICY tenant_isolation_courses ON courses
  USING (
    COALESCE(current_setting('app.current_institution_id', true), '') = ''
    OR "institutionId"::text = current_setting('app.current_institution_id', true)
  );

ALTER TABLE timetable_slots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_timetable ON timetable_slots;
CREATE POLICY tenant_isolation_timetable ON timetable_slots
  USING (
    COALESCE(current_setting('app.current_institution_id', true), '') = ''
    OR "institutionId"::text = current_setting('app.current_institution_id', true)
  );

ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_audit ON audit_events;
CREATE POLICY tenant_isolation_audit ON audit_events
  USING (
    COALESCE(current_setting('app.current_institution_id', true), '') = ''
    OR "institutionId"::text = current_setting('app.current_institution_id', true)
  );
