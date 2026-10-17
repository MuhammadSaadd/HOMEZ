-- IM ZONE RLS diagnostics
-- Safe report-first script. SELECT-only where possible. Does not alter data or policies.

select schemaname, tablename, rowsecurity as rls_enabled, forcerowsecurity as force_rls
from pg_tables
where schemaname = 'public'
  and tablename in (
    'products', 'categories', 'homepage_sections', 'orders', 'order_items',
    'contact_messages', 'product_reviews', 'product_variants', 'product_images',
    'bundles', 'bundle_items'
  )
order by tablename;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

select table_schema, table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'public')
order by table_name, grantee, privilege_type;

select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'products'
  and column_name in (
    'is_active', 'client_approved', 'price', 'image',
    'reference_source', 'reference_url', 'image_source_url',
    'source_notes', 'market_reference_url'
  )
order by column_name;

select
  count(*) as active_products,
  count(*) filter (where client_approved is true) as active_client_approved,
  count(*) filter (where price is not null) as active_with_price,
  count(*) filter (where image is not null and image <> '') as active_with_image,
  count(*) filter (where reference_source is not null or reference_url is not null or image_source_url is not null) as active_with_source_fields
from public.products
where is_active is true;

select 'orders' as table_name, count(*) as row_count from public.orders
union all
select 'order_items', count(*) from public.order_items
union all
select 'contact_messages', count(*) from public.contact_messages;

