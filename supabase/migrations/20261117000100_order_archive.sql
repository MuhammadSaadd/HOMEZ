-- Soft archive for orders (owner-only, via the trusted server). Archiving hides an order from the active
-- list only: it never touches status, stock, totals, order_items, history or inventory_movements.
alter table public.orders
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid;

-- Returns the new archived_at (null when restored). Errors: ORDER_NOT_FOUND, ARCHIVE_UNCHANGED.
create or replace function public.set_order_archived(p_order_id uuid, p_archived boolean, p_actor uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was timestamptz;
  v_now timestamptz;
begin
  select archived_at into v_was from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if (v_was is not null) = p_archived then raise exception 'ARCHIVE_UNCHANGED'; end if;

  v_now := case when p_archived then now() else null end;
  update public.orders
     set archived_at = v_now,
         archived_by = case when p_archived then p_actor else null end
   where id = p_order_id;

  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
  values (p_actor, case when p_archived then 'order.archive' else 'order.restore' end, 'orders', p_order_id::text,
          jsonb_build_object('previous_archived_at', v_was));
  return v_now;
end $$;

revoke all on function public.set_order_archived(uuid, boolean, uuid) from public, anon, authenticated;
grant execute on function public.set_order_archived(uuid, boolean, uuid) to service_role;
