-- Removes ONLY verification data: orders named 'TEST ORDER' (or is_test), their lines/history/movements/idempotency rows, and TEST-* products.
-- Append-only triggers are disabled for the duration of this transaction and re-enabled before commit.
begin;
alter table public.order_items disable trigger order_items_immutable;
alter table public.order_status_history disable trigger order_status_history_append_only;
alter table public.inventory_movements disable trigger inventory_movements_append_only;
alter table public.admin_audit_log disable trigger admin_audit_log_append_only;
create temp table _t_orders as select id::text oid from public.orders where is_test or customer_name = 'TEST ORDER';
create temp table _t_prods as select id::text pid from public.products where sku like 'TEST-%';
delete from public.checkout_idempotency where order_id in (select oid from _t_orders);
delete from public.order_status_history where order_id in (select oid from _t_orders);
delete from public.inventory_movements where order_id in (select oid from _t_orders) or product_id in (select pid from _t_prods);
delete from public.order_items where order_id in (select oid from _t_orders);
delete from public.orders where id::text in (select oid from _t_orders);
delete from public.admin_audit_log where record_id in (select pid from _t_prods);
delete from public.products where sku like 'TEST-%';
alter table public.order_items enable trigger order_items_immutable;
alter table public.order_status_history enable trigger order_status_history_append_only;
alter table public.inventory_movements enable trigger inventory_movements_append_only;
alter table public.admin_audit_log enable trigger admin_audit_log_append_only;
commit;
select (select count(*) from orders) orders, (select count(*) from products where sku like 'TEST-%') test_products;
