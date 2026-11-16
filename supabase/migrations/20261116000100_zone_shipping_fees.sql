-- Per-governorate shipping (owner instruction 2026-11-16): Alexandria/Beheira 90, Delta/Cairo belt 110,
-- beyond Cairo 120 EGP. The fee table lives in src/lib/deliveryZones.ts; the trusted server (service role
-- only, see grants) passes the resolved fee as p.shipping_piastres. Without it the flat fee from
-- store_settings.delivery applies, so older callers behave exactly as before.
-- ---------------------------------------------------------------------------
-- Atomic checkout
-- p: { idempotency_key, shipping_piastres?, customer:{first_name,last_name,phone,email,address,city,area,notes},
--      lines:[{product_id,variant_id,quantity}], payment_method, expected_total_piastres? }
-- Returns { order_id, reference, subtotal_piastres, shipping_piastres, total_piastres, replayed }
-- Errors (SQLSTATE P0001, message = code): ORDER_ITEMS_INVALID, STOCK_UNAVAILABLE,
--   DELIVERY_NOT_CONFIGURED, TOTAL_MISMATCH, IDEMPOTENCY_CONFLICT, PAYMENT_UNSUPPORTED
-- ---------------------------------------------------------------------------
create or replace function public.create_order_atomic(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := nullif(trim(p->>'idempotency_key'), '');
  v_key_hash text;
  v_req_hash text;
  v_existing public.checkout_idempotency%rowtype;
  v_inserted int;
  v_cust jsonb := coalesce(p->'customer', '{}'::jsonb);
  v_line record;
  v_prod record;
  v_var record;
  v_unit bigint;
  v_avail int;
  v_subtotal bigint := 0;
  v_shipping bigint;
  v_total bigint;
  v_delivery jsonb;
  v_order_id text;
  v_ref text;
  v_name_en text;
  v_name_ar text;
  v_label text;
  v_item_count int := 0;
begin
  if coalesce(p->>'payment_method', '') <> 'cod' then raise exception 'PAYMENT_UNSUPPORTED'; end if;
  if v_key is null or length(v_key) < 16 or length(v_key) > 128 then raise exception 'ORDER_ITEMS_INVALID'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0
     or jsonb_array_length(p->'lines') > 80 then raise exception 'ORDER_ITEMS_INVALID'; end if;

  v_key_hash := encode(extensions.digest(v_key, 'sha256'), 'hex');
  v_req_hash := encode(extensions.digest((p - 'idempotency_key')::text, 'sha256'), 'hex');

  insert into public.checkout_idempotency (key_hash, request_hash) values (v_key_hash, v_req_hash)
  on conflict (key_hash) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    -- Concurrent duplicate blocks on the unique index above until the first commits.
    select * into v_existing from public.checkout_idempotency where key_hash = v_key_hash;
    if v_existing.request_hash <> v_req_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    if v_existing.order_id is null then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return (select jsonb_build_object('order_id', o.id::text, 'reference', o.reference,
      'subtotal_piastres', o.subtotal_piastres, 'shipping_piastres', o.shipping_piastres,
      'total_piastres', o.total_piastres, 'replayed', true)
      from public.orders o where o.id::text = v_existing.order_id);
  end if;

  select value into v_delivery from public.store_settings where key = 'delivery';
  if v_delivery is null or (v_delivery->>'flat_fee_piastres') is null then
    raise exception 'DELIVERY_NOT_CONFIGURED';
  end if;

  -- Aggregate duplicate lines, then lock in a stable order (deadlock-free).
  create temp table if not exists _co_lines (product_id text, variant_id text, qty int) on commit drop;
  truncate _co_lines;
  insert into _co_lines
  select trim(l->>'product_id'), nullif(trim(coalesce(l->>'variant_id', '')), ''), sum((l->>'quantity')::int)
  from jsonb_array_elements(p->'lines') l
  where (l->>'quantity') ~ '^[0-9]{1,3}$' and (l->>'quantity')::int between 1 and 99
    and coalesce(trim(l->>'product_id'), '') <> ''
  group by 1, 2;
  if (select count(*) from _co_lines) <> (select count(distinct (trim(l->>'product_id'), nullif(trim(coalesce(l->>'variant_id', '')), '')))
       from jsonb_array_elements(p->'lines') l) or exists (select 1 from _co_lines where qty > 99) then
    raise exception 'ORDER_ITEMS_INVALID';
  end if;

  create temp table if not exists _co_items (
    product_id text, variant_id text, sku text, name_en text, name_ar text, image_url text,
    qty int, unit_piastres bigint) on commit drop;
  truncate _co_items;

  for v_line in select * from _co_lines order by product_id, variant_id nulls first loop
    select * into v_prod from public.products where id::text = v_line.product_id for update;
    if not found or v_prod.is_active is false
       or v_prod.client_approved is distinct from true
       or v_prod.needs_price is true
       or lower(coalesce(v_prod.price_strategy, '')) in ('contact', 'inquiry') then
      raise exception 'ORDER_ITEMS_INVALID';
    end if;

    v_label := '';
    if v_line.variant_id is not null then
      select * into v_var from public.product_variants where id::text = v_line.variant_id for update;
      if not found or v_var.product_id::text <> v_line.product_id or v_var.is_active is false then
        raise exception 'ORDER_ITEMS_INVALID';
      end if;
      if v_var.stock is null or v_var.stock < v_line.qty then raise exception 'STOCK_UNAVAILABLE'; end if;
      v_unit := round(coalesce(nullif(v_var.price, 0), v_prod.price, v_prod.price_egp, 0) * 100)::bigint;
      v_label := coalesce(nullif(v_var.variant_name, ''),
        nullif(concat_ws(' / ', nullif(v_var.color, ''), nullif(v_var.size, ''), nullif(v_var.capacity, '')), ''), '');
      update public.product_variants set stock = stock - v_line.qty where id = v_var.id;
    else
      if v_prod.in_stock is false then raise exception 'STOCK_UNAVAILABLE'; end if;
      v_avail := coalesce(v_prod.stock_count, v_prod.stock);
      if v_avail is null or v_avail < v_line.qty then raise exception 'STOCK_UNAVAILABLE'; end if;
      v_unit := round(coalesce(v_prod.price, v_prod.price_egp, 0) * 100)::bigint;
      update public.products set
        stock = case when stock is not null then stock - v_line.qty else stock end,
        stock_count = case when stock_count is not null then stock_count - v_line.qty else stock_count end,
        in_stock = case when v_avail - v_line.qty <= 0 then false else in_stock end
      where id = v_prod.id;
    end if;

    if v_unit is null or v_unit <= 0 then raise exception 'ORDER_ITEMS_INVALID'; end if;
    v_name_en := left(coalesce(nullif(v_prod.name_en, ''), nullif(v_prod.name, ''), 'Product'), 400);
    v_name_ar := left(coalesce(nullif(v_prod.name_ar, ''), v_name_en), 400);
    insert into _co_items values (v_line.product_id, v_line.variant_id, v_prod.sku,
      case when v_label <> '' then v_name_en || ' - ' || v_label else v_name_en end,
      case when v_label <> '' then v_name_ar || ' - ' || v_label else v_name_ar end,
      coalesce(nullif(v_prod.image_url, ''), nullif(v_prod.image, '')), v_line.qty, v_unit);
    v_subtotal := v_subtotal + v_unit * v_line.qty;
    v_item_count := v_item_count + v_line.qty;
  end loop;

  if (p->>'shipping_piastres') is not null then
    -- Zone fee resolved by the server: whole piastres, capped at EGP 1,000.
    if (p->>'shipping_piastres') !~ '^[0-9]{1,6}$' or (p->>'shipping_piastres')::bigint > 100000 then
      raise exception 'DELIVERY_NOT_CONFIGURED';
    end if;
    v_shipping := (p->>'shipping_piastres')::bigint;
  else
    v_shipping := (v_delivery->>'flat_fee_piastres')::bigint;
  end if;
  if (v_delivery->>'free_over_piastres') is not null and v_subtotal >= (v_delivery->>'free_over_piastres')::bigint then
    v_shipping := 0;
  end if;
  v_total := v_subtotal + v_shipping;

  if (p->>'expected_total_piastres') is not null and (p->>'expected_total_piastres')::bigint <> v_total then
    raise exception 'TOTAL_MISMATCH';
  end if;

  v_ref := 'HX-' || upper(encode(extensions.gen_random_bytes(5), 'hex'));
  insert into public.orders (customer_name, first_name, last_name, phone, email, address, city, area, notes,
      payment_method, subtotal, shipping_fee, total, status, item_count,
      reference, subtotal_piastres, shipping_piastres, total_piastres, idempotency_key_hash)
  values (
    left(trim(coalesce(v_cust->>'first_name', '') || ' ' || coalesce(v_cust->>'last_name', '')), 160),
    left(v_cust->>'first_name', 80), left(v_cust->>'last_name', 80), left(v_cust->>'phone', 20),
    nullif(left(v_cust->>'email', 120), ''), left(v_cust->>'address', 750), left(v_cust->>'city', 80),
    nullif(left(v_cust->>'area', 120), ''), nullif(left(v_cust->>'notes', 2000), ''),
    'cod', v_subtotal / 100.0, v_shipping / 100.0, v_total / 100.0, 'pending', v_item_count,
    v_ref, v_subtotal, v_shipping, v_total, v_key_hash)
  returning id::text into v_order_id;

  insert into public.order_items (order_id, product_id, variant_id, sku, product_name, product_name_ar,
      quantity, unit_price, line_total, image_url, unit_price_piastres, line_total_piastres)
  select v_order_id, product_id, variant_id, sku, name_en, name_ar, qty,
         unit_piastres / 100.0, unit_piastres * qty / 100.0, image_url, unit_piastres, unit_piastres * qty
  from _co_items;

  insert into public.inventory_movements (product_id, variant_id, delta, reason, order_id)
  select product_id, variant_id, -qty, 'sale', v_order_id from _co_items;
  insert into public.order_status_history (order_id, from_status, to_status, reason)
    values (v_order_id, null, 'pending', 'order created');
  update public.checkout_idempotency set order_id = v_order_id where key_hash = v_key_hash;

  return jsonb_build_object('order_id', v_order_id, 'reference', v_ref, 'subtotal_piastres', v_subtotal,
    'shipping_piastres', v_shipping, 'total_piastres', v_total, 'replayed', false);
end $$;

revoke all on function public.create_order_atomic(jsonb) from public, anon, authenticated;
grant execute on function public.create_order_atomic(jsonb) to service_role;
