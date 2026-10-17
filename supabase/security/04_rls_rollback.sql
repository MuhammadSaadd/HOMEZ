-- IM ZONE RLS rollback
-- MANUAL USE ONLY. Prefer table-specific rollback. This drops IM ZONE policies first.
-- It does NOT disable RLS by default.

begin;

do $$
begin
  if to_regclass('public.products') is not null then
    execute 'drop policy if exists "storefront_select_products" on public.products';
  end if;
  if to_regclass('public.categories') is not null then
    execute 'drop policy if exists "storefront_select_categories" on public.categories';
  end if;
  if to_regclass('public.homepage_sections') is not null then
    execute 'drop policy if exists "storefront_select_homepage_sections" on public.homepage_sections';
  end if;
  if to_regclass('public.product_images') is not null then
    execute 'drop policy if exists "storefront_select_product_images" on public.product_images';
  end if;
  if to_regclass('public.product_reviews') is not null then
    execute 'drop policy if exists "storefront_select_product_reviews" on public.product_reviews';
  end if;
  if to_regclass('public.product_variants') is not null then
    execute 'drop policy if exists "storefront_select_product_variants" on public.product_variants';
  end if;
  if to_regclass('public.bundles') is not null then
    execute 'drop policy if exists "storefront_select_bundles" on public.bundles';
  end if;
  if to_regclass('public.bundle_items') is not null then
    execute 'drop policy if exists "storefront_select_bundle_items" on public.bundle_items';
  end if;
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "public_read_public_assets" on storage.objects';
  end if;
end $$;

-- Do not restore anon/authenticated writes unless an incident owner approves a narrow temporary exception.
-- Checkout/contact/admin writes are expected to use service-role server APIs.

commit;

-- EMERGENCY ONLY, commented by design:
-- alter table public.products disable row level security;
-- alter table public.categories disable row level security;
-- alter table public.homepage_sections disable row level security;
-- alter table public.product_images disable row level security;
-- alter table public.bundles disable row level security;
-- alter table public.bundle_items disable row level security;
-- alter table public.orders disable row level security;
-- alter table public.order_items disable row level security;
-- alter table public.contact_messages disable row level security;
