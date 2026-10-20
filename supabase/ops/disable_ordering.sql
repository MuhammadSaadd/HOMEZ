-- Emergency stop: closes the database layer of checkout.
revoke execute on function public.create_order_atomic(jsonb) from service_role;
