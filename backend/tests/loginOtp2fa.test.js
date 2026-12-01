const request = require('supertest');
const crypto = require('crypto');
const app = require('../src/app');
const db = require('../src/config/postgres');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `totp-${runId}`;

describe('Login OTP 2FA flow', () => {
  let username;
  const password = 'Qa!123456';

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    await request(app).post('/api/auth/register-client').send({
      businessName: 'OTP Tenant', email: subdomain + '@test.com', password, subdomain,
    });
    username = subdomain + '_admin';
    await db.query(`UPDATE tbl_users SET phone = $1, phone_verified = true WHERE username = $2`, ['+85512345678', username]);
  });

  afterAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('login returns otpRequired for phone-verified user and verify-otp issues token', async () => {
    const login = await request(app).post('/api/auth/login').send({ username, password });
    expect(login.status).toBe(200);
    expect(login.body.otpRequired).toBe(true);
    expect(login.body.challengeToken).toBeTruthy();
    expect(login.body.phone).toContain('****');

    // In NODE_ENV=test smsOtp is mocked; OTP is not exposed. Generate a known flow by setting hash directly.
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('123456', 10);
    await db.query(`UPDATE tbl_users SET otp_hash = $1, otp_expires_at = NOW() + interval '5 minutes', otp_attempts = 0 WHERE username = $2`, [hash, username]);

    const bad = await request(app).post('/api/auth/login/verify-otp').send({ challengeToken: login.body.challengeToken, otp: '000000' });
    expect(bad.status).toBe(401);

    const ok = await request(app).post('/api/auth/login/verify-otp').send({ challengeToken: login.body.challengeToken, otp: '123456' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.username).toBe(username);
  });
});