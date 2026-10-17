-- Manual run in Supabase SQL Editor (safe to re-run).
-- DB-level READY activation guardrail:
-- A product may be active ONLY when it is complete and approved.

-- 1) Trigger function: force inactive when READY requirements are not met.
create or replace function public.enforce_product_activation_guardrail()
returns trigger
language plpgsql
as $$
begin
  -- Allow review/incomplete products to exist.
  -- Guard only prevents invalid active state.
  if new.is_active is true then
    if not (
      new.client_approved is true
      and coalesce(new.price, new.market_lowest_price_egp) is not null
      and new.image_url is not null
      and btrim(new.image_url) <> ''
      and coalesce(new.hidden, false) is false
      and new.deleted_at is null
    ) then
      new.is_active := false;
    end if;
  end if;

  return new;
end;
$$;

-- 2) Trigger on insert/update for relevant columns.
drop trigger if exists trg_products_activation_guardrail on public.products;

create trigger trg_products_activation_guardrail
before insert or update of
  is_active,
  client_approved,
  price,
  market_lowest_price_egp,
  image_url,
  hidden,
  deleted_at
on public.products
for each row
execute function public.enforce_product_activation_guardrail();

-- 3) Normalize any currently invalid active rows (no deletes).
update public.products
set is_active = false
where is_active is true
  and not (
    client_approved is true
    and coalesce(price, market_lowest_price_egp) is not null
    and image_url is not null
    and btrim(image_url) <> ''
    and coalesce(hidden, false) is false
    and deleted_at is null
  );

-- Optional manual validation after applying:
-- A) Should end inactive (incomplete):
-- update public.products
-- set client_approved = false, image_url = null, is_active = true
-- where id = '<TEST_ID>';
-- select id, is_active, client_approved, image_url from public.products where id = '<TEST_ID>';
--
-- B) Should remain active (complete):
-- update public.products
-- set client_approved = true,
--     image_url = '/catalog/coffee-machines/test.webp',
--     price = coalesce(price, 1),
--     hidden = false,
--     deleted_at = null,
--     is_active = true
-- where id = '<TEST_ID>';
-- select id, is_active, client_approved, image_url, price, market_lowest_price_egp from public.products where id = '<TEST_ID>';
