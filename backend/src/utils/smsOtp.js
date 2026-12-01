const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_MS = 60 * 1000;

function normalizePhone(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const trimmed = phone.trim().replace(/[\s()-]/g, '');
  if (!/^\+?[1-9]\d{7,14}$/.test(trimmed)) return null;
  return trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

async function hashOtp(code) {
  return bcrypt.hash(code, 10);
}

async function verifyOtp(code, hash) {
  if (!code || !hash) return false;
  return bcrypt.compare(String(code), hash);
}

async function sendSmsOtp(phone, code) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const missing = !sid || !token || !from;

  if (missing) {
    if (process.env.NODE_ENV === 'test') {
      return { sent: true, mocked: true };
    }
    const err = new Error('SMS provider is not configured');
    err.code = 'SMS_NOT_CONFIGURED';
    throw err;
  }

  const body = new URLSearchParams({
    To: phone,
    From: from,
    Body: `Your SPMS verification code is ${code}. It expires in 5 minutes.`,
  });

  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error('Failed to send SMS OTP');
    err.code = 'SMS_SEND_FAILED';
    err.detail = text.slice(0, 200);
    throw err;
  }
  return { sent: true, mocked: false };
}

module.exports = {
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  normalizePhone,
  generateOtp,
  hashOtp,
  verifyOtp,
  sendSmsOtp,
};