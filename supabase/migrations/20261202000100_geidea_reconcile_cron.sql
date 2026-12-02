-- Automatic Geidea reconciliation: every 10 minutes, ONLY while a card order is awaiting payment, pg_net calls the
-- secured Vercel route /api/payments/geidea/reconcile (which verifies with Geidea and releases stale reservations).
-- The bearer secret lives in Supabase Vault ('geidea_reconcile_secret') and Vercel env GEIDEA_RECONCILE_SECRET;
-- it is never stored in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'geidea-reconcile';

select cron.schedule('geidea-reconcile', '*/10 * * * *', $job$
  select net.http_post(
    url := 'https://www.homex-eg.com/api/payments/geidea/reconcile',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'geidea_reconcile_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (
    select 1 from public.orders
    where payment_method = 'card' and payment_status = 'awaiting_payment' and created_at < now() - interval '2 minutes'
  )
  and exists (select 1 from vault.decrypted_secrets where name = 'geidea_reconcile_secret');
$job$);
