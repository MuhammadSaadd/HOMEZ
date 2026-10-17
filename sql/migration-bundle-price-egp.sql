-- Optional bundle total price for storefront bundle cards (run once in Supabase SQL editor).
alter table public.bundles add column if not exists bundle_price_egp numeric(12,2);
