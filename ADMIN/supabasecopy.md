-- IM ZONE Supabase Production Copybook — v3 (2026-05-03)
--
-- IMPORTANT: Paste into the Supabase SQL editor section by section.
-- Do NOT paste the entire file at once in production.
-- Each section is self-contained and idempotent.
-- Run on staging first, smoke-test, then run on production.
--
-- RLS model summary (align app routes with resolveStorefrontPrimaryImageUrl + rowIsStorefrontPublicVisible):
--   Public (anon) can SELECT products only when ALL of these are true:
--     is_active = true
--     client_approved = true
--     price > 0 (not null, not zero)
--     at least one display image path is populated — image_url, image, images JSON, gallery_images; plus product_images via app join (policy below uses columns only — see optional product_images EXISTS if you migrate)
--     hidden is not true
--     archived is not true
--     deleted_at is null
--   Optional UI defense: `publicBrandLabel` / `isDeniedPublicBrand` in src/lib/brandDisplay.ts strips noisy supplier
--     labels on cards and JSON-LD — it does NOT change RLS. Storefront catalog counts follow rowIsStorefrontPublicVisible
--     (active, approved, priced, image, not hidden/archived/deleted). Expect catalog-index total within a few rows of
--     anon-visible rows that also pass JS image resolution (product_images join not in slim RLS OR).
--   Admin reads and all writes use the service-role key via server APIs only.
--   No anon INSERT, UPDATE, or DELETE is permitted anywhere.
--
-- ---------------------------------------------------------------------------
-- A. EXTENSIONS
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;


-- ---------------------------------------------------------------------------
-- B. CORE PRODUCT AND CATEGORY COLUMNS
-- ---------------------------------------------------------------------------
-- These are the minimum columns required for the storefront and admin to work.
-- All use ADD COLUMN IF NOT EXISTS so they are safe to re-run.

alter table if exists public.products
  add column if not exists is_active        boolean     not null default false,
  add column if not exists client_approved  boolean     not null default false,
  add column if not exists price            numeric,
  add column if not exists image            text,
  add column if not exists image_url        text,
  add column if not exists brand            text,
  add column if not exists model            text,
  add column if not exists category         text,
  add column if not exists category_slug    text,
  add column if not exists category_parent  text,
  add column if not exists subcategory      text,
  add column if not exists description      text,
  add column if not exists updated_at       timestamptz default now();

alter table if exists public.categories
  add column if not exists is_active   boolean not null default true,
  add column if not exists slug        text,
  add column if not exists parent_slug text;


-- ---------------------------------------------------------------------------
-- C. PRODUCT DISPLAY COMPATIBILITY COLUMNS
-- ---------------------------------------------------------------------------
-- Extended columns used by admin, import pipeline, and storefront rendering.
-- All optional — storefront works without them; admin shows null for missing ones.

alter table if exists public.products
  add column if not exists images           jsonb       default '[]',
  add column if not exists gallery_images   jsonb       default '[]',
  add column if not exists visible          boolean     default true,
  add column if not exists hidden           boolean     default false,
  add column if not exists archived         boolean     default false,
  add column if not exists deleted_at       timestamptz,
  add column if not exists needs_review     boolean     default false,
  add column if not exists activation_status text       default 'review',
  add column if not exists review_status    text        default 'pending',
  add column if not exists specifications   jsonb       default '{}',
  add column if not exists key_features     jsonb       default '[]',
  add column if not exists price_egp        numeric,
  add column if not exists market_price     numeric,
  add column if not exists old_price        numeric,
  add column if not exists old_price_egp    numeric,
  add column if not exists discount_percent numeric,
  add column if not exists stock            integer,
  add column if not exists stock_count      integer,
  add column if not exists in_stock         boolean     default true,
  add column if not exists is_featured      boolean     default false,
  add column if not exists is_on_sale       boolean     default false,
  add column if not exists is_best_seller   boolean     default false,
  add column if not exists is_cheapest      boolean     default false,
  add column if not exists is_offer         boolean     default false,
  add column if not exists featured_homepage boolean    default false,
  add column if not exists show_urgency_badge boolean   default false,
  add column if not exists offer_end_date   timestamptz,
  add column if not exists has_variants     boolean     default false,
  add column if not exists rating           numeric,
  add column if not exists reviews_count    integer     default 0,
  add column if not exists warranty_note    text,
  add column if not exists warranty_text    text,
  add column if not exists delivery_text    text,
  add column if not exists compatibility    text,
  add column if not exists name_en          text,
  add column if not exists name_ar          text,
  add column if not exists description_en   text,
  add column if not exists description_ar   text,
  add column if not exists short_description_en text,
  add column if not exists short_description_ar text,
  add column if not exists category_ar      text,
  add column if not exists sku              text,
  add column if not exists gradient         text,
  add column if not exists icon             text,
  add column if not exists competitor_name  text,
  add column if not exists competitor_url   text,
  add column if not exists correction_notes text,
  add column if not exists needs_client_approval boolean default false,
  add column if not exists price_strategy   text,
  add column if not exists pricing_warning  text,
  add column if not exists image_score      numeric,
  add column if not exists image_flags      jsonb       default '[]',
  add column if not exists image_status     text,
  add column if not exists image_quality    text,
  add column if not exists image_placeholder_type text,
  add column if not exists manual_upload_required boolean default false,
  add column if not exists needs_image      boolean     default false,
  add column if not exists needs_price      boolean     default false,
  add column if not exists specs            jsonb       default '{}',
  add column if not exists is_active_admin  boolean     default true;

-- auto-update updated_at on every products row change
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'products_set_updated_at'
      and tgrelid = 'public.products'::regclass
  ) then
    create trigger products_set_updated_at
      before update on public.products
      for each row execute procedure public.set_updated_at();
  end if;
end $$;


-- ---------------------------------------------------------------------------
-- D. PRODUCT IMAGES TABLE
-- ---------------------------------------------------------------------------

create table if not exists public.product_images (
  id          uuid        primary key default gen_random_uuid(),
  product_id  uuid        not null references public.products(id) on delete cascade,
  image_url   text        not null,
  sort_order  integer     not null default 0,
  created_at  timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- E. BUNDLES TABLES
-- ---------------------------------------------------------------------------

create table if not exists public.bundles (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null,
  name_ar     text,
  description text,
  price       numeric,
  is_active   boolean     not null default false,
  sort_order  integer     not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.bundle_items (
  id          uuid        primary key default gen_random_uuid(),
  bundle_id   uuid        not null references public.bundles(id) on delete cascade,
  product_id  uuid        not null references public.products(id) on delete cascade,
  sort_order  integer     not null default 0,
  created_at  timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- F. HOMEPAGE SECTIONS TABLE
-- ---------------------------------------------------------------------------

create table if not exists public.homepage_sections (
  id                       uuid        primary key default gen_random_uuid(),
  section_key              text,
  key                      text,
  section_type             text,
  type                     text,
  title                    text,
  title_ar                 text,
  subtitle                 text,
  subtitle_ar              text,
  badge                    text,
  badge_ar                 text,
  desktop_image            text,
  image_url                text,
  image                    text,
  mobile_image             text,
  mobile_image_url         text,
  image_mobile             text,
  button_label             text,
  button_label_ar          text,
  link_url                 text,
  button_url               text,
  secondary_button_label   text,
  secondary_button_label_ar text,
  secondary_button_url     text,
  is_active                boolean     not null default true,
  active                   boolean,
  sort_order               integer     not null default 0,
  limit_count              integer,
  metadata                 jsonb,
  source_type              text,
  source_value             text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

do $$
begin
  if to_regclass('public.homepage_sections') is not null then
    alter table public.homepage_sections
      add column if not exists is_active boolean not null default true;
  end if;
end $$;


-- ---------------------------------------------------------------------------
-- G. CONTACT MESSAGES TABLE
-- ---------------------------------------------------------------------------

create table if not exists public.contact_messages (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  phone      text,
  email      text,
  subject    text,
  message    text        not null,
  status     text        not null default 'new',
  created_at timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- H. STORAGE BUCKET AND SAFE STORAGE POLICY
-- ---------------------------------------------------------------------------
-- Public bucket for product/banner images.
-- ONLY public SELECT (read) is granted to anon.
-- All uploads go through the admin API using the service-role key — never anon.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'public-assets',
  'public-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
  set public              = excluded.public,
      file_size_limit     = excluded.file_size_limit,
      allowed_mime_types  = excluded.allowed_mime_types;

-- Remove any previously created permissive upload/update policies (security hardening)
drop policy if exists "public upload public-assets"          on storage.objects;
drop policy if exists "public update public-assets"          on storage.objects;
drop policy if exists "public_upload_public_assets"          on storage.objects;
drop policy if exists "public_update_public_assets"          on storage.objects;
drop policy if exists "allow_anon_insert_public_assets"      on storage.objects;
drop policy if exists "allow_authenticated_upload"           on storage.objects;

-- Public read only
drop policy if exists "public_read_public_assets" on storage.objects;
create policy "public_read_public_assets"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'public-assets');

-- No anon or authenticated INSERT, UPDATE, or DELETE storage policies.
-- Uploads use the service-role key through the /api/admin-product-image-upload route.


-- ---------------------------------------------------------------------------
-- I. RLS POLICIES
-- ---------------------------------------------------------------------------
-- Enable RLS on all customer-facing and admin tables.
-- Service-role key bypasses RLS for all admin operations.

alter table if exists public.products         enable row level security;
alter table if exists public.categories       enable row level security;
alter table if exists public.orders           enable row level security;
alter table if exists public.order_items      enable row level security;
alter table if exists public.contact_messages enable row level security;
alter table if exists public.homepage_sections enable row level security;
alter table if exists public.product_images   enable row level security;
alter table if exists public.bundles          enable row level security;
alter table if exists public.bundle_items     enable row level security;

-- Drop stale policies before recreating
drop policy if exists "storefront_select_products"          on public.products;
drop policy if exists "storefront_select_categories"        on public.categories;
drop policy if exists "storefront_select_homepage_sections" on public.homepage_sections;
drop policy if exists "storefront_select_product_images"    on public.product_images;
drop policy if exists "storefront_select_bundles"           on public.bundles;
drop policy if exists "storefront_select_bundle_items"      on public.bundle_items;

-- product_reviews: guard with to_regclass because this table may not exist
do $$
begin
  if to_regclass('public.product_reviews') is not null then
    execute $p$
      drop policy if exists "storefront_select_product_reviews" on public.product_reviews;
      alter table public.product_reviews enable row level security;
      create policy "storefront_select_product_reviews"
        on public.product_reviews
        for select
        to anon, authenticated
        using (
          exists (
            select 1 from public.products p
            where p.id = product_id
              and p.is_active is true
              and p.client_approved is true
          )
          and is_approved is true
        );
    $p$;
  end if;
end $$;

-- product_variants: guard with to_regclass because this table may not exist
do $$
begin
  if to_regclass('public.product_variants') is not null then
    execute $p$
      drop policy if exists "storefront_select_product_variants" on public.product_variants;
      alter table public.product_variants enable row level security;
      create policy "storefront_select_product_variants"
        on public.product_variants
        for select
        to anon, authenticated
        using (
          exists (
            select 1 from public.products p
            where p.id = product_id
              and p.is_active is true
              and p.client_approved is true
          )
        );
    $p$;
  end if;
end $$;

-- PRODUCTS: public can read only fully-approved, priced, imaged, visible rows
create policy "storefront_select_products"
  on public.products
  for select
  to anon, authenticated
  using (
    is_active is true
    and client_approved is true
    and price is not null
    and price > 0
    and (
         (image       is not null and image       <> '')
      or (image_url   is not null and image_url   <> '')
      or (images      is not null and images::text      not in ('', '[]'))
      or (gallery_images is not null and gallery_images::text not in ('', '[]'))
    )
    and (hidden     is not true)
    and (archived   is not true)
    and (deleted_at is null)
  );

-- CATEGORIES: public can read active categories
create policy "storefront_select_categories"
  on public.categories
  for select
  to anon, authenticated
  using (is_active is true);

-- HOMEPAGE SECTIONS: public can read active sections
create policy "storefront_select_homepage_sections"
  on public.homepage_sections
  for select
  to anon, authenticated
  using (is_active is true);

-- PRODUCT IMAGES: public can read images whose parent product is storefront-visible
create policy "storefront_select_product_images"
  on public.product_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_id
        and p.is_active is true
        and p.client_approved is true
        and p.price is not null
        and p.price > 0
    )
  );

-- BUNDLES: public can read active bundles
create policy "storefront_select_bundles"
  on public.bundles
  for select
  to anon, authenticated
  using (is_active is true);

-- BUNDLE ITEMS: public can read items belonging to active bundles
create policy "storefront_select_bundle_items"
  on public.bundle_items
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.bundles b
      where b.id = bundle_id
        and b.is_active is true
    )
  );

-- ORDERS, ORDER_ITEMS, CONTACT_MESSAGES: no direct anon access
-- All access is through the service-role key via server APIs only.


-- ---------------------------------------------------------------------------
-- J. PERFORMANCE INDEXES
-- ---------------------------------------------------------------------------

create extension if not exists pg_trgm;

-- Main storefront browsing index (partial — only rows that pass RLS)
drop index if exists products_storefront_active_idx;
create index if not exists products_storefront_active_idx
  on public.products (is_active, client_approved, category_slug)
  where is_active is true
    and client_approved is true
    and price is not null;

-- Category browse
create index if not exists products_category_parent_idx   on public.products (category_parent);
create index if not exists products_category_slug_idx     on public.products (category_slug);
create index if not exists products_brand_idx             on public.products (brand);
create index if not exists products_updated_at_idx        on public.products (updated_at desc);
create index if not exists categories_active_slug_idx     on public.categories (is_active, slug);

-- Search
create index if not exists products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);

do $$
begin
  if to_regclass('public.products') is not null
    and exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name   = 'products'
        and column_name  = 'name_en'
    )
  then
    execute $i$
      create index if not exists products_name_en_trgm_idx
        on public.products using gin (name_en gin_trgm_ops);
    $i$;
  end if;
end $$;

-- Junction tables
create index if not exists product_images_product_id_idx  on public.product_images (product_id);
create index if not exists bundle_items_bundle_id_idx     on public.bundle_items (bundle_id);
create index if not exists bundle_items_product_id_idx    on public.bundle_items (product_id);


-- ---------------------------------------------------------------------------
-- K. PRODUCT VISIBILITY DIAGNOSTIC
-- ---------------------------------------------------------------------------
-- Run this to understand the current catalog state before and after RLS changes.
-- Safe read-only query — no side effects.

select
  count(*)                                                        as total_products,

  count(*) filter (
    where is_active is true
      and client_approved is true
      and price is not null and price > 0
      and (
           (image       is not null and image       <> '')
        or (image_url   is not null and image_url   <> '')
        or (images      is not null and images::text      not in ('', '[]'))
        or (gallery_images is not null and gallery_images::text not in ('', '[]'))
      )
      and (hidden     is not true)
      and (archived   is not true)
      and (deleted_at is null)
  )                                                               as storefront_visible,

  count(*) filter (where is_active is true)                       as active_count,
  count(*) filter (where client_approved is true)                 as client_approved_count,
  count(*) filter (where price is not null and price > 0)         as priced_count,

  count(*) filter (
    where (image is not null and image <> '')
       or (image_url is not null and image_url <> '')
       or (images is not null and images::text not in ('', '[]'))
       or (gallery_images is not null and gallery_images::text not in ('', '[]'))
  )                                                               as has_image_count,

  count(*) filter (where image is not null and image <> '')       as image_col_count,
  count(*) filter (where image_url is not null and image_url <> '') as image_url_col_count,
  count(*) filter (
    where images is not null and images::text not in ('', '[]')
  )                                                               as images_json_count,
  count(*) filter (
    where gallery_images is not null and gallery_images::text not in ('', '[]')
  )                                                               as gallery_images_count,

  count(*) filter (where hidden is true)                          as hidden_count,
  count(*) filter (where archived is true)                        as archived_count,
  count(*) filter (where deleted_at is not null)                  as soft_deleted_count,

  count(*) filter (where category_parent = 'Health Care')         as health_care_count,
  count(*) filter (where category_parent = 'Air Conditioners')    as air_conditioner_count,
  count(*) filter (where lower(brand) like '%briva%')             as briva_count

from public.products;


-- Category distribution (top 30)
select
  coalesce(category_parent, '(no parent)') as category_parent,
  count(*)                                 as product_count,
  count(*) filter (where is_active is true and client_approved is true) as live_count
from public.products
group by category_parent
order by product_count desc
limit 30;


-- Brand distribution (top 30)
select
  coalesce(nullif(trim(brand), ''), '(no brand)') as brand,
  count(*)                                         as product_count
from public.products
group by brand
order by product_count desc
limit 30;


-- Remaining rows on universal blocked supplier brands (tune list to match scripts/catalog/delete-blocked-catalog-products.ts)
select count(*) filter (
  where lower(regexp_replace(trim(coalesce(brand, '')), '&amp;', '&', 'gi')) in (
    'arion', 'arshia', 'black & white', 'black and white', 'raya', 'cafelax', 'elalfy', 'el alfy', 'el-alfy',
    'babylist', 'babylists', 'im zone', '2b', '2 b'
  )
) as blocked_brand_rows_remaining
from public.products;


-- ---------------------------------------------------------------------------
-- L. SMOKE TESTS
-- ---------------------------------------------------------------------------
-- Run these after applying sections A–J to verify the setup is correct.

-- 1. Storefront-visible product count (anon-level view)
select count(*) as storefront_visible_anon
from public.products
where is_active is true
  and client_approved is true
  and price is not null
  and price > 0
  and (
       (image     is not null and image     <> '')
    or (image_url is not null and image_url <> '')
    or (images    is not null and images::text not in ('', '[]'))
    or (gallery_images is not null and gallery_images::text not in ('', '[]'))
  )
  and (hidden   is not true)
  and (archived is not true)
  and (deleted_at is null);

-- 2. Active category count
select count(*) as active_categories
from public.categories
where is_active is true;

-- 3. RLS policy list
select tablename, policyname, cmd, roles
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- 4. Indexes on products table
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename  = 'products'
order by indexname;


-- ---------------------------------------------------------------------------
-- M. EMERGENCY ROLLBACK
-- ---------------------------------------------------------------------------
-- Drops only IM ZONE RLS policies. Does NOT disable RLS on any table.
-- Run this if a policy is causing storefront outages.
-- After rollback, ALL rows are blocked for anon until policies are re-applied.
-- That is safer than disabling RLS entirely.

drop policy if exists "storefront_select_products"          on public.products;
drop policy if exists "storefront_select_categories"        on public.categories;
drop policy if exists "storefront_select_homepage_sections" on public.homepage_sections;
drop policy if exists "storefront_select_product_images"    on public.product_images;
drop policy if exists "storefront_select_bundles"           on public.bundles;
drop policy if exists "storefront_select_bundle_items"      on public.bundle_items;
drop policy if exists "public_read_public_assets"           on storage.objects;

do $$
begin
  if to_regclass('public.product_reviews') is not null then
    execute $p$ drop policy if exists "storefront_select_product_reviews" on public.product_reviews; $p$;
  end if;
  if to_regclass('public.product_variants') is not null then
    execute $p$ drop policy if exists "storefront_select_product_variants" on public.product_variants; $p$;
  end if;
end $$;

-- INTENTIONALLY COMMENTED — uncomment only for emergency total open access:
-- alter table public.products         disable row level security;
-- alter table public.categories       disable row level security;
-- alter table public.orders           disable row level security;
-- alter table public.order_items      disable row level security;
-- alter table public.contact_messages disable row level security;
