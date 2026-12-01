const { test, expect } = require('@playwright/test');
const { API_URL, API_ORIGIN } = require('../backend/scripts/e2e-ports');

const API = process.env.E2E_API_URL || API_URL;
const ORIGIN = process.env.E2E_API_ORIGIN || API_ORIGIN;
const ADMIN = { username: 'demo_admin', password: 'Demo1234!' };
const STAMP = Date.now();
const NAME = `E2E Image ${STAMP}`;
const BARCODE = `IMG-${STAMP}`;

function tinyPng() {
  return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC','base64');
}

async function authHeaders(page) {
  const state = await page.evaluate(() => ({
    token: localStorage.getItem('token'),
    tenant: JSON.parse(localStorage.getItem('tenant') || '{}'),
  }));
  const headers = { Authorization: `Bearer ${state.token}` };
  if (state.tenant.id) {
    headers['x-tenant-id'] = String(state.tenant.id);
    headers['x-tenant-subdomain'] = String(state.tenant.subdomain || '');
  }
  return headers;
}

test('registered seller can upload and edit product image through UI', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[name="username"]').fill(ADMIN.username);
  await page.locator('input[name="password"]').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  const welcome = page.getByRole('button', { name: 'Enter Control Center' });
  if (await welcome.isVisible().catch(() => false)) await welcome.click();

  await page.goto('/products');
  await expect(page.getByRole('heading', { name: /Products Inventory/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add Product' }).first().click();
  await page.locator('input[placeholder="Enter product name in English"]').fill(NAME);
  await page.locator('input[placeholder="Enter barcode"]').fill(BARCODE);
  await page.locator('form input[type="number"][required]').fill('19.99');
  await page.locator('div.group').filter({ hasText: 'Initial Stock' }).locator('input').fill('1');

  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({
    name: 'product.png', mimeType: 'image/png', buffer: tinyPng(),
  });
  await expect(page.getByText(/Image uploaded successfully/i)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('img[alt="Product preview"]')).toBeVisible();

  await page.getByRole('button', { name: 'Save Product' }).click();
  await expect(page.getByText(/Product created/i).first()).toBeVisible({ timeout: 15000 });

  const headers = await authHeaders(page);
  let product;
  await expect.poll(async () => {
    const res = await page.request.get(`${API}/products?limit=200&search=${encodeURIComponent(BARCODE)}`, { headers, maxRetries: 3 });
    if (!res.ok()) return '';
    const body = await res.json();
    product = (body.products || []).find(p => String(p.barcode) === BARCODE);
    return product?.image_url || '';
  }, { message: 'product has image_url', timeout: 15000 }).toContain('/uploads/products/');

  // reload and confirm image renders in UI
  await page.reload();
  await expect(page.getByRole('heading', { name: /Products Inventory/ })).toBeVisible();
  await page.locator('input[placeholder*="Search by name"]').fill(NAME);
  const mainName = String(product.image_url).split('/').pop();
  const thumbName = String(product.thumbnail_url || '').split('/').pop();
  const imgLocator = thumbName
    ? page.locator(`img[src*="${thumbName}"], img[src*="${mainName}"]`).first()
    : page.locator(`img[src*="${mainName}"]`).first();
  await expect(imgLocator).toBeVisible({ timeout: 15000 });

  const imgRes = await page.request.get(`${ORIGIN}${product.image_url}`, { maxRetries: 3 });
  expect(imgRes.status()).toBe(200);
  expect(String(imgRes.headers()['content-type'])).toContain('image/webp');
});