require('dotenv').config();
const { Pool } = require('pg');
const dbUrl = process.env.DATABASE_URL;
console.log('Connecting to:', dbUrl);

const pool = new Pool({ connectionString: dbUrl });

const migrationSql = `
-- 031_phone_otp_2fa.sql
-- Additive, idempotent: phone verification + login OTP 2FA fields on tbl_users.

ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS phone character varying(50);
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS otp_hash text;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS otp_expires_at timestamptz;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS otp_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS otp_last_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_tbl_users_phone_verified ON tbl_users(phone_verified) WHERE phone_verified = true;
`;

pool.query(migrationSql, (err, res) => {
  if (err) {
    console.error('Migration error:', err.message);
  } else {
    console.log('Migration applied successfully');
    console.log('Result:', res);
  }
  pool.end();
});