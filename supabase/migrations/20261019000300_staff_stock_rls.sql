-- Stock adjustment with audit trail + staff-aware read policies.
-- Staff roles: owner (all) and employee = "moderator" (read catalog/orders, adjust stock only).

create or replace function public.adjust_stock(p_product_id uuid, p_variant_id uuid, p_new_stock int, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old int;
begin
  if p_new_stock is null or p_new_stock < 0 then raise exception 'INVALID_STOCK'; end if;
  if p_variant_id is not null then
    select stock into v_old from public.product_variants where id = p_variant_id and product_id = p_product_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update public.product_variants set stock = p_new_stock where id = p_variant_id;
  else
    select coalesce(stock_count, stock) into v_old from public.products where id = p_product_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update public.products set stock = p_new_stock, stock_count = p_new_stock,
      in_stock = (p_new_stock > 0) where id = p_product_id;
  end if;
  if coalesce(v_old, 0) <> p_new_stock then
    insert into public.inventory_movements (product_id, variant_id, delta, reason, actor)
      values (p_product_id::text, p_variant_id::text, p_new_stock - coalesce(v_old, 0), 'adjustment', p_actor);
  end if;
  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (p_actor, 'stock.adjust', case when p_variant_id is null then 'products' else 'product_variants' end,
            coalesce(p_variant_id, p_product_id)::text,
            jsonb_build_object('from', v_old, 'to', p_new_stock, 'reason', left(p_reason, 300)));
  return jsonb_build_object('from', v_old, 'to', p_new_stock);
end $$;

revoke all on function public.adjust_stock(uuid, uuid, int, uuid, text) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, uuid, int, uuid, text) to service_role;

-- DB-level staff capability check (never trusts user-editable JWT metadata).
create or replace function public.staff_has(p_cap text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles s
    where s.user_id = (select auth.uid()) and s.is_active
      and (s.role = 'owner' or exists (
        select 1 from public.staff_permissions p where p.user_id = s.user_id and p.capability = p_cap))
  );
$$;
revoke all on function public.staff_has(text) from public, anon;
grant execute on function public.staff_has(text) to authenticated, service_role;

-- Staff JWTs may read operational data directly; there are NO staff write grants (writes are server-side only).
grant select on public.orders, public.order_items, public.inventory_movements to authenticated;
drop policy if exists orders_staff_read on public.orders;
create policy orders_staff_read on public.orders for select to authenticated using (public.staff_has('orders.read'));
drop policy if exists order_items_staff_read on public.order_items;
create policy order_items_staff_read on public.order_items for select to authenticated using (public.staff_has('orders.read'));
drop policy if exists movements_staff_read on public.inventory_movements;
create policy movements_staff_read on public.inventory_movements for select to authenticated using (public.staff_has('inventory.adjust') or public.staff_has('orders.read'));

-- Moderator template (applied by the staff-creation script, not here):
--   role 'employee' + capabilities catalog.read, orders.read, customer_pii.read, inventory.adjust
