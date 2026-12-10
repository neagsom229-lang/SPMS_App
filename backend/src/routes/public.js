const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
class BusinessError extends Error { constructor(status, message) { super(message); this.status = status; } }
const db = require('../config/postgres');
const crypto = require('crypto');
const { parsePaging } = require('../utils/paging');

const publicOrderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50, // Per-IP limit 30-60/15min on POST orders only
  message: { error: 'Too many requests from this IP address, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

function normalizePhone(phoneStr) {
  if (!phoneStr) return '';
  let digits = String(phoneStr).replace(/\D/g, '');
  if (digits.startsWith('855')) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

const phoneRateLimitMap = new Map();
function checkPhoneRateLimit(phone) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxPerPhone = 5; // Primary control per phone number
  let record = phoneRateLimitMap.get(phone);
  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + windowMs };
    phoneRateLimitMap.set(phone, record);
    return true;
  }
  if (record.count >= maxPerPhone) {
    return false;
  }
  record.count++;
  return true;
}

const ORDER_EXPIRY_MS = Number(process.env.ONLINE_ORDER_EXPIRY_MS || 30 * 60 * 1000);
const EXPIRY_SWEEP_MS = 60 * 1000;
let lastExpirySweep = 0;

async function expirePendingOrders(dbClient) {
  const client = dbClient || db;
  const res = await client.query(
    `SELECT or_id, tenant_id FROM tbl_orders
      WHERE status = 'Pending'
        AND created_at < NOW() - ($1::bigint * INTERVAL '1 millisecond')`,
    [ORDER_EXPIRY_MS]
  );
  for (const ord of res.rows) {
    // Conditional update prevents a double restore if two sweeps overlap.
    const changed = await client.query(
      `UPDATE tbl_orders SET status = 'Cancelled' WHERE or_id = $1 AND status = 'Pending'`,
      [ord.or_id]
    );
    if (!changed.rowCount) continue;
    const itemsRes = await client.query(
      `SELECT product_id, qty FROM tbl_order_items WHERE order_id = $1`,
      [ord.or_id]
    );
    for (const item of itemsRes.rows) {
      await client.query(
        `UPDATE tbl_stock SET qtyinstock = qtyinstock + $1, qtyavailable = qtyavailable + $1 WHERE productid = $2 AND tenant_id = $3`,
        [item.qty, item.product_id, ord.tenant_id]
      );
      await client.query(
        `INSERT INTO tbl_stock_log (tenant_id, product_id, change_qty, type, reference_id, notes) VALUES ($1, $2, $3, 'EXPIRE_ORDER', $4, $5)`,
        [ord.tenant_id, item.product_id, item.qty, ord.or_id, `Order expired and stock restored`]
      );
    }
  }
  return res.rows.length;
}
router.expirePendingOrders = expirePendingOrders;

// Storefront traffic drives the expiry sweep (throttled to once a minute), so
// abandoned pending orders cannot hold stock forever without a cron job.
async function sweepExpiredOrders() {
  const now = Date.now();
  if (now - lastExpirySweep < EXPIRY_SWEEP_MS) return 0;
  lastExpirySweep = now;
  try {
    return await expirePendingOrders(db);
  } catch (err) {
    console.error('❌ Pending order expiry sweep failed:', err.message);
    return 0;
  }
}
router.sweepExpiredOrders = sweepExpiredOrders;

// Helper to resolve store by slug
async function getStoreBySlug(client, slug) {
  const queryText = 'SELECT * FROM store_settings WHERE slug = $1';
  const res = await client.query(queryText, [slug]);
  if (res.rowCount === 0) return null;
  const store = res.rows[0];

  // Get tenant info
  const tenantRes = await client.query('SELECT * FROM tenants WHERE id = $1', [store.tenant_id]);
  const tenant = tenantRes.rows[0] || {};

  return { ...store, tenant_id: tenant.id, tenant_status: tenant.status };
}

// GET /api/public/store/:slug
router.get('/store/:slug', async (req, res) => {
  try {
    await sweepExpiredOrders();
    const { slug } = req.params;
    const store = await getStoreBySlug(db, slug);
    if (!store || !store.tenant_status || store.tenant_status.toLowerCase() !== 'active') {
      return res.status(404).json({ error: 'Store not found or inactive' });
    }

    // Exclude private metadata
    const { tenant_status, ...publicStore } = store;
    res.json({ success: true, store: publicStore });
  } catch (err) {
    console.error('❌ Get public store error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/public/store/:slug/categories
router.get('/store/:slug/categories', async (req, res) => {
  try {
    const { slug } = req.params;
    
    // 1. Resolve tenant_id from store_settings using slug
    const storeRes = await db.query('SELECT tenant_id FROM store_settings WHERE slug = $1', [slug]);
    if (storeRes.rowCount === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    const tenantId = storeRes.rows[0].tenant_id;

    // 2. Fetch categories from tbl_categories for that tenant_id
    const query = `
      SELECT c.id, c.name, '' as description, COUNT(p.id) as product_count
      FROM tbl_categories c
      LEFT JOIN tbl_products p ON p.category_id = c.id AND p.tenant_id = $1
      WHERE c.tenant_id = $1
      GROUP BY c.id, c.name
      ORDER BY c.name ASC
    `;
    const result = await db.query(query, [tenantId]);
    res.json({ success: true, categories: result.rows });
  } catch (err) {
    console.error('❌ Get public categories error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/public/store/:slug/menu
router.get('/store/:slug/menu', async (req, res) => {
  try {
    await sweepExpiredOrders();
    const { slug } = req.params;
    const { category, q, sort } = req.query;

    // 1. Resolve tenant_id from store_settings using slug
    const storeRes = await db.query('SELECT tenant_id FROM store_settings WHERE slug = $1', [slug]);
    if (storeRes.rowCount === 0) {
      return res.status(404).json({ error: 'Store not found' });
    }
    const tenantId = storeRes.rows[0].tenant_id;

    // 3. Fetch products from tbl_products for that tenant_id, and LEFT JOIN tbl_stock on tbl_stock.productid = tbl_products.id
    let query = `
      SELECT p.id, p.name, p.name_kh, p.price, p.image_url, p.description_en, p.description_kh,
             p.barcode, c.name as category_name,
             s.qtyavailable
      FROM tbl_products p
      LEFT JOIN tbl_categories c ON p.category_id = c.id
      LEFT JOIN tbl_stock s ON s.productid = p.id AND s.tenant_id = p.tenant_id
      WHERE p.tenant_id = $1 AND p.status = 'Active' AND p.is_published = true
    `;
    const params = [tenantId];
    let paramIdx = 2;

    if (category) {
      query += ` AND p.category_id = $${paramIdx++}`;
      params.push(category);
    }

    if (q) {
      query += ` AND (p.name ILIKE $${paramIdx} OR p.name_kh ILIKE $${paramIdx} OR p.barcode ILIKE $${paramIdx})`;
      params.push(`%${q}%`);
      paramIdx++;
    }

    // Sorting
    if (sort === 'price_asc') {
      query += ` ORDER BY p.price ASC`;
    } else if (sort === 'price_desc') {
      query += ` ORDER BY p.price DESC`;
    } else if (sort === 'name') {
      query += ` ORDER BY p.name ASC`;
    } else {
      query += ` ORDER BY p.id DESC`;
    }

    const { limit, offset } = parsePaging(req, { defaultLimit: 100 });
    query += ` LIMIT $${paramIdx++} OFFSET $${paramIdx++}`;
    params.push(limit, offset);

    const result = await db.query(query, params);

    // 4. Return products with stock_status ('in', 'low', 'out') based on tbl_stock.qtyavailable (default to 'out' if null)
    const products = result.rows.map(item => {
      const qty = item.qtyavailable !== null && item.qtyavailable !== undefined ? parseInt(item.qtyavailable, 10) : 0;
      let stock_status = 'out';
      if (qty > 5) {
        stock_status = 'in';
      } else if (qty > 0) {
        stock_status = 'low';
      } else {
        stock_status = 'out';
      }

      return {
        id: item.id,
        name: item.name,
        name_en: item.name,
        name_kh: item.name_kh,
        price: parseFloat(item.price || 0),
        image_url: item.image_url,
        description_en: item.description_en,
        description_kh: item.description_kh,
        category_name: item.category_name,
        barcode: item.barcode,
        stock_status,
        qtyavailable: qty
      };
    });

    // 5. Ensure response format matches { products: [...] }
    res.json({ success: true, products });
  } catch (err) {
    console.error('❌ Get public menu error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/public/store/:slug/orders -> Create Online Order
router.post('/store/:slug/orders', publicOrderLimiter, async (req, res) => {
  await sweepExpiredOrders();
  const client = await db.connect();
  try {
    const { slug } = req.params;
    const {
      customer_name,
      customer_phone: rawCustomerPhone,
      phone: rawPhone,
      delivery_type, // 'pickup' | 'delivery'
      delivery_address,
      notes,
      items, // [{ productid, product_id, qty, quantity }]
      idempotency_key,
      payment_method
    } = req.body;

    const customer_phone = rawCustomerPhone || rawPhone;

    if (!customer_name || !customer_phone || !items || !Array.isArray(items) || items.length === 0) {
      client.release();
      return res.status(400).json({ error: 'Missing required order fields or items' });
    }

    if (!idempotency_key) {
      client.release();
      return res.status(400).json({ error: 'Idempotency key is required' });
    }

    await client.query('BEGIN');

    // 1. Get store & tenant
    const storeRes = await client.query('SELECT * FROM store_settings WHERE slug = $1', [slug]);
    if (storeRes.rowCount === 0) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(404).json({ error: 'Store not found' });
    }
    const store = storeRes.rows[0];

    const normPhone = normalizePhone(customer_phone);

    if (!checkPhoneRateLimit(normPhone)) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(429).json({ error: 'Rate limit exceeded for this phone number (max 5 orders per 15 minutes)' });
    }

    // Cap pending unpaid orders per phone at 2
    const pendingRes = await client.query(
      `SELECT COUNT(*) FROM tbl_orders WHERE tenant_id = $1 AND status = 'Pending' AND (customer_phone = $2 OR customer_phone LIKE $3)`,
      [store.tenant_id, customer_phone, `%${normPhone}%`]
    );
    if (parseInt(pendingRes.rows[0].count, 10) >= 2) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(400).json({ error: 'Maximum pending unpaid orders (2) reached for this phone number.' });
    }

    if (items.length > 30) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(400).json({ error: 'Order cannot exceed 30 lines' });
    }

    for (const item of items) {
      const q = Number(item.qty || item.quantity);
      if (q > 50) {
        await client.query('ROLLBACK');
        client.release();
        return res.status(400).json({ error: 'Line item quantity cannot exceed 50' });
      }
    }

    if (!store.is_open || !store.accepts_online_orders) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(400).json({ error: 'Store is currently closed for online orders' });
    }
    const reqDeliveryType = (delivery_type || 'pickup').toLowerCase();
    if (reqDeliveryType === 'pickup' && store.pickup_enabled === false) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(400).json({ error: 'In-store pickup is currently disabled for this store' });
    }
    if (reqDeliveryType === 'delivery' && store.delivery_enabled === false) {
      await client.query('ROLLBACK');
      client.release();
      return res.status(400).json({ error: 'Delivery is currently disabled for this store' });
    }

    // 2. Check Idempotency Key (tenant-scoped)
    const existingOrder = await client.query(
      'SELECT or_id, order_no, tracking_code FROM tbl_orders WHERE tenant_id = $1 AND idempotency_key = $2',
      [store.tenant_id, idempotency_key]
    );
    if (existingOrder.rowCount > 0) {
      await client.query('COMMIT');
      client.release();
      const ord = existingOrder.rows[0];
      return res.status(200).json({
        success: true,
        message: 'Order already processed (idempotent)',
        order_no: ord.order_no,
        tracking_code: ord.tracking_code,
        order_id: ord.or_id
      });
    }

    // Aggregate cart lines by product_id
    const aggregatedMap = new Map();
    for (const item of items) {
      const prodId = Number(item.productid || item.product_id);
      const orderQty = Number(item.qty || item.quantity);
      if (!prodId || isNaN(prodId) || !Number.isInteger(orderQty) || orderQty <= 0 || orderQty > 100000) {
        throw new BusinessError(400, `Invalid product ID or quantity`);
      }
      aggregatedMap.set(prodId, (aggregatedMap.get(prodId) || 0) + orderQty);
    }

    // Sort product IDs ascending to avoid deadlocks
    const sortedProductIds = Array.from(aggregatedMap.keys()).sort((a, b) => a - b);

    // 3. Re-read prices & validate stock with SELECT ... FOR UPDATE on sorted product IDs
    let totalAmount = 0;
    const orderItemsParsed = [];

    for (const prodId of sortedProductIds) {
      const orderQty = aggregatedMap.get(prodId);

      // Lock product & stock row
      const prodRes = await client.query(
        `SELECT id, price, cost, name FROM tbl_products WHERE id = $1 AND tenant_id = $2 AND is_published = true AND COALESCE(LOWER(status), 'active') = 'active'`,
        [prodId, store.tenant_id]
      );
      if (prodRes.rowCount === 0) {
        throw new BusinessError(404, `Product ID ${prodId} not found or unavailable`);
      }
      const prod = prodRes.rows[0];

      const stockRes = await client.query(
        'SELECT qtyavailable FROM tbl_stock WHERE productid = $1 AND tenant_id = $2 FOR UPDATE',
        [prodId, store.tenant_id]
      );
      if (stockRes.rowCount === 0) {
        throw new Error(`Stock record not found for product: ${prod.name}`);
      }
      const currentStock = parseInt(stockRes.rows[0].qtyavailable, 10);

      if (currentStock < orderQty) {
        await client.query('ROLLBACK');
        client.release();
        return res.status(400).json({
          error: `Insufficient stock for ${prod.name}`,
          product_id: prodId,
          product_name: prod.name,
          requested: orderQty,
          available: currentStock
        });
      }

      const price = parseFloat(prod.price);
      const buyPrice = parseFloat(prod.cost || 0);
      const subtotal = price * orderQty;
      totalAmount += subtotal;

      orderItemsParsed.push({
        product_id: prodId,
        qty: orderQty,
        price,
        buy_price: buyPrice,
        subtotal
      });
    }

    // Add tax if applicable
    const taxRate = parseFloat(store.tax_rate || 0);
    const taxAmount = (totalAmount * taxRate) / 100;
    const finalTotal = totalAmount + taxAmount;

    // Generate Order Number & Tracking Code using per-tenant sequence
    async function getNextOrderNoLocal(client, tenantId, prefix = 'ONLINE') {
      await client.query(
        `INSERT INTO tenant_order_counters (tenant_id, last_seq) VALUES ($1, 0) ON CONFLICT (tenant_id) DO NOTHING`,
        [tenantId]
      );
      const res = await client.query(
        `UPDATE tenant_order_counters SET last_seq = last_seq + 1 WHERE tenant_id = $1 RETURNING last_seq`,
        [tenantId]
      );
      const seq = res.rows[0].last_seq;
      return `${prefix}-${String(seq).padStart(5, '0')}`;
    }

    const orderNo = await getNextOrderNoLocal(client, store.tenant_id, 'ONLINE');
    const trackingCode = crypto.randomBytes(12).toString('hex');

    // 4. Insert Order
    const insertOrderRes = await client.query(
      `INSERT INTO tbl_orders 
       (tenant_id, order_no, total, discount, status, payment_method, source, customer_name, customer_phone, delivery_type, delivery_address, notes, tracking_code, idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW()) RETURNING or_id`,
      [
        store.tenant_id,
        orderNo,
        finalTotal,
        0, // discount
        'Pending',
        payment_method || 'Cash',
        'ONLINE',
        customer_name,
        customer_phone,
        delivery_type || 'pickup',
        delivery_address || '',
        notes || '',
        trackingCode,
        idempotency_key
      ]
    );
    const orderId = insertOrderRes.rows[0].or_id;

    // 5. Insert Order Items and Atomic Stock Decrement & Write Stock Log
    for (const item of orderItemsParsed) {
      await client.query(
        `INSERT INTO tbl_order_items (order_id, product_id, qty, unit_price, buy_price, subtotal, tenant_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orderId, item.product_id, item.qty, item.price, item.buy_price, item.subtotal, store.tenant_id]
      );

      const updateStockRes = await client.query(
        `UPDATE tbl_stock 
         SET qtyinstock = qtyinstock - $1, 
             qtyavailable = qtyavailable - $1 
         WHERE productid = $2 AND tenant_id = $3 AND qtyavailable >= $1
         RETURNING qtyavailable`,
        [item.qty, item.product_id, store.tenant_id]
      );

      if (updateStockRes.rowCount === 0) {
        await client.query('ROLLBACK');
        client.release();
        return res.status(409).json({ error: `Insufficient stock during atomic update for product ID ${item.product_id}` });
      }

      await client.query(
        `INSERT INTO tbl_stock_log (tenant_id, product_id, change_qty, type, reference_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [store.tenant_id, item.product_id, -item.qty, 'ONLINE_ORDER', orderId, `Online order #${orderNo}`]
      );
    }

    await client.query('COMMIT');
    client.release();

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order_no: orderNo,
      tracking_code: trackingCode,
      order_id: orderId,
      total: finalTotal
    });
  } catch (err) {
    await client.query('ROLLBACK');
    client.release();
    console.error('❌ Create online order error:', err.message);
    const status = err.status || 500;
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : (err.message || 'Request failed') });
  }
});

// GET /api/public/orders/:trackingCode -> Customer Order Status
router.get('/orders/:trackingCode', async (req, res) => {
  try {
    const { trackingCode } = req.params;
    const orderRes = await db.query(
      `SELECT o.or_id, o.order_no, o.status, o.payment_method, o.total, o.source,
              o.customer_name, o.delivery_type, o.delivery_address, o.created_at,
              s.store_name, s.phone as store_phone
       FROM tbl_orders o
       JOIN store_settings s ON s.tenant_id = o.tenant_id
       WHERE o.tracking_code = $1`,
      [trackingCode]
    );

    if (orderRes.rowCount === 0) {
      return res.status(404).json({ error: 'Order not found with tracking code' });
    }

    const order = orderRes.rows[0];

    const detailsRes = await db.query(
      `SELECT d.qty, d.unit_price as price, d.subtotal, p.name as name_en, p.name_kh
       FROM tbl_order_items d
       JOIN tbl_products p ON p.id = d.product_id
       WHERE d.order_id = $1`,
      [order.or_id]
    );

    res.json({
      success: true,
      order: {
        order_no: order.order_no,
        status: order.status,
        payment_status: order.status,
        total: parseFloat(order.total),
        source: order.source,
        customer_name: order.customer_name,
        delivery_type: order.delivery_type,
        delivery_address: order.delivery_address,
        order_date: order.created_at,
        store_name: order.store_name,
        store_phone: order.store_phone,
        items: detailsRes.rows
      }
    });
  } catch (err) {
    console.error('❌ Get order status error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
