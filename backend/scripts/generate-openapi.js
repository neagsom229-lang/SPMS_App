// backend/scripts/generate-openapi.js
// Writes docs/openapi.json from the app's live route inventory. Run with
// `npm run docs:openapi` after adding or changing an API route; the
// openapiSnapshot test then guards against drift.
const fs = require('fs');
const path = require('path');
const request = require('supertest');

// Generating docs only needs the route table, not a database connection.
process.env.SPMS_DB_MODE = process.env.SPMS_DB_MODE || 'test';
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = require('./_guard').testDatabaseUrl();
}
process.env.JWT_SECRET = process.env.JWT_SECRET || 'docs-only-jwt-secret-0123456789abcdef';
process.env.API_DOCS_SERVER_URL = process.env.API_DOCS_SERVER_URL || 'http://localhost:5000';
const app = require('../src/app');

const outFile = path.join(__dirname, '..', '..', 'docs', 'openapi.json');

(async () => {
  const res = await request(app).get('/api-docs.json');
  if (res.status !== 200) throw new Error(`docs endpoint returned ${res.status}`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(res.body, null, 2) + '\n');
  const count = Object.keys(res.body.paths).length;
  console.log(`wrote ${path.relative(path.join(__dirname, '..', '..'), outFile)} (${count} paths)`);
})().catch((err) => {
  console.error('OpenAPI generation failed:', err.message);
  process.exit(1);
});
