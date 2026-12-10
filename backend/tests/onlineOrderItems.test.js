// backend/tests/onlineOrderItems.test.js
const request = require('supertest');
const crypto = require('crypto');
const app = require('../src/app');
const db = require('../src/config/postgres');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `tsti-${runId}`;

describe('Online order list line items', () => {
  let token;
  let productId;

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    const reg = await request(app).post('/api/auth/register-client').send({
      businessName: 'Online Items Test',
      email: `${subdomain}@test.com`,
      password: 'Qa!123456',
      subdomain,
    });
    const login = await request(app).post('/api/auth/login').send({
      username: `${subdomain}_admin`,
      password: 'Qa!123456',
    });
    token = login.body.token || reg.body.token;

    const product = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Online Item ${runId}`, barcode: `OI-${runId}`, cost: 5, price: 20, stock: 20 });
    productId = product.body.id;
  });

  afterAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('GET /api/orders/online returns line items with product names', async () => {
    const checkout = await request(app).post(`/api/public/store/${subdomain}/orders`).send({
      customer_name: 'Online Buyer',
      customer_phone: '012345678',
      items: [{ product_id: productId, qty: 2 }],
      payment_method: 'KHQR',
      idempotency_key: crypto.randomUUID(),
    });
    expect(checkout.status).toBe(201);

    const res = await request(app)
      .get('/api/orders/online')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.orders[0].items).toEqual([
      expect.objectContaining({ qty: 2, product_name: `Online Item ${runId}` }),
    ]);
  });
});
