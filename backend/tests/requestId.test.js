// backend/tests/requestId.test.js
const request = require('supertest');
const app = require('../src/app');

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('Request correlation IDs', () => {
  test('echoes a caller supplied request id', async () => {
    const res = await request(app).get('/health/live').set('x-request-id', 'trace-abc-123');

    expect(res.headers['x-request-id']).toBe('trace-abc-123');
  });

  test('generates a UUID when the caller supplies no id', async () => {
    const res = await request(app).get('/health/live');

    expect(res.headers['x-request-id']).toMatch(UUID_V4);
  });

  test('404 response body carries the same request id as its header', async () => {
    const res = await request(app).get('/api/definitely-not-a-route');

    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });
});
