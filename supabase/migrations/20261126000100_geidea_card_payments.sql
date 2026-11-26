-- Geidea Checkout V2 card payments (2026-11-26).
-- Card orders are created by the trusted server (service role) with payment_status 'awaiting_payment'. They are
-- never fulfillable until apply_card_payment_result() records a gateway-verified payment, and sandbox (TEST)
-- orders never consume stock, never count as revenue and can only be cancelled. COD behaviour is unchanged.
-- Additive and backwards compatible: existing COD orders keep payment_status = null.

alter table public.orders
  add column if not exists payment_provider text,
  add column if not exists payment_status text,
  add column if not exists payment_environment text,
  add column if not exists payment_reference text,
  add column if not exists gateway_order_id text,
  add column if not exists paid_at timestamptz;

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (
  payment_status is null
  or payment_status in ('awaiting_payment', 'paid', 'failed', 'expired', 'cancelled', 'needs_review'));
alter table public.orders drop constraint if exists orders_payment_environment_check;
alter table public.orders add constraint orders_payment_environment_check check (
  payment_environment is null or payment_environment in ('test', 'live'));
create index if not exists orders_awaiting_payment_idx on public.orders (created_at)
  where payment_status = 'awaiting_payment';

-- One row per gateway session (payment attempt). Never stores card data or credentials.
create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  provider text not null default 'geidea' check (provider = 'geidea'),
  environment text not null check (environment in ('test', 'live')),
  merchant_reference text not null unique,
  amount_piastres bigint not null check (amount_piastres > 0),
  currency text not null default 'EGP' check (currency = 'EGP'),
  status text not null default 'created'
    check (status in ('created', 'pending', 'paid', 'failed', 'cancelled', 'expired', 'error')),
  session_id text,
  session_expires_at timestamptz,
  gateway_order_id text,
  gateway_status text,
  gateway_detailed_status text,
  response_code text,
  detailed_response_code text,
  verified_at timestamptz,
  last_checked_at timestamptz,
  diagnostics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_attempts_order_idx on public.payment_attempts (order_id, created_at desc);
alter table public.payment_attempts enable row level security;
revoke all on public.payment_attempts from public, anon, authenticated;
grant all on public.payment_attempts to service_role;

-- ---------------------------------------------------------------------------
-- Atomic checkout: COD unchanged; 'card' requires payment_environment test|live (TEST never consumes stock).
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
  v_method text := coalesce(p->>'payment_method', '');
  v_env text := nullif(p->>'payment_environment', '');
  v_test boolean := false;
begin
  if v_method not in ('cod', 'card') then raise exception 'PAYMENT_UNSUPPORTED'; end if;
  if v_method = 'card' then
    -- Card orders come only from the trusted server with an explicit gateway environment.
    if v_env is null or v_env not in ('test', 'live') then raise exception 'PAYMENT_UNSUPPORTED'; end if;
    v_test := v_env = 'test';
  elsif v_env is not null then
    raise exception 'PAYMENT_UNSUPPORTED';
  end if;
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
      'total_piastres', o.total_piastres, 'replayed', true, 'payment_method', o.payment_method,
      'is_test', o.is_test, 'payment_status', o.payment_status)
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
      -- Sandbox (TEST) card orders validate stock but never consume it.
      if not v_test then
        update public.product_variants set stock = stock - v_line.qty where id = v_var.id;
      end if;
    else
      if v_prod.in_stock is false then raise exception 'STOCK_UNAVAILABLE'; end if;
      v_avail := coalesce(v_prod.stock_count, v_prod.stock);
      if v_avail is null or v_avail < v_line.qty then raise exception 'STOCK_UNAVAILABLE'; end if;
      v_unit := round(coalesce(v_prod.price, v_prod.price_egp, 0) * 100)::bigint;
      if not v_test then
        update public.products set
          stock = case when stock is not null then stock - v_line.qty else stock end,
          stock_count = case when stock_count is not null then stock_count - v_line.qty else stock_count end,
          in_stock = case when v_avail - v_line.qty <= 0 then false else in_stock end
        where id = v_prod.id;
      end if;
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
      reference, subtotal_piastres, shipping_piastres, total_piastres, idempotency_key_hash,
      is_test, payment_provider, payment_status, payment_environment)
  values (
    left(trim(coalesce(v_cust->>'first_name', '') || ' ' || coalesce(v_cust->>'last_name', '')), 160),
    left(v_cust->>'first_name', 80), left(v_cust->>'last_name', 80), left(v_cust->>'phone', 20),
    nullif(left(v_cust->>'email', 120), ''), left(v_cust->>'address', 750), left(v_cust->>'city', 80),
    nullif(left(v_cust->>'area', 120), ''), nullif(left(v_cust->>'notes', 2000), ''),
    v_method, v_subtotal / 100.0, v_shipping / 100.0, v_total / 100.0, 'pending', v_item_count,
    v_ref, v_subtotal, v_shipping, v_total, v_key_hash,
    v_test, case when v_method = 'card' then 'geidea' end,
    case when v_method = 'card' then 'awaiting_payment' end, v_env)
  returning id::text into v_order_id;

  insert into public.order_items (order_id, product_id, variant_id, sku, product_name, product_name_ar,
      quantity, unit_price, line_total, image_url, unit_price_piastres, line_total_piastres)
  select v_order_id, product_id, variant_id, sku, name_en, name_ar, qty,
         unit_piastres / 100.0, unit_piastres * qty / 100.0, image_url, unit_piastres, unit_piastres * qty
  from _co_items;

  if not v_test then
    insert into public.inventory_movements (product_id, variant_id, delta, reason, order_id)
    select product_id, variant_id, -qty, 'sale', v_order_id from _co_items;
  end if;
  insert into public.order_status_history (order_id, from_status, to_status, reason)
    values (v_order_id, null, 'pending', case when v_method = 'card'
      then 'order created, awaiting ' || v_env || ' card payment' else 'order created' end);
  update public.checkout_idempotency set order_id = v_order_id where key_hash = v_key_hash;

  return jsonb_build_object('order_id', v_order_id, 'reference', v_ref, 'subtotal_piastres', v_subtotal,
    'shipping_piastres', v_shipping, 'total_piastres', v_total, 'replayed', false,
    'payment_method', v_method, 'is_test', v_test,
    'payment_status', case when v_method = 'card' then 'awaiting_payment' end);
end $$;


revoke all on function public.create_order_atomic(jsonb) from public, anon, authenticated;
grant execute on function public.create_order_atomic(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Order status state machine. Unchanged for COD, plus:
--  * card orders cannot move forward until the payment is verified (PAYMENT_NOT_VERIFIED);
--  * TEST orders can only be cancelled (never fulfilled);
--  * cancelling restores stock only when the order actually consumed stock ('sale' movements, not yet restored).
-- ---------------------------------------------------------------------------
create or replace function public.transition_order_status(p_order_id text, p_to text, p_actor uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_method text;
  v_pay text;
  v_test boolean;
  v_it record;
begin
  select status, coalesce(payment_method, 'cod'), payment_status, coalesce(is_test, false)
    into v_from, v_method, v_pay, v_test
    from public.orders where id::text = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if not (
    (v_from = 'pending' and p_to in ('confirmed', 'cancelled'))
    or (v_from = 'confirmed' and p_to in ('processing', 'shipped', 'cancelled'))
    or (v_from = 'processing' and p_to in ('shipped', 'cancelled'))
    or (v_from = 'shipped' and p_to in ('delivered', 'cancelled'))
    or (v_from = 'delivered' and p_to = 'refunded')
  ) then
    raise exception 'TRANSITION_NOT_ALLOWED';
  end if;
  if p_to <> 'cancelled' and v_test then raise exception 'TRANSITION_NOT_ALLOWED'; end if;
  if p_to <> 'cancelled' and v_method = 'card' and coalesce(v_pay, '') <> 'paid' then
    raise exception 'PAYMENT_NOT_VERIFIED';
  end if;

  if p_to = 'cancelled' and exists (
    select 1 from public.inventory_movements where order_id = p_order_id and reason = 'sale'
  ) and not exists (
    select 1 from public.inventory_movements where order_id = p_order_id and reason = 'cancel_restore'
  ) then
    for v_it in select product_id, variant_id, sum(quantity)::int as qty
                from public.order_items where order_id = p_order_id group by 1, 2 order by 1, 2 loop
      if v_it.variant_id is not null then
        update public.product_variants set stock = coalesce(stock, 0) + v_it.qty where id::text = v_it.variant_id;
      else
        update public.products set
          stock = case when stock is not null then stock + v_it.qty else stock end,
          stock_count = case when stock_count is not null then stock_count + v_it.qty else stock_count end,
          in_stock = true
        where id::text = v_it.product_id;
      end if;
      insert into public.inventory_movements (product_id, variant_id, delta, reason, order_id, actor)
        values (v_it.product_id, v_it.variant_id, v_it.qty, 'cancel_restore', p_order_id, p_actor);
    end loop;
  end if;

  update public.orders set status = p_to where id::text = p_order_id;
  if p_to = 'cancelled' and v_method = 'card' and v_pay = 'awaiting_payment' then
    update public.orders set payment_status = 'cancelled' where id::text = p_order_id;
  end if;
  insert into public.order_status_history (order_id, from_status, to_status, reason, actor)
    values (p_order_id, v_from, p_to, left(p_reason, 500), p_actor);
  return jsonb_build_object('order_id', p_order_id, 'from', v_from, 'to', p_to);
end $$;

revoke all on function public.transition_order_status(text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.transition_order_status(text, text, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Records a gateway result for one attempt. Idempotent: a repeated or late result never pays twice,
-- never un-pays a paid attempt and never touches stock. 'paid' must come from a server-to-server
-- verified gateway lookup and must match the attempt amount, the order total and EGP exactly.
-- p: { attempt_id, outcome: paid|failed|cancelled|expired|pending, amount_piastres?, currency?,
--      gateway_order_id?, gateway_status?, gateway_detailed_status?, response_code?, detailed_response_code?,
--      diagnostics? }
-- Returns { attempt_status, order_payment_status, newly_paid }
-- Errors: ATTEMPT_NOT_FOUND, OUTCOME_INVALID, AMOUNT_MISMATCH
-- ---------------------------------------------------------------------------
create or replace function public.apply_card_payment_result(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_att public.payment_attempts%rowtype;
  v_ord record;
  v_outcome text := coalesce(p->>'outcome', '');
  v_newly boolean := false;
  v_pay text;
begin
  if v_outcome not in ('paid', 'failed', 'cancelled', 'expired', 'pending') then raise exception 'OUTCOME_INVALID'; end if;
  select * into v_att from public.payment_attempts where id::text = p->>'attempt_id' for update;
  if not found then raise exception 'ATTEMPT_NOT_FOUND'; end if;
  select id::text as id, status, total_piastres, payment_status, payment_environment
    into v_ord from public.orders where id::text = v_att.order_id for update;
  if not found then raise exception 'ATTEMPT_NOT_FOUND'; end if;

  update public.payment_attempts set
    gateway_order_id = coalesce(nullif(left(p->>'gateway_order_id', 80), ''), gateway_order_id),
    gateway_status = coalesce(nullif(left(p->>'gateway_status', 60), ''), gateway_status),
    gateway_detailed_status = coalesce(nullif(left(p->>'gateway_detailed_status', 120), ''), gateway_detailed_status),
    response_code = coalesce(nullif(left(p->>'response_code', 20), ''), response_code),
    detailed_response_code = coalesce(nullif(left(p->>'detailed_response_code', 20), ''), detailed_response_code),
    diagnostics = diagnostics || coalesce(p->'diagnostics', '{}'::jsonb),
    last_checked_at = now(), updated_at = now()
  where id = v_att.id;

  if v_att.status = 'paid' then
    -- Already applied: duplicate callback / reload / retry.
    return jsonb_build_object('attempt_status', 'paid', 'order_payment_status', v_ord.payment_status, 'newly_paid', false);
  end if;

  if v_outcome = 'paid' then
    if (p->>'amount_piastres') is null or (p->>'amount_piastres') !~ '^[0-9]{1,12}$'
       or (p->>'amount_piastres')::bigint <> v_att.amount_piastres
       or v_att.amount_piastres <> v_ord.total_piastres
       or coalesce(p->>'currency', '') <> 'EGP'
       or v_att.environment is distinct from v_ord.payment_environment then
      update public.payment_attempts set status = 'error',
        diagnostics = diagnostics || jsonb_build_object('amount_mismatch', true) where id = v_att.id;
      return jsonb_build_object('attempt_status', 'error', 'order_payment_status', v_ord.payment_status,
        'newly_paid', false, 'error', 'AMOUNT_MISMATCH');
    end if;
    update public.payment_attempts set status = 'paid', verified_at = now() where id = v_att.id;
    if v_ord.payment_status = 'awaiting_payment' and v_ord.status <> 'cancelled' then
      v_pay := 'paid';
      v_newly := true;
      update public.orders set payment_status = 'paid', paid_at = now(), payment_reference = v_att.merchant_reference,
        gateway_order_id = coalesce(nullif(left(p->>'gateway_order_id', 80), ''), v_att.gateway_order_id)
      where id::text = v_ord.id;
      insert into public.order_status_history (order_id, from_status, to_status, reason)
        values (v_ord.id, v_ord.status, v_ord.status,
          left('card payment verified (' || v_att.environment || ', ' || v_att.merchant_reference || ')', 500));
    else
      -- Paid after the order was released/cancelled, or a second paid attempt: keep the money visible for review.
      v_pay := 'needs_review';
      update public.orders set payment_status = 'needs_review',
        gateway_order_id = coalesce(gateway_order_id, nullif(left(p->>'gateway_order_id', 80), ''))
      where id::text = v_ord.id;
      insert into public.order_status_history (order_id, from_status, to_status, reason)
        values (v_ord.id, v_ord.status, v_ord.status,
          left('card payment received while order payment was ' || coalesce(v_ord.payment_status, '?')
            || ' - needs review/refund (' || v_att.merchant_reference || ')', 500));
    end if;
    return jsonb_build_object('attempt_status', 'paid', 'order_payment_status', v_pay, 'newly_paid', v_newly);
  end if;

  if v_outcome = 'pending' then
    update public.payment_attempts set status = 'pending' where id = v_att.id and status = 'created';
  else
    update public.payment_attempts set status = v_outcome where id = v_att.id and status in ('created', 'pending', 'error');
  end if;
  select status into v_pay from public.payment_attempts where id = v_att.id;
  return jsonb_build_object('attempt_status', v_pay, 'order_payment_status', v_ord.payment_status, 'newly_paid', false);
end $$;

revoke all on function public.apply_card_payment_result(jsonb) from public, anon, authenticated;
grant execute on function public.apply_card_payment_result(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Releases an unpaid card order (cancels it; reserved stock returns via transition_order_status) only when
-- no attempt is paid or still open. The server calls this after confirming with the gateway.
-- Returns true when released. Errors: ORDER_NOT_FOUND
-- ---------------------------------------------------------------------------
create or replace function public.release_unpaid_card_order(p_order_id text, p_outcome text, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ord record;
begin
  select id::text as id, status, payment_status, coalesce(payment_method, 'cod') as payment_method
    into v_ord from public.orders where id::text = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_ord.payment_method <> 'card' or v_ord.payment_status is distinct from 'awaiting_payment' or v_ord.status <> 'pending' then
    return false;
  end if;
  if exists (select 1 from public.payment_attempts where order_id = p_order_id
             and status in ('paid', 'created', 'pending')) then
    return false;
  end if;
  perform public.transition_order_status(p_order_id, 'cancelled', null, left(coalesce(p_reason, 'card payment not completed'), 500));
  update public.orders set payment_status = case when p_outcome in ('failed', 'expired', 'cancelled') then p_outcome else 'expired' end
    where id::text = p_order_id;
  return true;
end $$;

revoke all on function public.release_unpaid_card_order(text, text, text) from public, anon, authenticated;
grant execute on function public.release_unpaid_card_order(text, text, text) to service_role;
