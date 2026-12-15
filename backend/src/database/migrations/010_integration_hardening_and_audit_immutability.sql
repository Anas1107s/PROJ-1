-- Migration 010: Database-level Audit Log Immutability & RBAC/Domain Performance Indexes

CREATE OR REPLACE FUNCTION prevent_audit_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit records are append-only and immutable (operation: % forbidden)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
CREATE TRIGGER trg_audit_events_immutable
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_event_mutation();

-- Composite performance & isolation indexes across core RBAC & relationship boundaries
CREATE INDEX IF NOT EXISTS idx_enrollments_user_course_role
  ON enrollments ("userId", "courseId", role);

CREATE INDEX IF NOT EXISTS idx_guardian_rel_lookup
  ON guardian_relationships ("guardianId", "studentId", "institutionId", status);

CREATE INDEX IF NOT EXISTS idx_assignments_course_status_due
  ON assignments ("courseId", status, "dueAt");

CREATE INDEX IF NOT EXISTS idx_role_permissions_inst_role
  ON role_permissions ("institutionId", "roleId", granted);
