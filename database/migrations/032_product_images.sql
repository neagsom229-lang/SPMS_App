-- 032_product_images.sql
-- Additive, idempotent: product thumbnail + multi-image gallery.

ALTER TABLE tbl_products ADD COLUMN IF NOT EXISTS thumbnail_url text;

CREATE TABLE IF NOT EXISTS tbl_product_images (
  id BIGSERIAL PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL REFERENCES tbl_products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  width INTEGER,
  height INTEGER,
  size INTEGER,
  mimetype VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product ON tbl_product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_tenant ON tbl_product_images(tenant_id);