// backend/src/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/postgres');
const { authenticate, isActiveStatus, isTenantStatusValid } = require('../middleware/auth');
const {
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  normalizePhone,
  generateOtp,
  hashOtp,
  verifyOtp,
  sendSmsOtp,
} = require('../utils/smsOtp');
const { generateTotpSecret, totpKeyUri, totpQrDataUrl, verifyTotp } = require('../utils/totp');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

// ===== Shared login helpers (password login + Google sign-in) =====
const accountStateError = (user) => {
  if (!isActiveStatus(user.status)) return { status: 403, error: 'Account is not active' };
  if (user.user_tenant_id && !user.tenant_row_id) return { status: 403, error: 'Tenant account not found (orphaned user)' };
  if (!isTenantStatusValid(user)) return { status: 403, error: 'Tenant account is not active' };
  return null;
};

const buildSessionToken = (user) =>
  jwt.sign(
    {
      userId: user.userid,
      username: user.username,
      role: user.role || 'Admin',
      tenantId: user.is_super_admin ? null : user.user_tenant_id,
      isSuperAdmin: user.is_super_admin || false,
      tokenVersion: Number(user.token_version || 1),
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

const buildUserResponse = (user, fallbackEmail) => {
  const userResponse = {
    user_id: user.userid,
    username: user.username,
    email: user.email || fallbackEmail,
    role: user.role || 'Admin',
    role_name: user.role || 'Admin',
    status: user.status,
    fullname: user.fullname || user.username,
    isSuperAdmin: user.is_super_admin || false,
    mustChangePassword: user.must_change_password || false,
    totpEnabled: !!user.totp_enabled,
    phoneVerified: !!user.phone_verified,
  };

  if (user.is_super_admin) {
    userResponse.tenant = null;
    userResponse.accessLevel = 'all';
  } else if (user.user_tenant_id) {
    userResponse.tenant = {
      id: user.user_tenant_id,
      name: user.tenant_name,
      subdomain: user.subdomain,
    };
    userResponse.accessLevel = 'tenant';
  }

  return userResponse;
};

// One shared user lookup (used by password login and Google sign-in).
const findUserForLogin = async (whereClause, params) => {
  const result = await db.query(
    `SELECT u.userid, u.username, u.password, u.fullname, u.role, u.status, u.email,
            u.is_super_admin, u.tenant_id as user_tenant_id, u.must_change_password, u.token_version,
            u.phone, u.phone_verified, u.otp_last_sent_at, u.totp_enabled,
            t.id as tenant_row_id, t.name as tenant_name, t.subdomain, t.status as tenant_status
     FROM tbl_users u
     LEFT JOIN tenants t ON u.tenant_id = t.id
     WHERE ${whereClause}`,
    params
  );
  return result.rows[0] || null;
};

// ============================================
// PHONE VERIFICATION (for login 2FA)
// ============================================
router.post('/phone/send-otp', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  const phone = normalizePhone(req.body?.phone);
  if (!phone) return res.status(400).json({ error: 'A valid phone number is required' });
  try {
    const u = await db.query(`SELECT otp_last_sent_at FROM tbl_users WHERE userid = $1`, [userId]);
    if (u.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const lastSent = u.rows[0].otp_last_sent_at ? new Date(u.rows[0].otp_last_sent_at).getTime() : 0;
    if (Date.now() - lastSent < OTP_RESEND_MS) {
      return res.status(429).json({ error: 'Please wait before requesting another verification code' });
    }
    const otp = generateOtp();
    const otpHash = await hashOtp(otp);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await db.query(
      `UPDATE tbl_users SET phone = $1, phone_verified = false, otp_hash = $2, otp_expires_at = $3, otp_attempts = 0, otp_last_sent_at = NOW() WHERE userid = $4`,
      [phone, otpHash, expiresAt, userId]
    );
    try {
      await sendSmsOtp(phone, otp);
    } catch (e) {
      if (e.code === 'SMS_NOT_CONFIGURED') return res.status(503).json({ error: 'SMS verification is not configured. Set INFOBIP_API_KEY and INFOBIP_BASE_URL (or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).' });
      return res.status(502).json({ error: 'Failed to send verification code' });
    }
    res.json({ message: 'Verification code sent', phone: phone.replace(/(\+\d{2})\d+(?=\d{2})/, '$1****') });
  } catch (err) {
    console.error('❌ Phone send OTP error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/phone/verify', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  const otp = String(req.body?.otp || '').trim();
  if (!otp) return res.status(400).json({ error: 'otp is required' });
  try {
    const r = await db.query(`SELECT phone, otp_hash, otp_expires_at, otp_attempts FROM tbl_users WHERE userid = $1`, [userId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = r.rows[0];
    if (!user.otp_hash || !user.otp_expires_at) return res.status(400).json({ error: 'No active verification code' });
    if (new Date(user.otp_expires_at).getTime() < Date.now()) {
      await db.query(`UPDATE tbl_users SET otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE userid = $1`, [userId]);
      return res.status(400).json({ error: 'Verification code expired' });
    }
    if (Number(user.otp_attempts || 0) >= OTP_MAX_ATTEMPTS) return res.status(429).json({ error: 'Too many invalid verification attempts' });
    const ok = await verifyOtp(otp, user.otp_hash);
    if (!ok) {
      await db.query(`UPDATE tbl_users SET otp_attempts = otp_attempts + 1 WHERE userid = $1`, [userId]);
      return res.status(401).json({ error: 'Invalid verification code' });
    }
    await db.query(`UPDATE tbl_users SET phone_verified = true, otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE userid = $1`, [userId]);
    res.json({ message: 'Phone number verified', phone: user.phone, phoneVerified: true });
  } catch (err) {
    console.error('❌ Phone verify error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================
// TOTP AUTHENTICATOR 2FA (no SMS provider required)
// ============================================
router.post('/totp/enroll', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  try {
    const r = await db.query(`SELECT username, email, totp_enabled FROM tbl_users WHERE userid = $1`, [userId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (r.rows[0].totp_enabled) return res.status(400).json({ error: 'Authenticator 2FA is already enabled' });
    const secret = generateTotpSecret();
    const account = r.rows[0].email || r.rows[0].username || `user-${userId}`;
    const otpauth = totpKeyUri(account, secret, 'SPMS');
    const qrDataUrl = await totpQrDataUrl(otpauth);
    await db.query(`UPDATE tbl_users SET totp_secret = $1, totp_enabled = false, totp_enrolled_at = NULL WHERE userid = $2`, [secret, userId]);
    res.json({ secret, otpauth, qrDataUrl });
  } catch (err) {
    console.error('❌ TOTP enroll error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/totp/verify-enroll', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  const code = String(req.body?.code || '').trim();
  if (!code) return res.status(400).json({ error: 'code is required' });
  try {
    const r = await db.query(`SELECT totp_secret, totp_enabled FROM tbl_users WHERE userid = $1`, [userId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (r.rows[0].totp_enabled) return res.status(400).json({ error: 'Authenticator 2FA is already enabled' });
    if (!r.rows[0].totp_secret) return res.status(400).json({ error: 'No TOTP enrollment in progress' });
    const ok = verifyTotp(code, r.rows[0].totp_secret);
    if (!ok) return res.status(401).json({ error: 'Invalid authenticator code' });
    await db.query(`UPDATE tbl_users SET totp_enabled = true, totp_enrolled_at = NOW() WHERE userid = $1`, [userId]);
    res.json({ message: 'Authenticator 2FA enabled', totpEnabled: true });
  } catch (err) {
    console.error('❌ TOTP verify-enroll error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/totp/disable', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  const password = String(req.body?.password || '');
  const code = String(req.body?.code || '').trim();
  if (!password || !code) return res.status(400).json({ error: 'password and code are required' });
  try {
    const r = await db.query(`SELECT password, totp_secret, totp_enabled FROM tbl_users WHERE userid = $1`, [userId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    if (!r.rows[0].totp_enabled) return res.status(400).json({ error: 'Authenticator 2FA is not enabled' });
    const passOk = r.rows[0].password && r.rows[0].password.startsWith('$2') && await bcrypt.compare(password, r.rows[0].password);
    if (!passOk) return res.status(401).json({ error: 'Invalid password' });
    const ok = verifyTotp(code, r.rows[0].totp_secret);
    if (!ok) return res.status(401).json({ error: 'Invalid authenticator code' });
    await db.query(`UPDATE tbl_users SET totp_enabled = false, totp_secret = NULL, totp_enrolled_at = NULL WHERE userid = $1`, [userId]);
    res.json({ message: 'Authenticator 2FA disabled', totpEnabled: false });
  } catch (err) {
    console.error('❌ TOTP disable error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================
// SELF-SERVICE PROFILE UPDATE
// ============================================
router.put('/profile', authenticate, async (req, res) => {
  const userId = req.user?.userId;
  const { fullname, name, email } = req.body;
  const targetName = fullname || name;
  try {
    const result = await db.query(
      `UPDATE tbl_users SET fullname = COALESCE($1, fullname), email = COALESCE($2, email) WHERE userid = $3 RETURNING userid, username, fullname, email, role, status`,
      [targetName, email, userId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'Profile updated successfully', user: result.rows[0] });
  } catch (err) {
    console.error('❌ Profile update error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================
// LOGIN
// ============================================
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const user = await findUserForLogin(
      'LOWER(u.username) = LOWER($1) OR LOWER(u.email) = LOWER($1)',
      [username]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const stateError = accountStateError(user);
    if (stateError) {
      return res.status(stateError.status).json({ error: stateError.error });
    }

    const isValidPassword = user.password && user.password.startsWith('$2') && await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const tokenVersion = Number(user.token_version || 1);

    if (user.totp_enabled) {
      const challengeToken = jwt.sign(
        { purpose: 'login_otp', method: 'totp', userId: user.userid, tokenVersion },
        JWT_SECRET,
        { expiresIn: '10m' }
      );
      return res.json({
        otpRequired: true,
        method: 'totp',
        challengeToken,
        expiresIn: 600,
      });
    }

    const normalizedPhone = normalizePhone(user.phone);
    if (user.phone_verified && normalizedPhone) {
      const lastSent = user.otp_last_sent_at ? new Date(user.otp_last_sent_at).getTime() : 0;
      if (Date.now() - lastSent < OTP_RESEND_MS) {
        return res.status(429).json({ error: 'Please wait before requesting another verification code' });
      }

      const otp = generateOtp();
      const otpHash = await hashOtp(otp);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);
      await db.query(
        `UPDATE tbl_users SET otp_hash = $1, otp_expires_at = $2, otp_attempts = 0, otp_last_sent_at = NOW() WHERE userid = $3`,
        [otpHash, expiresAt, user.userid]
      );

      try {
        await sendSmsOtp(normalizedPhone, otp);
      } catch (e) {
        console.error('❌ OTP send error:', e.message);
        if (e.code === 'SMS_NOT_CONFIGURED') {
          return res.status(503).json({ error: 'SMS verification is not configured. Set INFOBIP_API_KEY and INFOBIP_BASE_URL (or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).' });
        }
        return res.status(502).json({ error: 'Failed to send verification code' });
      }

      const challengeToken = jwt.sign(
        { purpose: 'login_otp', method: 'sms', userId: user.userid, tokenVersion },
        JWT_SECRET,
        { expiresIn: '10m' }
      );

      const maskedPhone = normalizedPhone.replace(/(\+\d{2})\d+(?=\d{2})/, '$1****');
      return res.json({
        otpRequired: true,
        method: 'sms',
        challengeToken,
        phone: maskedPhone,
        expiresIn: Math.floor(OTP_TTL_MS / 1000),
      });
    }

    const token = buildSessionToken(user);
    const userResponse = buildUserResponse(user, `${username}@example.com`);

    res.json({
      token,
      user: userResponse,
    });
  } catch (err) {
    console.error('❌ Login error:', err.message);
    res.status(500).json({ error: 'Database error' });
  }
});

// ============================================
// GOOGLE SIGN-IN (Google Identity Services)
// ============================================
// The frontend gets an Google ID token (credential) from the GIS button and
// posts it here. We verify it against Google's tokeninfo endpoint (signature,
// audience, expiry are all checked by Google), then map the verified email to
// an existing tbl_users account. No account is auto-created: a tenant admin
// must provision the user first, exactly like a password account.
router.post('/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential || typeof credential !== 'string') {
    return res.status(400).json({ error: 'Google credential is required' });
  }

  const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
  if (!GOOGLE_CLIENT_ID) {
    return res.status(503).json({
      error: 'google_login_not_configured',
      message: 'Google sign-in is not configured. Set GOOGLE_CLIENT_ID in the backend environment.',
    });
  }

  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Google sign-in failed. Please try again.' });
    }

    const idToken = await verifyRes.json();
    if (idToken.aud !== GOOGLE_CLIENT_ID) {
      return res.status(401).json({ error: 'Google sign-in failed. Invalid credentials.' });
    }
    const emailVerified = idToken.email_verified === true || idToken.email_verified === 'true';
    if (!emailVerified) {
      return res.status(403).json({ error: 'Google email address is not verified' });
    }

    const email = String(idToken.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(401).json({ error: 'Google account has no email address' });
    }

    const user = await findUserForLogin('LOWER(u.email) = $1', [email]);
    if (!user) {
      return res.status(401).json({
        error: 'no_account',
        message: `No SPMS account exists for ${email}. Ask your administrator to create one with this email.`,
      });
    }

    const stateError = accountStateError(user);
    if (stateError) {
      return res.status(stateError.status).json({ error: stateError.error });
    }

    const token = buildSessionToken(user);
    res.json({
      token,
      user: buildUserResponse(user, email),
    });
  } catch (err) {
    console.error('❌ Google login CRITICAL ERROR:', err.message);
    console.error('❌ Full stack trace:', err.stack);
    res.status(500).json({ 
      error: 'Google sign-in failed', 
      detail: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
});

// ============================================
// VERIFY LOGIN OTP (2FA)
// ============================================
router.post('/login/verify-otp', async (req, res) => {
  const { challengeToken, otp } = req.body;
  if (!challengeToken || !otp) {
    return res.status(400).json({ error: 'challengeToken and otp are required' });
  }

  try {
    let payload;
    try {
      payload = jwt.verify(challengeToken, JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired verification challenge' });
    }
    if (payload.purpose !== 'login_otp' || !payload.userId) {
      return res.status(401).json({ error: 'Invalid verification challenge' });
    }

    const result = await db.query(
      `SELECT u.userid, u.username, u.fullname, u.role, u.status, u.email,
              u.is_super_admin, u.tenant_id as user_tenant_id, u.must_change_password, u.token_version,
              u.phone, u.phone_verified, u.otp_hash, u.otp_expires_at, u.otp_attempts,
              u.totp_enabled, u.totp_secret,
              t.id as tenant_row_id, t.name as tenant_name, t.subdomain, t.status as tenant_status
       FROM tbl_users u
       LEFT JOIN tenants t ON u.tenant_id = t.id
       WHERE u.userid = $1`,
      [payload.userId]
    );
    if (result.rows.length === 0) return res.status(401).json({ error: 'Invalid verification challenge' });
    const user = result.rows[0];

    if (Number(user.token_version || 1) !== Number(payload.tokenVersion || 1)) {
      return res.status(401).json({ error: 'Invalid verification challenge' });
    }
    if (!isActiveStatus(user.status) || (user.user_tenant_id && !user.tenant_row_id) || !isTenantStatusValid(user)) {
      return res.status(403).json({ error: 'Account is not active' });
    }
    const method = payload.method || (user.totp_enabled ? 'totp' : 'sms');

    if (method === 'totp') {
      if (!user.totp_enabled || !user.totp_secret) {
        return res.status(400).json({ error: 'Authenticator 2FA is not enabled' });
      }
      const ok = verifyTotp(String(otp).trim(), user.totp_secret);
      if (!ok) return res.status(401).json({ error: 'Invalid authenticator code' });
    } else {
      if (!user.phone_verified || !user.otp_hash || !user.otp_expires_at) {
        return res.status(400).json({ error: 'No active verification code' });
      }
      if (new Date(user.otp_expires_at).getTime() < Date.now()) {
        await db.query(`UPDATE tbl_users SET otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE userid = $1`, [user.userid]);
        return res.status(400).json({ error: 'Verification code expired' });
      }
      if (Number(user.otp_attempts || 0) >= OTP_MAX_ATTEMPTS) {
        return res.status(429).json({ error: 'Too many invalid verification attempts' });
      }
      const ok = await verifyOtp(String(otp).trim(), user.otp_hash);
      if (!ok) {
        await db.query(`UPDATE tbl_users SET otp_attempts = otp_attempts + 1 WHERE userid = $1`, [user.userid]);
        return res.status(401).json({ error: 'Invalid verification code' });
      }
      await db.query(`UPDATE tbl_users SET otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE userid = $1`, [user.userid]);
    }

    const tokenVersion = Number(user.token_version || 1);
    const token = jwt.sign(
      {
        userId: user.userid,
        username: user.username,
        role: user.role || 'Admin',
        tenantId: user.is_super_admin ? null : user.user_tenant_id,
        isSuperAdmin: user.is_super_admin || false,
        tokenVersion,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const userResponse = {
      user_id: user.userid,
      username: user.username,
      email: user.email || `${user.username}@example.com`,
      role: user.role || 'Admin',
      role_name: user.role || 'Admin',
      status: user.status,
      fullname: user.fullname || user.username,
      isSuperAdmin: user.is_super_admin || false,
      mustChangePassword: user.must_change_password || false,
      totpEnabled: !!user.totp_enabled,
      phoneVerified: !!user.phone_verified,
    };
    if (user.is_super_admin) {
      userResponse.tenant = null;
      userResponse.accessLevel = 'all';
    } else if (user.user_tenant_id) {
      userResponse.tenant = { id: user.user_tenant_id, name: user.tenant_name, subdomain: user.subdomain };
      userResponse.accessLevel = 'tenant';
    }

    return res.json({ token, user: userResponse });
  } catch (err) {
    console.error('❌ OTP verify error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ============================================
// GET CURRENT USER
// ============================================
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = req.user;
    const r = await db.query(`SELECT totp_enabled, phone_verified FROM tbl_users WHERE userid = $1`, [user.userId]);
    const flags = r.rows[0] || {};
    res.json({
      user: {
        id: user.userId,
        username: user.username,
        fullname: user.fullname,
        role: user.role,
        isSuperAdmin: user.isSuperAdmin,
        tenantId: user.tenantId,
        tenantName: user.tenantName,
        totpEnabled: !!flags.totp_enabled,
        phoneVerified: !!flags.phone_verified,
      }
    });
  } catch (err) {
    console.error('❌ Me endpoint error:', err.message);
    res.status(500).json({ error: 'Failed to get user info' });
  }
});

// ============================================
// LOGOUT
// ============================================
router.post('/logout', (req, res) => {
  res.json({ message: 'Logged out successfully' });
});

// ============================================
// CLIENT SELF-REGISTRATION
// ============================================
router.post('/register-client', async (req, res) => {
  const {
    businessName,
    email,
    password,
    phone,
    address,
    subdomain
  } = req.body;

  if (!businessName || !email || !password || !subdomain) {
    return res.status(400).json({
      error: 'Business name, email, password, and subdomain are required'
    });
  }

  const subdomainRegex = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;
  const reservedSubdomains = ['admin', 'api', 'www', 'app', 'auth', 'dashboard', 'login', 'register', 'status', 'health', 'test', 'public', 'system'];
  if (!subdomainRegex.test(subdomain.toLowerCase()) || reservedSubdomains.includes(subdomain.toLowerCase())) {
    return res.status(400).json({ error: 'Invalid or reserved subdomain format' });
  }

  if (password.length < 8) {
    return res.status(400).json({
      error: 'Password must be at least 8 characters'
    });
  }

  const client = await db.connect();

  try {
    await client.query('BEGIN');

    // 1. Check subdomain
    const existingSubdomain = await client.query(
      'SELECT id FROM tenants WHERE subdomain = $1',
      [subdomain.toLowerCase()]
    );
    if (existingSubdomain.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Subdomain already taken. Please choose another.' });
    }

    // 2. Check email in tbl_users
    const existingEmail = await client.query(
      'SELECT userid FROM tbl_users WHERE email = $1',
      [email]
    );
    if (existingEmail.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Email already registered. Please use another email.' });
    }

    // 3. Create tenant
    const tenantResult = await client.query(
      `INSERT INTO tenants 
       (name, subdomain, status, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING id, name, subdomain`,
      [
        businessName,
        subdomain.toLowerCase(),
        'ACTIVE'
      ]
    );

    const tenant = tenantResult.rows[0];

    // 4. Create unique username
    let uniqueUsername = `${subdomain.toLowerCase()}_admin`;
    const userExist = await client.query('SELECT userid FROM tbl_users WHERE username = $1', [uniqueUsername]);
    if (userExist.rows.length > 0) {
      uniqueUsername = `${subdomain.toLowerCase()}_admin_${crypto.randomBytes(2).toString('hex')}`;
    }

    // 5. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 6. Create admin user with tenant_id
    const userResult = await client.query(
      `INSERT INTO tbl_users 
       (tenant_id, username, password, fullname, email, role, status, must_change_password, created_at)
       VALUES ($1, $2, $3, $4, $5, 'Admin', 'ACTIVE', FALSE, NOW())
       RETURNING userid, username, fullname, role`,
      [tenant.id, uniqueUsername, hashedPassword, businessName, email]
    );

    const user = userResult.rows[0];

    // 6.5 Insert store_settings
    await client.query(
      `INSERT INTO store_settings 
       (tenant_id, slug, store_name, phone, address, currency, exchange_rate, is_open, accepts_online_orders, delivery_enabled, pickup_enabled, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'USD', 4000, true, true, false, true, NOW(), NOW())
       ON CONFLICT (slug) DO NOTHING`,
      [tenant.id, subdomain.toLowerCase(), businessName, phone || null, address || null]
    );

    // 6.6 Insert default category "General"
    await client.query(
      `INSERT INTO tbl_categories (name, tenant_id, created_at) VALUES ('General', $1, NOW())`,
      [tenant.id]
    );

    await client.query('COMMIT');

    // 7. Generate JWT
    const token = jwt.sign(
      {
        userId: user.userid,
        username: user.username,
        role: user.role,
        tenantId: tenant.id,
        tenantName: tenant.name,
        isSuperAdmin: false,
        tokenVersion: 1,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        subdomain: tenant.subdomain
      },
      user: {
        id: user.userid,
        username: user.username,
        fullname: user.fullname,
        role: user.role
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Registration error:', error.message);
    res.status(500).json({
      error: 'Registration failed'
    });
  } finally {
    client.release();
  }
});

// ============================================
// CHANGE PASSWORD
// ============================================
router.post('/change-password', authenticate, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }

  try {
    const userRes = await db.query(
      'SELECT userid, username, password, role, tenant_id, is_super_admin, token_version FROM tbl_users WHERE userid = $1',
      [req.user.userId]
    );
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userRes.rows[0];

    // The old password is mandatory whenever the stored one is a bcrypt hash:
    // previously the whole check was skipped when oldPassword was omitted, so
    // any authenticated session could change its password without proving it
    // knew the current one. (A legacy non-bcrypt stored value cannot be
    // verified here and keeps the old behaviour.)
    if (user.password && user.password.startsWith('$2')) {
      if (typeof oldPassword !== 'string' || oldPassword.length === 0) {
        return res.status(400).json({ error: 'Old password is required' });
      }
      const isValid = await bcrypt.compare(oldPassword, user.password);
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid old password' });
      }
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    const nextTokenVersion = Number(user.token_version || 1) + 1;
    await db.query(
      'UPDATE tbl_users SET password = $1, must_change_password = FALSE, token_version = $2 WHERE userid = $3',
      [hashed, nextTokenVersion, user.userid]
    );

    const token = jwt.sign(
      {
        userId: user.userid,
        username: user.username,
        role: user.role || 'Admin',
        tenantId: user.is_super_admin ? null : user.tenant_id,
        isSuperAdmin: user.is_super_admin || false,
        tokenVersion: nextTokenVersion,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Password changed successfully',
      token
    });
  } catch (err) {
    console.error('❌ Change password error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;