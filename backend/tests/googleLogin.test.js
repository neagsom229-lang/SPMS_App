// backend/tests/googleLogin.test.js
// Google sign-in: /api/auth/google verifies a Google ID token (mocked fetch),
// maps the verified email to an existing tbl_users account, and issues the
// same session token as a password login.
const request = require('supertest');
const crypto = require('crypto');
const app = require('../src/app');
const db = require('../src/config/postgres');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `goog-${runId}`;
const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

const realFetch = global.fetch;
const mockGoogleToken = (payload) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => payload,
  });
};

describe('Google sign-in', () => {
  let username;
  let adminEmail;

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    await request(app).post('/api/auth/register-client').send({
      businessName: 'Google Tenant',
      email: `${subdomain}@test.com`,
      password: 'Qa!123456',
      subdomain,
    });
    username = `${subdomain}_admin`;
    const result = await db.query('SELECT email FROM tbl_users WHERE username = $1', [username]);
    adminEmail = result.rows[0].email;
  });

  afterAll(async () => {
    global.fetch = realFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('rejects when Google login is not configured', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    const res = await request(app).post('/api/auth/google').send({ credential: 'anything' });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('google_login_not_configured');
  });

  test('rejects a missing credential', async () => {
    const res = await request(app).post('/api/auth/google').send({});
    expect(res.status).toBe(400);
  });

  test('issues a session token for an existing account with a verified Google email', async () => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    mockGoogleToken({ aud: CLIENT_ID, email: adminEmail, email_verified: 'true' });

    const res = await request(app).post('/api/auth/google').send({ credential: 'fake-id-token' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.username).toBe(username);
    expect(res.body.user.email).toBe(adminEmail);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('oauth2.googleapis.com/tokeninfo?id_token='),
      expect.any(Object)
    );

    // The issued token must authenticate against /api/auth/me like any login.
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(me.status).toBe(200);
  });

  test('rejects a token minted for a different OAuth client', async () => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    mockGoogleToken({ aud: 'other-client.apps.googleusercontent.com', email: adminEmail, email_verified: 'true' });

    const res = await request(app).post('/api/auth/google').send({ credential: 'fake-id-token' });
    expect(res.status).toBe(401);
  });

  test('rejects an unverified Google email', async () => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    mockGoogleToken({ aud: CLIENT_ID, email: adminEmail, email_verified: 'false' });

    const res = await request(app).post('/api/auth/google').send({ credential: 'fake-id-token' });
    expect(res.status).toBe(403);
  });

  test('rejects a Google account with no matching SPMS user', async () => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    mockGoogleToken({ aud: CLIENT_ID, email: `nobody-${runId}@test.com`, email_verified: 'true' });

    const res = await request(app).post('/api/auth/google').send({ credential: 'fake-id-token' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('no_account');
  });

  test('rejects a token Google refuses to verify', async () => {
    process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400 });

    const res = await request(app).post('/api/auth/google').send({ credential: 'garbage' });
    expect(res.status).toBe(401);
  });
});
