-- OPERATIONS SCRIPT (not a migration; do not auto-apply). Run only at the coordinated activation step.
-- Re-opens the database layer of checkout. Revert with ops/disable_ordering.sql.
grant execute on function public.create_order_atomic(jsonb) to service_role;
