// backend/tests/queryIndexes.test.js
const db = require('../src/config/postgres');

const REQUIRED_INDEXES = [
  'idx_stock_log_tenant_product_created',
  'idx_products_tenant_category_id',
  'idx_customers_tenant_phone',
  'idx_orders_tenant_status_created',
];

describe('Selling-flow query indexes', () => {
  test('the tenant-scoped hot-path indexes exist', async () => {
    const result = await db.query(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1::text[])",
      [REQUIRED_INDEXES]
    );
    const found = result.rows.map((row) => row.indexname).sort();

    expect(found).toEqual([...REQUIRED_INDEXES].sort());
  });
});
