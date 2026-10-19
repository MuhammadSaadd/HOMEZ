-- 1) Unpriced (needs_price) products may be PUBLIC (listed) but are never orderable: create_order_atomic still
--    rejects needs_price / non-positive price. 2) products.slug used by product-page lookups.
drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products for select to anon, authenticated
  using (is_active and client_approved and deleted_at is null and coalesce(hidden, false) = false
         and coalesce(archived, false) = false);

drop policy if exists variants_public_read on public.product_variants;
create policy variants_public_read on public.product_variants for select to anon, authenticated
  using (is_active and exists (select 1 from public.products p where p.id = product_id
         and p.is_active and p.client_approved and p.deleted_at is null));

alter table public.products add column if not exists slug text;
update public.products set slug = lower(regexp_replace(coalesce(sku, id::text), '[^a-zA-Z0-9]+', '-', 'g')) where slug is null;
create unique index if not exists products_slug_key on public.products (slug) where slug is not null;
grant select (slug) on public.products to anon, authenticated;

create or replace function public.products_default_slug() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.slug is null then
    new.slug := lower(regexp_replace(coalesce(new.sku, new.id::text), '[^a-zA-Z0-9]+', '-', 'g'));
  end if;
  return new;
end $$;
drop trigger if exists products_default_slug on public.products;
create trigger products_default_slug before insert on public.products
  for each row execute function public.products_default_slug();
