-- IM ZONE RLS smoke tests
-- READ ONLY. Run after applying RLS. Also run the app QA commands in DEVELOPER_HANDOVER.md.

select count(*) as storefront_visible_products
from public.products
where is_active is true
  and client_approved is true
  and price is not null
  and image is not null
  and image <> '';

select count(*) as active_categories
from public.categories
where is_active is true;

do $$
declare
  active_expr text := 'true';
  n bigint;
begin
  if to_regclass('public.homepage_sections') is not null then
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'homepage_sections' and column_name = 'is_active') then
      active_expr := 'is_active is true';
    elsif exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'homepage_sections' and column_name = 'active') then
      active_expr := 'active is true';
    end if;
    execute 'select count(*) from public.homepage_sections where ' || active_expr into n;
    raise notice 'active_homepage_sections=%', n;
  else
    raise notice 'homepage_sections table not present';
  end if;
end $$;

select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in (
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
  )
order by tablename, policyname;

select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
order by policyname;

select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('products', 'categories', 'homepage_sections', 'orders', 'order_items', 'contact_messages', 'product_images', 'bundles', 'bundle_items')
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;

-- Expected API-level smoke tests after SQL:
-- 1. GET /products returns active approved products only.
-- 2. GET /api/store/search-suggest?q=ph returns <= 8 safe product rows and no source/reference/import fields.
-- 3. GET /products/<public-safe-product-id> loads product, approved reviews, active variants, and gallery.
-- 4. GET /products/<inactive-or-unapproved-id> returns Product not found publicly.
-- 5. POST /api/store/checkout creates an order through service role.
-- 6. POST /api/store/contact creates a contact message through service role.
-- 7. POST /api/store/account-orders returns only the current user's safe order summary.
-- 8. Admin login and product activation work through service-role admin APIs.
