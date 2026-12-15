-- 006_super_admin_platform.sql
-- Adds institution lifecycle status, subscription fields, and platform_settings table for Platform Super Admin governance.

ALTER TABLE institutions
  ADD COLUMN IF NOT EXISTS "contactEmail" varchar(255) NULL,
  ADD COLUMN IF NOT EXISTS "status" varchar(32) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "subscriptionPlan" varchar(32) NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN IF NOT EXISTS "subscriptionStatus" varchar(32) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "maxUsers" integer NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS "maxClassrooms" integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "rejectionReason" text NULL,
  ADD COLUMN IF NOT EXISTS "suspendedReason" text NULL,
  ADD COLUMN IF NOT EXISTS "approvedAt" timestamptz NULL,
  ADD COLUMN IF NOT EXISTS "approvedBy" uuid NULL,
  ADD COLUMN IF NOT EXISTS "suspendedAt" timestamptz NULL;

UPDATE institutions
SET "status" = CASE WHEN "isActive" = true THEN 'ACTIVE' ELSE 'SUSPENDED' END
WHERE "status" IS NULL OR "status" = '';

CREATE INDEX IF NOT EXISTS idx_institutions_status ON institutions ("status");

CREATE TABLE IF NOT EXISTS platform_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key varchar(64) NOT NULL UNIQUE DEFAULT 'global',
  "platformName" varchar(160) NOT NULL DEFAULT 'SmartClass Global Platform',
  "supportEmail" varchar(255) NOT NULL DEFAULT 'support@smartclass.edu',
  "maintenanceMode" boolean NOT NULL DEFAULT false,
  "maintenanceMessage" text NULL,
  "allowUserSelfRegistration" boolean NOT NULL DEFAULT true,
  "requireEmailVerification" boolean NOT NULL DEFAULT true,
  "defaultUserRole" varchar(32) NOT NULL DEFAULT 'STUDENT',
  "enforceMfaForAdmins" boolean NOT NULL DEFAULT false,
  "minPasswordLength" integer NOT NULL DEFAULT 10,
  "sessionTimeoutMinutes" integer NOT NULL DEFAULT 10080,
  "maxLoginAttempts" integer NOT NULL DEFAULT 10,
  "emailNotificationsEnabled" boolean NOT NULL DEFAULT true,
  "pushNotificationsEnabled" boolean NOT NULL DEFAULT true,
  "globalAnnouncementBanner" text NULL,
  "institutionRegistrationMode" varchar(32) NOT NULL DEFAULT 'OPEN',
  "defaultTrialDays" integer NOT NULL DEFAULT 14,
  "defaultSubscriptionPlan" varchar(32) NOT NULL DEFAULT 'STANDARD',
  "paidSubscriptionsEnabled" boolean NOT NULL DEFAULT false,
  "billingCurrency" varchar(12) NOT NULL DEFAULT 'USD',
  "extraConfig" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "updatedBy" uuid NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform_settings (key)
VALUES ('global')
ON CONFLICT (key) DO NOTHING;

-- Refresh compatibility view so schools view exposes new columns
DROP VIEW IF EXISTS schools;
CREATE VIEW schools AS SELECT * FROM institutions;
