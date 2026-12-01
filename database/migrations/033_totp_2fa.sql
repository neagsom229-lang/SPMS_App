-- 033_totp_2fa.sql
-- Additive, idempotent: TOTP authenticator 2FA fields on tbl_users.

ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS totp_enrolled_at timestamptz;