-- =====================================================================
-- IM ZONE — consolidated Supabase DDL for catalog / gallery / bundles
-- Run manually in SQL editor (do not auto-run from repo).
-- Order is recommended; skip or comment sections that already exist.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Optional operational columns on products (add only if missing)
-- ---------------------------------------------------------------------

alter table if exists products add column if not exists archived boolean default false;

-- Internal duplicate / import lineage (keep out of storefront copy)
alter table if exists products add column if not exists source_original_name text;

-- Optional hierarchical retail fields used by normalization scripts
alter table if exists products add column if not exists category_parent text;

-- ---------------------------------------------------------------------
-- 2) Gallery: product_images
-- ---------------------------------------------------------------------

create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  image_url text not null,
  sort_order int default 0,
  created_at timestamptz default now()
);

create index if not exists idx_product_images_product_id
on product_images(product_id);

-- ---------------------------------------------------------------------
-- 3) Bundles (pairs-well / merchandising — cart unchanged)
-- ---------------------------------------------------------------------

create table if not exists bundles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  discount_type text default 'fixed',
  discount_value numeric default 0,
  is_active boolean default false,
  sort_order int default 0,
  created_at timestamptz default now()
);

create table if not exists bundle_items (
  id uuid primary key default gen_random_uuid(),
  bundle_id uuid references bundles(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  sort_order int default 0
);

create index if not exists idx_bundle_items_bundle_id on bundle_items(bundle_id);
create index if not exists idx_bundle_items_product_id on bundle_items(product_id);

-- ---------------------------------------------------------------------
-- 4) Performance indexes on products (Postgres — IF NOT EXISTS)
-- Adjust column names if your schema differs; comment out if redundant.
-- ---------------------------------------------------------------------

create index if not exists idx_products_is_active on products(is_active);

create index if not exists idx_products_category on products(category);

create index if not exists idx_products_category_active on products(category, is_active);

-- Optional columns: only creates indexes when the column exists
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'products' and column_name = 'client_approved'
  ) then
    execute 'create index if not exists idx_products_client_approved on products(client_approved)';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'products' and column_name = 'reference_source'
  ) then
    execute 'create index if not exists idx_products_reference_source on products(reference_source)';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'products' and column_name = 'reference_url'
  ) then
    execute 'create index if not exists idx_products_reference_url on products(reference_url)';
  end if;
end $$;
