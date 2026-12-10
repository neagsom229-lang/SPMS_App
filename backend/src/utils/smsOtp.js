const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_MS = 60 * 1000;
const SMS_TIMEOUT_MS = 10 * 1000;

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

// ===== PROVIDER CONFIG =====
// Infobip is the primary provider; Twilio stays as a fallback for existing
// deployments. Values come from environment variables only, never from code.
function infobipConfig() {
  const apiKey = String(process.env.INFOBIP_API_KEY || '').trim();
  const baseUrl = String(process.env.INFOBIP_BASE_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const sender = String(process.env.INFOBIP_SENDER || '').trim();
  if (!apiKey || !baseUrl) return null;
  return { apiKey, baseUrl, sender };
}

function twilioConfig() {
  const sid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const token = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const from = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  if (!sid || !token || !from) return null;
  return { sid, token, from };
}

function smsProvider() {
  if (infobipConfig()) return 'infobip';
  if (twilioConfig()) return 'twilio';
  return null;
}

function timeoutSignal() {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(SMS_TIMEOUT_MS)
    : undefined;
}

async function sendViaInfobip(config, phone, text) {
  // `from` is optional: when omitted Infobip uses the account's default sender.
  const message = { destinations: [{ to: phone }], text };
  if (config.sender) message.from = config.sender;

  const res = await fetch(`https://${config.baseUrl}/sms/2/text/advanced`, {
    method: 'POST',
    headers: {
      Authorization: `App ${config.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ messages: [message] }),
    signal: timeoutSignal(),
  });

  const raw = await res.text().catch(() => '');
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const err = new Error('Failed to send SMS OTP');
    err.code = 'SMS_SEND_FAILED';
    err.detail = (payload && payload.requestError && payload.requestError.serviceException
      ? payload.requestError.serviceException.text
      : raw).slice(0, 200);
    throw err;
  }

  const status = payload && payload.messages && payload.messages[0] && payload.messages[0].status;
  if (status && status.groupName === 'REJECTED') {
    const err = new Error('SMS was rejected by the provider');
    err.code = 'SMS_SEND_FAILED';
    err.detail = String(status.description || status.name || 'REJECTED').slice(0, 200);
    throw err;
  }

  return { sent: true, mocked: false, provider: 'infobip', messageId: payload && payload.messages && payload.messages[0] && payload.messages[0].messageId };
}

async function sendViaTwilio(config, phone, text) {
  const body = new URLSearchParams({ To: phone, From: config.from, Body: text });
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`;
  const auth = Buffer.from(`${config.sid}:${config.token}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
    signal: timeoutSignal(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error('Failed to send SMS OTP');
    err.code = 'SMS_SEND_FAILED';
    err.detail = text.slice(0, 200);
    throw err;
  }
  return { sent: true, mocked: false, provider: 'twilio' };
}

async function sendSms(phone, text) {
  const infobip = infobipConfig();
  if (infobip) return sendViaInfobip(infobip, phone, text);

  const twilio = twilioConfig();
  if (twilio) return sendViaTwilio(twilio, phone, text);

  if (process.env.NODE_ENV === 'test') {
    return { sent: true, mocked: true, provider: null };
  }
  const err = new Error('SMS provider is not configured');
  err.code = 'SMS_NOT_CONFIGURED';
  throw err;
}

async function sendSmsOtp(phone, code) {
  return sendSms(phone, `Your SPMS verification code is ${code}. It expires in 5 minutes.`);
}

module.exports = {
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  normalizePhone,
  generateOtp,
  hashOtp,
  verifyOtp,
  sendSms,
  sendSmsOtp,
  smsProvider,
};
