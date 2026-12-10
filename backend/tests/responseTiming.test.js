// backend/tests/responseTiming.test.js
const request = require('supertest');
const app = require('../src/app');

const TIMING = /^\d+(\.\d+)?ms$/;

describe('Server timing header', () => {
  test('success responses expose X-Response-Time', async () => {
    const res = await request(app).get('/health/live');

    expect(res.headers['x-response-time']).toMatch(TIMING);
  });

  test('404 responses expose X-Response-Time', async () => {
    const res = await request(app).get('/api/not-a-real-route');

    expect(res.headers['x-response-time']).toMatch(TIMING);
  });
});
