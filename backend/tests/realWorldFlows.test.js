// backend/tests/realWorldFlows.test.js
const request = require('supertest');
const crypto = require('crypto');
const app = require('../src/app');
const db = require('../src/config/postgres');
const publicRoutes = require('../src/routes/public');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `tstrw-${runId}`;

describe('Real-world selling flows', () => {
  let token;

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    const reg = await request(app).post('/api/auth/register-client').send({
      businessName: 'Real World Test',
      email: `${subdomain}@test.com`,
      password: 'Qa!123456',
      subdomain,
    });
    const login = await request(app).post('/api/auth/login').send({
      username: `${subdomain}_admin`,
      password: 'Qa!123456',
    });
    token = login.body.token || reg.body.token;
    await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Supplier ${runId}`, phone: '012345678' });
  });

  afterAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('public menu omits a deactivated product', async () => {
    const barcode = `RW-HIDDEN-${runId}`;
    const created = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Hidden ${runId}`, barcode, cost: 2, price: 9, stock: 5 });
    expect(created.status).toBe(201);

    await request(app)
      .delete(`/api/products/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);

    const menu = await request(app).get(`/api/public/store/${subdomain}/menu`);
    expect(menu.status).toBe(200);
    expect(JSON.stringify(menu.body)).not.toContain(barcode);
  });

  test('suppliers are available as a report type', async () => {
    const res = await request(app)
      .get('/api/reports/rows/suppliers')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ sup_name: `Supplier ${runId}` }),
    ]));
  });

  test('an expired pending order is cancelled and its stock restored', async () => {
    const created = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Expiring ${runId}`, barcode: `RW-EXP-${runId}`, cost: 2, price: 9, stock: 5 });
    const productId = created.body.id;

    const order = await request(app).post(`/api/public/store/${subdomain}/orders`).send({
      customer_name: 'Expiry Buyer',
      customer_phone: '012345679',
      items: [{ product_id: productId, qty: 2 }],
      payment_method: 'KHQR',
      idempotency_key: crypto.randomUUID(),
    });
    expect(order.status).toBe(201);

    await db.query(
      "UPDATE tbl_orders SET created_at = NOW() - INTERVAL '31 minutes' WHERE or_id = $1",
      [order.body.order_id]
    );
    await publicRoutes.expirePendingOrders(db);

    const status = await db.query('SELECT status FROM tbl_orders WHERE or_id = $1', [order.body.order_id]);
    const stock = await db.query('SELECT qtyavailable FROM tbl_stock WHERE productid = $1', [productId]);
    expect(status.rows[0].status).toBe('Cancelled');
    expect(Number(stock.rows[0].qtyavailable)).toBe(5);
  });
});
