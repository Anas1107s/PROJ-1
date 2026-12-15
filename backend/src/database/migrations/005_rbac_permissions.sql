-- Migration 005: Centralized RBAC Roles, Permissions, Institution Role Overrides & Semantic Views
ALTER TYPE role_name ADD VALUE IF NOT EXISTS 'PLATFORM_SUPER_ADMIN';

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) UNIQUE NOT NULL,
  "displayName" VARCHAR(120) NOT NULL,
  description TEXT,
  "scopeLevel" VARCHAR(32) NOT NULL DEFAULT 'SELF',
  "isSystem" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(120) UNIQUE NOT NULL,
  category VARCHAR(64) NOT NULL,
  description VARCHAR(255) NOT NULL,
  "scopeLevel" VARCHAR(32) NOT NULL DEFAULT 'CLASSROOM',
  "isSensitive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_permissions_category ON permissions(category);

CREATE TABLE IF NOT EXISTS role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "institutionId" UUID NULL REFERENCES institutions(id) ON DELETE CASCADE,
  "roleId" UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  "permissionId" UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_role_perm_unique
  ON role_permissions (COALESCE("institutionId", '00000000-0000-0000-0000-000000000000'::uuid), "roleId", "permissionId");

-- Semantic database views aliasing existing multi-tenant domain tables cleanly
CREATE OR REPLACE VIEW schools AS SELECT * FROM institutions;
CREATE OR REPLACE VIEW classes AS SELECT * FROM courses;
CREATE OR REPLACE VIEW class_members AS SELECT * FROM enrollments;
CREATE OR REPLACE VIEW parent_student_links AS SELECT * FROM guardian_relationships;
CREATE OR REPLACE VIEW audit_logs AS SELECT * FROM audit_events;
