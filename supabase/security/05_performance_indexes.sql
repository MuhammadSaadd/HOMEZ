-- IM ZONE performance recommendations
-- REVIEW ONLY. Run in staging first. Conditional where possible.

create extension if not exists pg_trgm;

do $$
begin
  if to_regclass('public.products') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'is_active')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'client_approved')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'price')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'image')
  then
    execute 'create index if not exists products_storefront_active_idx on public.products (is_active, client_approved, category_slug) where is_active is true and client_approved is true and price is not null and image is not null and image <> ''''';
  end if;
end $$;

do $$
begin
  if to_regclass('public.products') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'category_slug')
  then
    execute 'create index if not exists products_category_slug_idx on public.products (category_slug)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.products') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'category')
  then
    execute 'create index if not exists products_category_idx on public.products (category)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.categories') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'categories' and column_name = 'is_active')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'categories' and column_name = 'slug')
  then
    execute 'create index if not exists categories_active_slug_idx on public.categories (is_active, slug)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.product_images') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'product_images' and column_name = 'product_id')
  then
    execute 'create index if not exists product_images_product_id_idx on public.product_images (product_id)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.bundle_items') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bundle_items' and column_name = 'bundle_id')
  then
    execute 'create index if not exists bundle_items_bundle_id_idx on public.bundle_items (bundle_id)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.products') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'name')
  then
    execute 'create index if not exists products_name_trgm_idx on public.products using gin (name gin_trgm_ops)';
  end if;
end $$;

do $$
begin
  if to_regclass('public.products') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'name_ar')
  then
    execute 'create index if not exists products_name_ar_trgm_idx on public.products using gin (name_ar gin_trgm_ops)';
  end if;
end $$;
