-- homeX launch foundation: atomic COD checkout, idempotency, stock movements,
-- order status state machine, staff profiles, store settings, RLS.
--
-- ADDITIVE to the legacy catalog tables (products, product_variants, orders, order_items),
-- which must exist first (see supabase/migrations/README.md). Money: the legacy catalog columns
-- are EGP numeric; checkout converts to integer piastres, stores both, and trusts only piastres.
--
-- Stock policy implemented (pending owner decision D1): DEDUCT AT ORDER CREATION, RESTORE ON CANCEL.
-- Untracked stock (NULL) is NOT orderable.

-- ---------------------------------------------------------------------------
-- Staff & settings
-- ---------------------------------------------------------------------------
create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'employee')),
  display_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_permissions (
  user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  capability text not null check (capability in (
    'catalog.read', 'catalog.edit_draft', 'catalog.publish', 'inventory.adjust',
    'orders.read', 'orders.transition', 'customer_pii.read', 'homepage.edit', 'media.approve')),
  primary key (user_id, capability)
);

create table if not exists public.store_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Order extensions (legacy columns stay; piastres columns are authoritative)
-- ---------------------------------------------------------------------------
alter table public.orders
  add column if not exists reference text,
  add column if not exists subtotal_piastres bigint,
  add column if not exists shipping_piastres bigint,
  add column if not exists total_piastres bigint,
  add column if not exists idempotency_key_hash text;

alter table public.order_items
  add column if not exists variant_id text,
  add column if not exists sku text,
  add column if not exists unit_price_piastres bigint,
  add column if not exists line_total_piastres bigint;

create unique index if not exists orders_reference_key on public.orders (reference) where reference is not null;
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);

alter table public.orders drop constraint if exists orders_piastres_check;
alter table public.orders add constraint orders_piastres_check check (
  subtotal_piastres is null
  or (subtotal_piastres >= 0 and shipping_piastres >= 0 and total_piastres = subtotal_piastres + shipping_piastres));

alter table public.order_items drop constraint if exists order_items_piastres_check;
alter table public.order_items add constraint order_items_piastres_check check (
  unit_price_piastres is null
  or (unit_price_piastres > 0 and quantity > 0 and line_total_piastres = unit_price_piastres * quantity));

create table if not exists public.checkout_idempotency (
  key_hash text primary key,
  request_hash text not null,
  order_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.order_status_history (
  id bigserial primary key,
  order_id text not null,
  from_status text,
  to_status text not null,
  reason text,
  actor uuid,
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table if not exists public.inventory_movements (
  id bigserial primary key,
  product_id text not null,
  variant_id text,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('sale', 'cancel_restore', 'adjustment', 'receipt')),
  order_id text,
  actor uuid,
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_target_idx on public.inventory_movements (product_id, variant_id, created_at);

create table if not exists public.admin_audit_log (
  id bigserial primary key,
  actor uuid,
  action text not null,
  record_table text,
  record_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- Append-only guards
create or replace function public.forbid_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'append-only table: % not allowed', tg_op;
end $$;

drop trigger if exists order_status_history_append_only on public.order_status_history;
create trigger order_status_history_append_only before update or delete on public.order_status_history
  for each row execute function public.forbid_mutation();
drop trigger if exists inventory_movements_append_only on public.inventory_movements;
create trigger inventory_movements_append_only before update or delete on public.inventory_movements
  for each row execute function public.forbid_mutation();
drop trigger if exists admin_audit_log_append_only on public.admin_audit_log;
create trigger admin_audit_log_append_only before update or delete on public.admin_audit_log
  for each row execute function public.forbid_mutation();

-- order_items are immutable snapshots
create or replace function public.forbid_order_item_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'order_items are immutable';
end $$;
drop trigger if exists order_items_immutable on public.order_items;
create trigger order_items_immutable before update or delete on public.order_items
  for each row execute function public.forbid_order_item_change();

-- ---------------------------------------------------------------------------
-- Atomic checkout
-- p: { idempotency_key, customer:{first_name,last_name,phone,email,address,city,area,notes},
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

  v_shipping := case
    when (v_delivery->>'free_over_piastres') is not null and v_subtotal >= (v_delivery->>'free_over_piastres')::bigint then 0
    else (v_delivery->>'flat_fee_piastres')::bigint end;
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

-- ---------------------------------------------------------------------------
-- Order status state machine (restores stock when cancelled before delivery)
-- ---------------------------------------------------------------------------
create or replace function public.transition_order_status(p_order_id text, p_to text, p_actor uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_it record;
begin
  select status into v_from from public.orders where id::text = p_order_id for update;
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

  if p_to = 'cancelled' then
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
  insert into public.order_status_history (order_id, from_status, to_status, reason, actor)
    values (p_order_id, v_from, p_to, left(p_reason, 500), p_actor);
  return jsonb_build_object('order_id', p_order_id, 'from', v_from, 'to', p_to);
end $$;

-- Execute only for the trusted server role; never for browser roles.
revoke all on function public.create_order_atomic(jsonb) from public, anon, authenticated;
revoke all on function public.transition_order_status(text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.create_order_atomic(jsonb) to service_role;
grant execute on function public.transition_order_status(text, text, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- RLS: new tables are server-only; staff may read own profile.
-- (Legacy catalog/order table policies are applied in the baseline migration.)
-- ---------------------------------------------------------------------------
alter table public.staff_profiles enable row level security;
alter table public.staff_permissions enable row level security;
alter table public.store_settings enable row level security;
alter table public.checkout_idempotency enable row level security;
alter table public.order_status_history enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on public.staff_profiles, public.staff_permissions, public.store_settings,
  public.checkout_idempotency, public.order_status_history, public.inventory_movements,
  public.admin_audit_log from anon, authenticated;
grant select on public.staff_profiles to authenticated;
grant select on public.staff_permissions to authenticated;

drop policy if exists staff_read_own_profile on public.staff_profiles;
create policy staff_read_own_profile on public.staff_profiles for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists staff_read_own_permissions on public.staff_permissions;
create policy staff_read_own_permissions on public.staff_permissions for select to authenticated
  using (user_id = (select auth.uid()));

-- Public-safe delivery setting reads go through the server; no anon policy on store_settings.
