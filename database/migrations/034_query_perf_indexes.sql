-- 034_query_perf_indexes.sql
-- Additive and idempotent: indexes for the hottest tenant-scoped reads in the
-- selling flow (stock history, catalogue filters, customer phone lookup and
-- order status/date windows). No data is changed and no existing index is
-- altered. Plain CREATE INDEX (not CONCURRENTLY) because the migration runner
-- applies each file inside a transaction; on a very large table schedule this
-- in a maintenance window.

CREATE INDEX IF NOT EXISTS idx_stock_log_tenant_product_created
  ON public.tbl_stock_log USING btree (tenant_id, product_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_products_tenant_category_id
  ON public.tbl_products USING btree (tenant_id, category_id)
  WHERE category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_tenant_phone
  ON public.tbl_customers USING btree (tenant_id, phone);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_created
  ON public.tbl_orders USING btree (tenant_id, status, created_at DESC);
