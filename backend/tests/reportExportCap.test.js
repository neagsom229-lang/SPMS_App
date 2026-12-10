// backend/tests/reportExportCap.test.js
const { capRows } = require('../src/routes/reports');

describe('Report export row cap', () => {
  test('caps an oversized result at 10000 rows and flags truncation', () => {
    const rows = Array.from({ length: 10001 }, (_, i) => ({ id: i }));

    const result = capRows(rows);

    expect(result.rows).toHaveLength(10000);
    expect(result.truncated).toBe(true);
  });

  test('does not flag truncation when the result fits under the cap', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: i }));

    const result = capRows(rows);

    expect(result.rows).toHaveLength(10);
    expect(result.truncated).toBe(false);
  });
});
