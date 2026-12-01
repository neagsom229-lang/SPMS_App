// backend/src/routes/products.js
const express = require('express');
const pool = require('../config/postgres');
const { authenticate, getScope } = require('../middleware/auth');
const { clearTenantCache } = require('../middleware/cache');
const { parsePaging } = require('../utils/paging');
const { isViewerRole, isAdminRole } = require('../middleware/rolePolicy');

const router = express.Router();

const SORT_COLUMNS = {
  NAME_EN: 'p.name',
  SALEOUT_PRICE: 'p.price',
  QtyInStock: 'COALESCE(st.qtyinstock, 0)',
  BARCODE: 'p.barcode',
};

function productWhere(scope, req) {
  const { search, q, category, status, lowStock } = req.query;
  const searchTerm = search || q;
  let whereClause = ' WHERE 1=1';
  const params = [];
  let paramIndex = 1;

  if (!scope.isSuperAdmin || scope.tenantId) {
    whereClause += ` AND p.tenant_id = $${paramIndex}`;
    params.push(scope.tenantId);
    paramIndex++;
  }
  if (searchTerm) {
    whereClause += ` AND (p.name ILIKE $${paramIndex} OR p.name_kh ILIKE $${paramIndex} OR p.barcode ILIKE $${paramIndex})`;
    params.push(`%${searchTerm}%`);
    paramIndex++;
  }
  if (category) {
    whereClause += ` AND p.category_id = $${paramIndex}`;
    params.push(category);
    paramIndex++;
  }
  if (status) {
    whereClause += ` AND p.status = $${paramIndex}`;
    params.push(status);
    paramIndex++;
  }
  if (String(lowStock).toLowerCase() === 'true') {
    whereClause += ' AND COALESCE(st.qtyavailable, 0) <= COALESCE(p.qty_alert, 0)';
  }
  return { whereClause, params, paramIndex };
}

// Tenant-wide aggregate for stat cards (never derived from one page).
router.get('/stats', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;
  if (isViewerRole(req.user)) {
    return res.status(403).json({ error: 'Viewers cannot read product statistics' });
  }
  const { whereClause, params } = productWhere(scope, req);
  try {
    const r = await pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE LOWER(p.status) = 'active')::int AS active,
              COUNT(*) FILTER (WHERE COALESCE(st.qtyavailable,0) <= COALESCE(p.qty_alert,0))::int AS "lowStock",
              COALESCE(SUM(COALESCE(st.qtyavailable,0) * COALESCE(p.price,0)), 0)::float AS "totalValue"
       FROM tbl_products p
       LEFT JOIN tbl_stock st ON st.productid = p.id AND st.tenant_id = p.tenant_id
       ${whereClause}`,
      params
    );
    const stats = r.rows[0];
    if (!isAdminRole(req.user)) delete stats.totalValue;
    res.json(stats);
  } catch (error) {
    console.error('Get product stats error:', error.message);
    res.status(500).json({ error: 'Failed to fetch product stats' });
  }
});

// ===== GET ALL PRODUCTS =====
router.get('/', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;
  const { page, limit, offset } = parsePaging(req, { defaultLimit: 20 });
  const { whereClause, params, paramIndex } = productWhere(scope, req);
  const sortColumn = Object.prototype.hasOwnProperty.call(SORT_COLUMNS, req.query.sort)
    ? SORT_COLUMNS[req.query.sort]
    : null;
  const sortDirection = sortColumn && String(req.query.order || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const orderBy = sortColumn ? `${sortColumn} ${sortDirection}, p.id DESC` : 'p.id DESC';

  try {
    // Direct count query
    const countQuery = `
      SELECT COUNT(*) as total 
      FROM tbl_products p 
      LEFT JOIN tbl_categories c ON c.id = p.category_id AND c.tenant_id = p.tenant_id
      LEFT JOIN tbl_suppliers s ON s.id = p.supplier_id AND s.tenant_id = p.tenant_id
      ${whereClause}
    `;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0]?.total || 0, 10);

    const query = `
      SELECT p.*, 
             p.name as name_en,
             p.price as saleout_price,
             c.name as category_en, 
             c.name as category_name, 
             s.sup_name as supplier_name,
             COALESCE(st.qtyavailable, 0) as qtyavailable
      FROM tbl_products p
      LEFT JOIN tbl_categories c ON c.id = p.category_id AND c.tenant_id = p.tenant_id
      LEFT JOIN tbl_suppliers s ON s.id = p.supplier_id AND s.tenant_id = p.tenant_id
      LEFT JOIN tbl_stock st ON st.productid = p.id AND st.tenant_id = p.tenant_id
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    res.json({
      products: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get products error:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// ===== GET PRODUCT BY ID =====
router.get('/:id', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;

  try {
    let query = `
      SELECT p.*, 
             p.name as name_en,
             p.price as saleout_price,
             c.name as category_en, 
             c.name as category_name, 
             s.sup_name as supplier_name,
             COALESCE(st.qtyavailable, 0) as qtyavailable
      FROM tbl_products p
      LEFT JOIN tbl_categories c ON c.id = p.category_id AND c.tenant_id = p.tenant_id
      LEFT JOIN tbl_suppliers s ON s.id = p.supplier_id AND s.tenant_id = p.tenant_id
      LEFT JOIN tbl_stock st ON st.productid = p.id AND st.tenant_id = p.tenant_id
      WHERE p.id = $1
    `;
    const params = [req.params.id];

    if (!scope.isSuperAdmin || scope.tenantId) {
      query += ` AND p.tenant_id = $2`;
      params.push(scope.tenantId);
    }

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = result.rows[0];
    try {
      const imgs = await pool.query(
        'SELECT id, url, thumbnail_url, sort_order, width, height, size, mimetype FROM tbl_product_images WHERE product_id = $1 AND tenant_id = $2 ORDER BY sort_order ASC, id ASC',
        [req.params.id, scope.tenantId || product.tenant_id]
      );
      product.images = imgs.rows;
    } catch (_) {
      product.images = [];
    }
    res.json(product);
  } catch (error) {
    console.error('❌ Get product error:', error);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

// ===== CREATE PRODUCT =====
router.post('/', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;

  const tenantId = scope.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant ID is required for creation' });
  }

  const b = req.body || {};
  // The client posts upper-case keys (NAME_EN, SALEOUT_PRICE, ...); accept both.
  const body = Object.create(null);
  for (const [key, value] of Object.entries(b)) body[key.toLowerCase()] = value;
  const pick = (...keys) => {
    for (const k of keys) {
      const value = body[String(k).toLowerCase()];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  };

  const name = String(pick('name', 'name_en') || '').trim();
  const nameKh = pick('name_kh') ? String(pick('name_kh')).trim() : null;
  const barcodeRaw = pick('barcode', 'product_id');
  const barcode = barcodeRaw !== undefined ? String(barcodeRaw).trim() : null;
  const brand = pick('brand') ? String(pick('brand')).trim().slice(0, 100) : null;
  const model = pick('model') ? String(pick('model')).trim().slice(0, 100) : null;
  const price = Number(pick('price', 'saleout_price'));
  const costRaw = pick('cost', 'buyin_price');
  const cost = costRaw === undefined ? 0 : Number(costRaw);
  const stockRaw = pick('stock', 'qty_instock');
  const initialQty = stockRaw === undefined ? 0 : Number(stockRaw);
  const alertRaw = pick('qty_alert');
  const qtyAlert = alertRaw === undefined ? 5 : Number(alertRaw);
  const categoryId = pick('category_id') !== undefined ? Number(pick('category_id')) : null;
  const supplierId = pick('supplier_id') !== undefined ? Number(pick('supplier_id')) : null;
  const status = String(pick('status') || 'Active').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';
  const isPublishedRaw = pick('is_published');
  const isPublished = isPublishedRaw === undefined ? true : (isPublishedRaw === true || isPublishedRaw === 'true' || isPublishedRaw === 1 || isPublishedRaw === '1');
  const descEn = pick('description_en') ? String(pick('description_en')).slice(0, 2000) : null;
  const descKh = pick('description_kh') ? String(pick('description_kh')).slice(0, 2000) : null;
  const rawImages = Array.isArray(b.images) ? b.images : (Array.isArray(b.IMAGES) ? b.IMAGES : null);
  const images = rawImages ? rawImages.slice(0, 10).map((img, i) => ({
    url: String(img?.url || img?.image_url || '').slice(0, 2000),
    thumbnailUrl: String(img?.thumbnailUrl || img?.thumbnail_url || '').slice(0, 2000) || null,
    sortOrder: Number.isInteger(Number(img?.sortOrder ?? img?.sort_order)) ? Number(img?.sortOrder ?? img?.sort_order) : i,
  })).filter(img => img.url) : null;
  let imageUrl = pick('image_url') ? String(pick('image_url')).slice(0, 2000) : null;
  let thumbnailUrl = pick('thumbnail_url') ? String(pick('thumbnail_url')).slice(0, 2000) : null;
  if (images && images.length > 0) {
    imageUrl = images[0].url;
    thumbnailUrl = images[0].thumbnailUrl || thumbnailUrl;
  }

  if (!name || name.length > 200) {
    return res.status(400).json({ error: 'Product name is required (max 200 characters)' });
  }
  if (!Number.isFinite(price) || price < 0 || price > 10000000) {
    return res.status(400).json({ error: 'A valid sale price is required' });
  }
  if (!Number.isFinite(cost) || cost < 0 || cost > 10000000) {
    return res.status(400).json({ error: 'Cost must be a number of 0 or more' });
  }
  if (!Number.isInteger(initialQty) || initialQty < 0 || initialQty > 1000000) {
    return res.status(400).json({ error: 'Stock must be a whole number between 0 and 1,000,000' });
  }
  if (!Number.isInteger(qtyAlert) || qtyAlert < 0) {
    return res.status(400).json({ error: 'Alert level must be a whole number of 0 or more' });
  }
  if (categoryId !== null && !Number.isInteger(categoryId)) {
    return res.status(400).json({ error: 'category_id must be a number' });
  }
  if (supplierId !== null && !Number.isInteger(supplierId)) {
    return res.status(400).json({ error: 'supplier_id must be a number' });
  }

  try {
    if (categoryId !== null) {
      const c = await pool.query('SELECT 1 FROM tbl_categories WHERE id = $1 AND tenant_id = $2', [categoryId, tenantId]);
      if (c.rowCount === 0) return res.status(400).json({ error: 'Category not found' });
    }
    if (supplierId !== null) {
      const s = await pool.query('SELECT 1 FROM tbl_suppliers WHERE id = $1 AND tenant_id = $2', [supplierId, tenantId]);
      if (s.rowCount === 0) return res.status(400).json({ error: 'Supplier not found' });
    }
    if (barcode) {
      const d = await pool.query('SELECT 1 FROM tbl_products WHERE tenant_id = $1 AND LOWER(barcode) = LOWER($2)', [tenantId, barcode]);
      if (d.rowCount > 0) return res.status(409).json({ error: 'A product with this barcode already exists' });
    }
  } catch (checkErr) {
    console.error('Create product check error:', checkErr.message);
    return res.status(500).json({ error: 'Failed to create product' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const productResult = await client.query(
      'INSERT INTO tbl_products (tenant_id, barcode, name, name_kh, brand, model, category_id, supplier_id, price, cost, stock, qty_alert, status, is_published, description_en, description_kh, image_url, thumbnail_url, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW()) RETURNING *',
      [tenantId, barcode, name, nameKh, brand, model, categoryId, supplierId, price, cost, initialQty, qtyAlert, status, isPublished, descEn, descKh, imageUrl, thumbnailUrl]
    );
    const product = productResult.rows[0];

    await client.query(
      'INSERT INTO tbl_stock (productid, qtyinstock, qtyavailable, tenant_id) VALUES ($1, $2, $3, $4)',
      [product.id, initialQty, initialQty, tenantId]
    );

    if (initialQty > 0) {
      const who = req.user && (req.user.userId || req.user.id);
      await client.query(
        'INSERT INTO tbl_stock_log (tenant_id, product_id, change_qty, type, reference_id, notes) VALUES ($1, $2, $3, $4, $5, $6)',
        [tenantId, product.id, initialQty, 'RESTOCK', null, 'Initial stock' + (who ? ' (user ' + who + ')' : '')]
      );
    }

    if (images && images.length > 0) {
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        await client.query(
          'INSERT INTO tbl_product_images (tenant_id, product_id, url, thumbnail_url, sort_order) VALUES ($1, $2, $3, $4, $5)',
          [tenantId, product.id, img.url, img.thumbnailUrl, i]
        );
      }
    }

    await client.query('COMMIT');
    clearTenantCache(tenantId);

    product.name_en = product.name;
    if (images && images.length > 0) product.images = images.map((img, i) => ({ ...img, sortOrder: i }));
    product.saleout_price = product.price;
    product.qty_instock = initialQty;
    product.stock = initialQty;
    res.status(201).json(product);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Create product error:', error.message);
    if (error.code === '23505') return res.status(409).json({ error: 'A product with this barcode already exists' });
    if (error.code === '23503') return res.status(400).json({ error: 'Invalid category or supplier' });
    res.status(500).json({ error: 'Failed to create product' });
  } finally {
    client.release();
  }
});

// ===== UPDATE PRODUCT =====
router.put('/:id', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;

  const tenantId = scope.tenantId;

  try {
    let checkQuery = 'SELECT * FROM tbl_products WHERE id = $1';
    const checkParams = [req.params.id];

    if (!scope.isSuperAdmin && tenantId) {
      checkQuery += ' AND tenant_id = $2';
      checkParams.push(tenantId);
    }

    const existing = await pool.query(checkQuery, checkParams);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const fieldMapping = {
      barcode: 'barcode',
      name: 'name',
      name_en: 'name',
      name_kh: 'name_kh',
      brand: 'brand',
      model: 'model',
      category_id: 'category_id',
      supplier_id: 'supplier_id',
      price: 'price',
      saleout_price: 'price',
      cost: 'cost',
      buyin_price: 'cost',
      image_url: 'image_url',
      thumbnail_url: 'thumbnail_url',
      description_en: 'description_en',
      description_kh: 'description_kh',
      is_published: 'is_published',
      qty_alert: 'qty_alert',
      status: 'status'
    };

    const updates = [];
    const values = [];
    let paramIndex = 1;

    const body = Object.create(null);
    for (const [key, value] of Object.entries(req.body || {})) body[key.toLowerCase()] = value;
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : (Array.isArray(req.body?.IMAGES) ? req.body.IMAGES : null);
    const images = rawImages ? rawImages.slice(0, 10).map((img, i) => ({
      url: String(img?.url || img?.image_url || '').slice(0, 2000),
      thumbnailUrl: String(img?.thumbnailUrl || img?.thumbnail_url || '').slice(0, 2000) || null,
      sortOrder: Number.isInteger(Number(img?.sortOrder ?? img?.sort_order)) ? Number(img?.sortOrder ?? img?.sort_order) : i,
    })).filter(img => img.url) : null;
    if (images && images.length > 0) {
      if (body.image_url === undefined) body.image_url = images[0].url;
      if (body.thumbnail_url === undefined) body.thumbnail_url = images[0].thumbnailUrl || '';
    }

    for (const [key, column] of Object.entries(fieldMapping)) {
      if (body[key] !== undefined && !updates.some(u => u.startsWith(`${column} =`))) {
        updates.push(`${column} = $${paramIndex}`);
        let val = body[key];
        if (key === 'name_kh' && val) val = val.trim();
        if (key === 'status') val = String(val).trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';
        if (key === 'cost' || key === 'buyin_price') { val = Number(val); if (!Number.isFinite(val) || val < 0 || val > 10000000) return res.status(400).json({ error: 'Cost must be a number of 0 or more' }); }
        if (key === 'is_published') val = (val === true || val === 'true' || val === 1 || val === '1');
        if (['price', 'saleout_price'].includes(key)) { val = Number(val); if (!Number.isFinite(val) || val < 0 || val > 10000000) return res.status(400).json({ error: 'A valid sale price is required' }); }
        if (['qty_alert'].includes(key)) { val = parseInt(val, 10); if (!Number.isInteger(val) || val < 0) return res.status(400).json({ error: 'Alert level must be a whole number of 0 or more' }); }
        values.push(val);
        paramIndex++;
      }
    }

    if (updates.length === 0 && !images) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    let updatedProduct = existing.rows[0];
    if (updates.length > 0) {
      values.push(req.params.id);
      values.push(tenantId);
      const query = `
        UPDATE tbl_products 
        SET ${updates.join(', ')} 
        WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1}
        RETURNING *
      `;
      const result = await pool.query(query, values);
      updatedProduct = result.rows[0] || updatedProduct;
    }

    if (images) {
      await pool.query('DELETE FROM tbl_product_images WHERE product_id = $1 AND tenant_id = $2', [req.params.id, tenantId]);
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        await pool.query(
          'INSERT INTO tbl_product_images (tenant_id, product_id, url, thumbnail_url, sort_order) VALUES ($1, $2, $3, $4, $5)',
          [tenantId, req.params.id, img.url, img.thumbnailUrl, i]
        );
      }
      updatedProduct.images = images.map((img, i) => ({ ...img, sortOrder: i }));
    }

    if (updatedProduct) updatedProduct.name_en = updatedProduct.name;
    clearTenantCache(tenantId);
    res.json(updatedProduct);
  } catch (error) {
    console.error('❌ Update product error:', error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// ===== DELETE PRODUCT =====
router.delete('/:id', authenticate, async (req, res) => {
  const scope = getScope(req, res);
  if (!scope) return;

  try {
    let query = "UPDATE tbl_products SET status = 'Inactive', is_published = false WHERE id = $1";
    const params = [req.params.id];

    if (!scope.isSuperAdmin && scope.tenantId) {
      query += ' AND tenant_id = $2';
      params.push(scope.tenantId);
    }

    const result = await pool.query(query, params);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    clearTenantCache(scope.tenantId);
    res.status(204).end();
  } catch (error) {
    console.error('❌ Delete product error:', error);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

module.exports = router;
