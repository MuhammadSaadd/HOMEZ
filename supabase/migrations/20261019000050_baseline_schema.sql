-- homeX baseline schema, reconstructed from the application's data contracts
-- (src/lib/server/adminSnapshotSelect.ts, publicCatalogSelect.ts, admin/store API routes,
-- supabase/sql/*.sql). Must run BEFORE 20261019000100_checkout_foundation.sql.
-- Idempotent where practical. All writes go through the server (service_role); browsers get
-- column-restricted, row-restricted reads of published catalog data only.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Categories (expandable taxonomy: parent_slug links a child to its parent)
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text,
  name_en text,
  name_ar text,
  slug text not null unique,
  parent_slug text references public.categories(slug) on update cascade on delete set null,
  is_active boolean not null default true,
  description_en text,
  description_ar text,
  summary_en text,
  summary_ar text,
  icon text,
  gradient text,
  sort_order int not null default 0,
  product_count int,
  products_count int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text,
  name_en text,
  name_ar text,
  title text,
  title_en text,
  title_ar text,
  brand text,
  model text,
  sku text,
  price numeric(12,2),
  price_egp numeric(12,2),
  market_price numeric(12,2),
  old_price numeric(12,2),
  old_price_egp numeric(12,2),
  discount_percent numeric(5,2),
  category text,
  category_en text,
  category_ar text,
  category_slug text,
  slug_category text,
  category_parent text,
  subcategory text,
  department text,
  department_en text,
  stock integer check (stock is null or stock >= 0),
  stock_count integer check (stock_count is null or stock_count >= 0),
  in_stock boolean,
  image text,
  image_url text,
  images jsonb,
  gallery_images jsonb,
  description text,
  description_en text,
  description_ar text,
  details text,
  details_en text,
  details_ar text,
  short_description_en text,
  short_description_ar text,
  tagline_en text,
  tagline_ar text,
  specs jsonb,
  specifications jsonb,
  key_features jsonb,
  warranty_note text,
  warranty_text text,
  delivery_text text,
  compatibility text,
  rating numeric(3,2),
  reviews_count integer,
  is_active boolean not null default false,
  visible boolean,
  hidden boolean,
  archived boolean,
  is_featured boolean,
  is_on_sale boolean,
  is_best_seller boolean,
  is_cheapest boolean,
  is_offer boolean,
  show_urgency_badge boolean,
  offer_end_date timestamptz,
  featured_homepage boolean,
  has_variants boolean,
  gradient text,
  icon text,
  image_placeholder_type text,
  image_status text,
  image_quality text,
  image_flags jsonb,
  image_score numeric,
  manual_upload_required boolean,
  needs_image boolean,
  needs_review boolean,
  needs_price boolean,
  needs_client_approval boolean,
  activation_status text,
  client_approved boolean not null default false,
  price_strategy text,
  pricing_warning text,
  competitor_name text,
  competitor_url text,
  -- source / provenance (never exposed to browsers)
  reference_source text,
  reference_url text,
  image_source_url text,
  source_original_name text,
  source_confidence text,
  source_notes text,
  market_reference_source text,
  market_reference_url text,
  product_page_url text,
  expected_local_filename text,
  correction_notes text,
  source_workbook text,
  source_sheet text,
  source_row integer,
  model_normalized text,
  image_permission_status text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- one SKU per product, one workbook row per product
create unique index if not exists products_sku_key on public.products (sku) where sku is not null;
create unique index if not exists products_source_row_key on public.products (source_workbook, source_sheet, source_row)
  where source_workbook is not null;
create index if not exists products_storefront_idx on public.products (category_slug, brand)
  where is_active and client_approved and deleted_at is null;
create index if not exists products_model_norm_idx on public.products (model_normalized);
create index if not exists products_brand_trgm on public.products using gin (lower(brand) extensions.gin_trgm_ops);
create index if not exists products_name_trgm on public.products using gin (lower(coalesce(name_en, name, '')) extensions.gin_trgm_ops);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_name text,
  color text,
  size text,
  capacity text,
  price numeric(12,2),
  stock integer check (stock is null or stock >= 0),
  image text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists product_variants_product_idx on public.product_variants (product_id);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  storage_path text,
  source_url text,
  permission_status text not null default 'not_cleared',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_idx on public.product_images (product_id, sort_order);

-- ---------------------------------------------------------------------------
-- Orders (customer-facing columns; checkout foundation migration adds piastres columns)
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text,
  first_name text,
  last_name text,
  phone text,
  email text,
  city text,
  governorate text,
  address text,
  area text,
  notes text,
  product_summary text,
  product text,
  subtotal numeric(12,2),
  shipping_fee numeric(12,2),
  total numeric(12,2),
  grand_total numeric(12,2),
  status text not null default 'pending'
    check (status in ('pending','confirmed','processing','shipped','delivered','cancelled','refunded')),
  payment_method text,
  item_count integer,
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  product_id text,
  product_name text,
  product_name_ar text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2),
  line_total numeric(12,2),
  image_url text
);

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text,
  customer_name text,
  rating integer check (rating between 1 and 5),
  comment text,
  is_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text,
  email text,
  subject text,
  message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Homepage CMS and bundles
-- ---------------------------------------------------------------------------
create table if not exists public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  section_key text,
  key text,
  section_type text,
  type text,
  title text,
  title_ar text,
  subtitle text,
  subtitle_ar text,
  badge text,
  badge_ar text,
  desktop_image text,
  image_url text,
  image text,
  mobile_image text,
  mobile_image_url text,
  image_mobile text,
  button_label text,
  button_label_ar text,
  link_url text,
  button_url text,
  secondary_button_label text,
  secondary_button_label_ar text,
  secondary_button_url text,
  is_active boolean not null default true,
  active boolean,
  sort_order int not null default 0,
  limit_count int,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bundles (
  id uuid primary key default gen_random_uuid(),
  title text,
  description text,
  discount_type text check (discount_type in ('fixed', 'percent')),
  discount_value numeric(10,2),
  bundle_price_egp numeric(12,2),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.bundle_items (
  id uuid primary key default gen_random_uuid(),
  bundle_id uuid not null references public.bundles(id) on delete cascade,
  product_id text not null,
  role text,
  sort_order int not null default 0
);
create index if not exists bundle_items_bundle_id_idx on public.bundle_items (bundle_id);
create index if not exists bundle_items_product_id_idx on public.bundle_items (product_id);

-- ---------------------------------------------------------------------------
-- Grants + RLS. Default: no browser access. Then allow published-catalog reads only.
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.product_reviews enable row level security;
alter table public.contact_messages enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.bundles enable row level security;
alter table public.bundle_items enable row level security;

revoke all on public.categories, public.products, public.product_variants, public.product_images,
  public.orders, public.order_items, public.product_reviews, public.contact_messages,
  public.homepage_sections, public.bundles, public.bundle_items from anon, authenticated;
grant all on public.categories, public.products, public.product_variants, public.product_images,
  public.orders, public.order_items, public.product_reviews, public.contact_messages,
  public.homepage_sections, public.bundles, public.bundle_items to service_role;

-- Column-level grants: browsers never see cost/source/provenance columns.
grant select (id, name, name_en, name_ar, title, title_en, title_ar, brand, model, sku, price, price_egp,
  market_price, old_price, old_price_egp, discount_percent, category, category_en, category_ar, category_slug,
  slug_category, category_parent, subcategory, department, department_en, stock, stock_count, in_stock, image,
  image_url, images, gallery_images, description, description_en, description_ar, details, details_en,
  details_ar, short_description_en, short_description_ar, tagline_en, tagline_ar, specs, specifications,
  key_features, warranty_text, delivery_text, compatibility, rating, reviews_count, is_active, visible, hidden,
  archived, client_approved, is_featured, is_on_sale, is_best_seller, is_cheapest, is_offer, show_urgency_badge,
  offer_end_date, featured_homepage, has_variants, gradient, icon, image_placeholder_type, needs_price,
  price_strategy, deleted_at, created_at, updated_at)
  on public.products to anon, authenticated;
grant select on public.categories, public.product_images, public.homepage_sections, public.bundles,
  public.bundle_items to anon, authenticated;
grant select (id, product_id, variant_name, color, size, capacity, price, stock, image, is_active, created_at)
  on public.product_variants to anon, authenticated;
grant select (id, product_id, customer_name, rating, comment, created_at)
  on public.product_reviews to anon, authenticated;

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products for select to anon, authenticated
  using (is_active and client_approved and deleted_at is null and coalesce(hidden, false) = false
         and coalesce(archived, false) = false and needs_price is not true);

drop policy if exists variants_public_read on public.product_variants;
create policy variants_public_read on public.product_variants for select to anon, authenticated
  using (is_active and exists (select 1 from public.products p where p.id = product_id
         and p.is_active and p.client_approved and p.deleted_at is null and p.needs_price is not true));

drop policy if exists images_public_read on public.product_images;
create policy images_public_read on public.product_images for select to anon, authenticated
  using (permission_status in ('cleared', 'owned', 'licensed')
         and exists (select 1 from public.products p where p.id = product_id
         and p.is_active and p.client_approved and p.deleted_at is null));

drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select to anon, authenticated
  using (is_active);

drop policy if exists homepage_public_read on public.homepage_sections;
create policy homepage_public_read on public.homepage_sections for select to anon, authenticated
  using (is_active);

drop policy if exists bundles_public_read on public.bundles;
create policy bundles_public_read on public.bundles for select to anon, authenticated using (is_active);
drop policy if exists bundle_items_public_read on public.bundle_items;
create policy bundle_items_public_read on public.bundle_items for select to anon, authenticated
  using (exists (select 1 from public.bundles b where b.id = bundle_id and b.is_active));

drop policy if exists reviews_public_read on public.product_reviews;
create policy reviews_public_read on public.product_reviews for select to anon, authenticated
  using (is_approved);

-- orders, order_items, contact_messages: no browser policies (server-only via service_role).

-- updated_at maintenance
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['categories', 'products', 'homepage_sections'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
