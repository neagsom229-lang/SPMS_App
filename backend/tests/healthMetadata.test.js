// backend/tests/healthMetadata.test.js
const request = require('supertest');
const app = require('../src/app');

describe('Liveness metadata', () => {
  test('GET /health/live reports process runtime metadata', async () => {
    const res = await request(app).get('/health/live');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('live');
    expect(res.body.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(res.body.node).toMatch(/^v\d+\./);
    expect(res.body.pid).toBeGreaterThan(0);
  });
});
