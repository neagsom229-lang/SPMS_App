// backend/tests/smsProvider.test.js
const { sendSms, sendSmsOtp, smsProvider } = require('../src/utils/smsOtp');

const ENV_KEYS = [
  'INFOBIP_API_KEY',
  'INFOBIP_BASE_URL',
  'INFOBIP_SENDER',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM_NUMBER',
  'NODE_ENV',
];

let savedEnv;
let originalFetch;

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.NODE_ENV = 'test';
  originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ messages: [{ messageId: 'msg-1', status: { groupName: 'PENDING' } }] }),
  });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  global.fetch = originalFetch;
});

describe('Infobip SMS provider', () => {
  beforeEach(() => {
    process.env.INFOBIP_API_KEY = 'test-api-key';
    process.env.INFOBIP_BASE_URL = 'https://example.api.infobip.com/';
    process.env.INFOBIP_SENDER = 'SPMS';
  });

  test('sends the OTP through the Infobip advanced SMS endpoint', async () => {
    const result = await sendSmsOtp('+85512345678', '123456');

    expect(result).toMatchObject({ sent: true, mocked: false, provider: 'infobip' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://example.api.infobip.com/sms/2/text/advanced');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('App test-api-key');
    expect(options.headers['Content-Type']).toBe('application/json');

    const payload = JSON.parse(options.body);
    expect(payload.messages).toHaveLength(1);
    expect(payload.messages[0].destinations).toEqual([{ to: '+85512345678' }]);
    expect(payload.messages[0].from).toBe('SPMS');
    expect(payload.messages[0].text).toContain('123456');
    expect(payload.messages[0].text).toContain('5 minutes');
  });

  test('omits the sender when INFOBIP_SENDER is unset so the account default applies', async () => {
    delete process.env.INFOBIP_SENDER;
    await sendSms('+85512345678', 'hello');

    const payload = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(payload.messages[0]).not.toHaveProperty('from');
  });

  test('turns a REJECTED message status into SMS_SEND_FAILED', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        messages: [{ status: { groupName: 'REJECTED', description: 'Sender not allowed' } }],
      }),
    });

    await expect(sendSms('+85512345678', 'hello')).rejects.toMatchObject({
      code: 'SMS_SEND_FAILED',
      detail: 'Sender not allowed',
    });
  });

  test('surfaces the provider error text when Infobip answers with an HTTP error', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({
        requestError: { serviceException: { text: 'Invalid login details' } },
      }),
    });

    await expect(sendSms('+85512345678', 'hello')).rejects.toMatchObject({
      code: 'SMS_SEND_FAILED',
      detail: 'Invalid login details',
    });
  });
});

describe('SMS provider selection', () => {
  test('falls back to Twilio when only Twilio is configured', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'ACtest';
    process.env.TWILIO_AUTH_TOKEN = 'token';
    process.env.TWILIO_FROM_NUMBER = '+15550000000';

    const result = await sendSms('+85512345678', 'hello');

    expect(result.provider).toBe('twilio');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json');
    const body = new URLSearchParams(options.body.toString());
    expect(body.get('To')).toBe('+85512345678');
    expect(body.get('From')).toBe('+15550000000');
  });

  test('prefers Infobip when both providers are configured', () => {
    process.env.INFOBIP_API_KEY = 'test-api-key';
    process.env.INFOBIP_BASE_URL = 'example.api.infobip.com';
    process.env.TWILIO_ACCOUNT_SID = 'ACtest';
    process.env.TWILIO_AUTH_TOKEN = 'token';
    process.env.TWILIO_FROM_NUMBER = '+15550000000';

    expect(smsProvider()).toBe('infobip');
  });

  test('reports SMS_NOT_CONFIGURED outside tests when no provider is set', async () => {
    process.env.NODE_ENV = 'production';

    await expect(sendSms('+85512345678', 'hello')).rejects.toMatchObject({
      code: 'SMS_NOT_CONFIGURED',
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('returns a mocked result inside tests when no provider is set', async () => {
    const result = await sendSms('+85512345678', 'hello');

    expect(result).toEqual({ sent: true, mocked: true, provider: null });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
