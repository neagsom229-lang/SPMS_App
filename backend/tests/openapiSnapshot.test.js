// backend/tests/openapiSnapshot.test.js
const fs = require('fs');
const path = require('path');
const request = require('supertest');

process.env.API_DOCS_SERVER_URL = process.env.API_DOCS_SERVER_URL || 'http://localhost:5000';
const app = require('../src/app');

const snapshotPath = path.resolve(__dirname, '../../docs/openapi.json');

describe('OpenAPI snapshot', () => {
  test('committed docs/openapi.json matches the generated document', async () => {
    const res = await request(app).get('/api-docs.json');
    const committed = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

    expect(committed).toEqual(res.body);
  });
});
