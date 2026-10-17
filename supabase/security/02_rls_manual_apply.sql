-- IM ZONE final RLS manual apply
-- DO NOT RUN UNTIL REVIEWED IN STAGING.
-- RUN SECTION BY SECTION. This file changes grants, enables RLS, drops unsafe temporary policies,
-- and creates final storefront read policies. Checkout/contact/admin writes must use service-role APIs.

begin;

-- A. Enable RLS on known public-facing tables when they exist.
do $$
declare
  t text;
begin
  foreach t in array array[
    'products',
    'categories',
    'homepage_sections',
    'orders',
    'order_items',
    'contact_messages',
    'product_images',
    'bundles',
    'bundle_items',
    'product_reviews',
    'product_variants'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- B. Remove dangerous old temporary policies and public write grants.
do $$
declare
  t text;
begin
  if to_regclass('public.product_images') is not null then
    execute 'drop policy if exists "temp_write_product_images" on public.product_images';
    execute 'revoke insert, update, delete on public.product_images from anon, authenticated';
  end if;
  if to_regclass('public.bundles') is not null then
    execute 'drop policy if exists "temp_write_bundles" on public.bundles';
    execute 'revoke insert, update, delete on public.bundles from anon, authenticated';
  end if;
  if to_regclass('public.bundle_items') is not null then
    execute 'drop policy if exists "temp_write_bundle_items" on public.bundle_items';
    execute 'revoke insert, update, delete on public.bundle_items from anon, authenticated';
  end if;

  foreach t in array array['products', 'categories', 'homepage_sections']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    end if;
  end loop;

  foreach t in array array['orders', 'order_items', 'contact_messages']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "public upload public-assets" on storage.objects';
    execute 'drop policy if exists "public update public-assets" on storage.objects';
    execute 'drop policy if exists "public_upload_public_assets" on storage.objects';
    execute 'drop policy if exists "public_update_public_assets" on storage.objects';
  end if;
end $$;

-- C. Final product/category read policies. Required product guardrail columns must exist before applying.
drop policy if exists "storefront_select_products" on public.products;
create policy "storefront_select_products"
on public.products
for select
to anon, authenticated
using (
  is_active is true
  and client_approved is true
  and price is not null
  and image is not null
  and image <> ''
);

drop policy if exists "storefront_select_categories" on public.categories;
create policy "storefront_select_categories"
on public.categories
for select
to anon, authenticated
using (is_active is true);

-- D. Homepage sections are optional and column names vary by migration.
do $$
declare
  active_expr text := 'true';
  safe_expr text := '';
begin
  if to_regclass('public.homepage_sections') is not null then
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'homepage_sections' and column_name = 'is_active') then
      active_expr := 'is_active is true';
    elsif exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'homepage_sections' and column_name = 'active') then
      active_expr := 'active is true';
    end if;
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'homepage_sections' and column_name = 'public_safe') then
      safe_expr := ' and public_safe is true';
    end if;

    execute 'drop policy if exists "storefront_select_homepage_sections" on public.homepage_sections';
    execute 'create policy "storefront_select_homepage_sections" on public.homepage_sections for select to anon, authenticated using (' || active_expr || safe_expr || ')';
  end if;
end $$;

-- E. PDP compatibility tables.
do $$
begin
  if to_regclass('public.product_images') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_images' and column_name = 'product_id')
  then
    execute 'drop policy if exists "storefront_select_product_images" on public.product_images';
    execute 'create policy "storefront_select_product_images" on public.product_images for select to anon, authenticated using (
      exists (
        select 1 from public.products p
        where p.id = product_images.product_id
          and p.is_active is true
          and p.client_approved is true
          and p.price is not null
          and p.image is not null
          and p.image <> ''''
      )
    )';
  end if;

  if to_regclass('public.product_reviews') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_reviews' and column_name = 'product_id')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_reviews' and column_name = 'is_approved')
  then
    execute 'drop policy if exists "storefront_select_product_reviews" on public.product_reviews';
    execute 'create policy "storefront_select_product_reviews" on public.product_reviews for select to anon, authenticated using (
      is_approved is true
      and exists (
        select 1 from public.products p
        where p.id = product_reviews.product_id
          and p.is_active is true
          and p.client_approved is true
          and p.price is not null
          and p.image is not null
          and p.image <> ''''
      )
    )';
  end if;

  if to_regclass('public.product_variants') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_variants' and column_name = 'product_id')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_variants' and column_name = 'is_active')
  then
    execute 'drop policy if exists "storefront_select_product_variants" on public.product_variants';
    execute 'create policy "storefront_select_product_variants" on public.product_variants for select to anon, authenticated using (
      is_active is true
      and exists (
        select 1 from public.products p
        where p.id = product_variants.product_id
          and p.is_active is true
          and p.client_approved is true
          and p.price is not null
          and p.image is not null
          and p.image <> ''''
      )
    )';
  end if;
end $$;

-- F. Bundles are public read-only when active. Bundle item reads are limited to active bundles.
do $$
declare
  bundle_active_expr text := 'true';
  bundle_active_expr_qualified text := 'true';
begin
  if to_regclass('public.bundles') is not null then
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bundles' and column_name = 'is_active') then
      bundle_active_expr := 'is_active is true';
      bundle_active_expr_qualified := 'b.is_active is true';
    elsif exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bundles' and column_name = 'active') then
      bundle_active_expr := 'active is true';
      bundle_active_expr_qualified := 'b.active is true';
    end if;
    execute 'drop policy if exists "storefront_select_bundles" on public.bundles';
    execute 'create policy "storefront_select_bundles" on public.bundles for select to anon, authenticated using (' || bundle_active_expr || ')';
  end if;

  if to_regclass('public.bundle_items') is not null
    and to_regclass('public.bundles') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bundle_items' and column_name = 'bundle_id')
  then
    execute 'drop policy if exists "storefront_select_bundle_items" on public.bundle_items';
    execute 'create policy "storefront_select_bundle_items" on public.bundle_items for select to anon, authenticated using (
      exists (
        select 1 from public.bundles b
        where b.id = bundle_items.bundle_id
          and ' || bundle_active_expr_qualified || '
      )
    )';
  end if;
end $$;

-- G. Storage: public may read public-assets only; no public upload/update/delete policies.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "public_read_public_assets" on storage.objects';
    execute 'create policy "public_read_public_assets" on storage.objects for select to anon, authenticated using (bucket_id = ''public-assets'')';
  end if;
end $$;

-- No anon/authenticated policies are intentionally created for direct writes to:
-- products, categories, homepage_sections, product_images, bundles, bundle_items,
-- orders, order_items, contact_messages, storage.objects, or admin/import/system tables.

commit;
