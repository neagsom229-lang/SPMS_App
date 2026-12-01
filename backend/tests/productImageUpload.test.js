const request = require('supertest');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const db = require('../src/config/postgres');

const runId = crypto.randomBytes(4).toString('hex');
const subdomain = `timg-${runId}`;

describe('Product image upload flow', () => {
  let token;
  let imageUrl;

  beforeAll(async () => {
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
    await request(app).post('/api/auth/register-client').send({
      businessName: 'Img Tenant', email: subdomain + '@test.com', password: 'Qa!123456', subdomain,
    });
    const login = await request(app).post('/api/auth/login').send({ username: subdomain + '_admin', password: 'Qa!123456' });
    token = login.body.token;
  });

  afterAll(async () => {
    if (imageUrl) {
      const fp = path.join(__dirname, '..', 'uploads', imageUrl.replace(/^\/uploads\//, ''));
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await db.query('DELETE FROM tenants WHERE subdomain = $1', [subdomain]);
  });

  test('POST /api/uploads/product-image requires auth', async () => {
    const res = await request(app).post('/api/uploads/product-image');
    expect(res.status).toBe(401);
  });

  test('authenticated user can upload product image, create and edit product with it', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC','base64');
    const up = await request(app).post('/api/uploads/product-image').set('Authorization', `Bearer ${token}`).attach('image', png, 'test.png');
    expect(up.status).toBe(201);
    expect(up.body.url).toMatch(/^\/uploads\/products\/.+\.webp$/);
    expect(up.body.thumbnailUrl).toMatch(/^\/uploads\/products\/.+-thumb\.webp$/);
    imageUrl = up.body.url;

    const created = await request(app).post('/api/products').set('Authorization', `Bearer ${token}`).send({
      NAME_EN: 'Photo Product', BARCODE: `IMG-${runId}`, SALEOUT_PRICE: 12.5, QTY_INSTOCK: 3, IMAGE_URL: imageUrl,
    });
    expect(created.status).toBe(201);
    expect(created.body.image_url).toBe(imageUrl);

    const edited = await request(app).put(`/api/products/${created.body.id}`).set('Authorization', `Bearer ${token}`).send({
      NAME_EN: 'Photo Product Edited', IMAGE_URL: imageUrl,
    });
    expect(edited.status).toBe(200);
    expect(edited.body.name).toBe('Photo Product Edited');
    expect(edited.body.image_url).toBe(imageUrl);

    const img = await request(app).get(imageUrl);
    expect(img.status).toBe(200);
    expect(String(img.headers['content-type'])).toContain('image/webp');
  });

  test('product supports multi-image gallery on create and update', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC','base64');
    const up1 = await request(app).post('/api/uploads/product-image').set('Authorization', `Bearer ${token}`).attach('image', png, 'a.png');
    const up2 = await request(app).post('/api/uploads/product-image').set('Authorization', `Bearer ${token}`).attach('image', png, 'b.png');
    expect(up1.status).toBe(201);
    expect(up2.status).toBe(201);
    const imgs = [
      { url: up1.body.url, thumbnailUrl: up1.body.thumbnailUrl },
      { url: up2.body.url, thumbnailUrl: up2.body.thumbnailUrl },
    ];
    const created = await request(app).post('/api/products').set('Authorization', `Bearer ${token}`).send({
      NAME_EN: 'Gallery Product', BARCODE: `GAL-${runId}`, SALEOUT_PRICE: 10, QTY_INSTOCK: 1, images: imgs,
    });
    expect(created.status).toBe(201);
    expect(created.body.image_url).toBe(imgs[0].url);
    expect(created.body.thumbnail_url).toBe(imgs[0].thumbnailUrl);
    const got = await request(app).get(`/api/products/${created.body.id}`).set('Authorization', `Bearer ${token}`);
    expect(got.status).toBe(200);
    expect(Array.isArray(got.body.images)).toBe(true);
    expect(got.body.images.length).toBe(2);
    const up3 = await request(app).post('/api/uploads/product-image').set('Authorization', `Bearer ${token}`).attach('image', png, 'c.png');
    const updated = await request(app).put(`/api/products/${created.body.id}`).set('Authorization', `Bearer ${token}`).send({
      images: [{ url: up3.body.url, thumbnailUrl: up3.body.thumbnailUrl }],
    });
    expect(updated.status).toBe(200);
    const got2 = await request(app).get(`/api/products/${created.body.id}`).set('Authorization', `Bearer ${token}`);
    expect(got2.body.images.length).toBe(1);
    expect(got2.body.image_url).toBe(up3.body.url);
    for (const u of [up1.body.url, up1.body.thumbnailUrl, up2.body.url, up2.body.thumbnailUrl, up3.body.url, up3.body.thumbnailUrl]) {
      if (u && u.startsWith('/uploads/')) {
        const fp = path.join(__dirname, '..', 'uploads', u.replace(/^\/uploads\//, ''));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
    }
  });
});
