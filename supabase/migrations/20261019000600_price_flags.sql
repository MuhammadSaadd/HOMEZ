-- Keep needs_price / price_egp consistent when the owner prices (or un-prices) a product.
create or replace function public.products_price_flags() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.price is distinct from old.price then
    new.price_egp := new.price;
  end if;
  if coalesce(new.price, new.price_egp, 0) > 0 then
    new.needs_price := false;
    if new.price_strategy in ('pending', 'contact', 'inquiry') then new.price_strategy := 'fixed'; end if;
  else
    new.needs_price := true;
  end if;
  return new;
end $$;
drop trigger if exists products_price_flags on public.products;
create trigger products_price_flags before insert or update on public.products
  for each row execute function public.products_price_flags();
