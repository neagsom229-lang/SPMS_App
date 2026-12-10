// backend/tests/apiDocs.test.js
const request = require('supertest');
const app = require('../src/app');

const toOpenApiPath = (path) => path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');

describe('API reference', () => {
  test('GET /api-docs.json returns an OpenAPI 3 document', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    expect(res.body.info.title).toBe('SPMS API Reference');
  });

  test('OpenAPI paths cover every mounted backend route', async () => {
    const res = await request(app).get('/api-docs.json');

    const expected = [...new Set(app.mountedRoutes.map((r) => `${r.method} ${toOpenApiPath(r.path)}`))].sort();
    const actual = [...new Set(
      Object.entries(res.body.paths).flatMap(([path, ops]) =>
        Object.keys(ops).map((method) => `${method.toUpperCase()} ${path}`)
      )
    )].sort();

    expect(actual).toEqual(expected);
  });

  test('OpenAPI declares bearer auth and exempts public store routes', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.body.components.securitySchemes.bearerAuth).toEqual({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    expect(res.body.paths['/api/public/store/{slug}'].get.security).toEqual([]);
  });

  test('GET /api-docs returns a self-contained HTML viewer', async () => {
    const res = await request(app).get('/api-docs');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain('SPMS — API Reference');
  });
});
