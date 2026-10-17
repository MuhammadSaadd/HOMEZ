-- Bundles: coffee machine + add-on product pairs shown on homepage and PDP.
-- Run once in Supabase SQL editor. Safe to re-run (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS bundles (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT,
  description  TEXT,
  discount_type  TEXT CHECK (discount_type IN ('fixed', 'percent')),
  discount_value NUMERIC(10,2),
  is_active    BOOLEAN NOT NULL DEFAULT true,
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bundle_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_id  UUID NOT NULL REFERENCES bundles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  role       TEXT,           -- e.g. 'machine', 'addon'
  sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS bundle_items_bundle_id_idx ON bundle_items(bundle_id);
CREATE INDEX IF NOT EXISTS bundle_items_product_id_idx ON bundle_items(product_id);

-- Example bundle row (edit to match real product IDs from your products table):
-- INSERT INTO bundles (title, is_active, sort_order)
-- VALUES ('DeLonghi Espresso + Lavazza Capsules', true, 1);
--
-- INSERT INTO bundle_items (bundle_id, product_id, role, sort_order)
-- VALUES
--   ('<bundle-uuid>', '<machine-product-id>', 'machine', 1),
--   ('<bundle-uuid>', '<capsule-product-id>', 'addon',   2);
