const request = require('supertest');
const crypto = require('crypto');
const { generateTotp } = require('../src/utils/totp');
const app = require('../src/app');
const db = require('../src/config/postgres');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `ttotp-${runId}`;

describe('Login TOTP 2FA flow', () => {
  let username;
  let token;
  const password = 'Qa!123456';

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    await request(app).post('/api/auth/register-client').send({
      businessName: 'TOTP Tenant', email: subdomain + '@test.com', password, subdomain,
    });
    username = subdomain + '_admin';
    const login = await request(app).post('/api/auth/login').send({ username, password });
    token = login.body.token;
  });

  afterAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('user can enroll totp, then login requires authenticator code', async () => {
    const enroll = await request(app).post('/api/auth/totp/enroll').set('Authorization', `Bearer ${token}`);
    expect(enroll.status).toBe(200);
    expect(enroll.body.secret).toBeTruthy();
    expect(enroll.body.qrDataUrl).toContain('data:image/');

    const bad = await request(app).post('/api/auth/totp/verify-enroll').set('Authorization', `Bearer ${token}`).send({ code: '000000' });
    expect(bad.status).toBe(401);

    const code = generateTotp(enroll.body.secret);
    const ok = await request(app).post('/api/auth/totp/verify-enroll').set('Authorization', `Bearer ${token}`).send({ code });
    expect(ok.status).toBe(200);
    expect(ok.body.totpEnabled).toBe(true);

    const login = await request(app).post('/api/auth/login').send({ username, password });
    expect(login.status).toBe(200);
    expect(login.body.otpRequired).toBe(true);
    expect(login.body.method).toBe('totp');
    expect(login.body.challengeToken).toBeTruthy();

    const bad2 = await request(app).post('/api/auth/login/verify-otp').send({ challengeToken: login.body.challengeToken, otp: '000000' });
    expect(bad2.status).toBe(401);

    const code2 = generateTotp(enroll.body.secret);
    const ok2 = await request(app).post('/api/auth/login/verify-otp').send({ challengeToken: login.body.challengeToken, otp: code2 });
    expect(ok2.status).toBe(200);
    expect(ok2.body.token).toBeTruthy();
    expect(ok2.body.user.totpEnabled).toBe(true);
  });
});