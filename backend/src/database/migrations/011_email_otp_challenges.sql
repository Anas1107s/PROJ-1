-- 011_email_otp_challenges.sql
-- Tracks SHA-256 hashed 6-digit email OTP challenges and single-use verification tokens.

CREATE TABLE IF NOT EXISTS email_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(255) NOT NULL,
  purpose varchar(32) NOT NULL,
  "otpHash" varchar(128) NOT NULL,
  "verificationTokenHash" varchar(128) NULL,
  attempts int NOT NULL DEFAULT 0,
  "expiresAt" timestamptz NOT NULL,
  "verifiedAt" timestamptz NULL,
  "usedAt" timestamptz NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_otp_lookup
  ON email_otp_challenges (email, purpose, "createdAt" DESC);
