-- Price Intelligence: durable research state, evidence and job queue for market price comparisons.
-- Additive only. Service-role access only (RLS on, no anon/authenticated policies). Published comparisons stay in
-- store_settings 'market_comparisons' (read by the storefront); these tables hold research state and evidence.

create table if not exists public.price_research_items (
  product_id uuid primary key references public.products(id) on delete cascade,
  sku text not null,
  status text not null default 'queued' check (status in
    ('queued','in_progress','verified','no_match','not_cheaper','model_mismatch','evidence_blocked','outlier','expired','needs_recheck','failed')),
  reason text,
  selected jsonb,              -- { retailer, url, price, observed_at, savings_egp, savings_pct }
  evidence_count int not null default 0,
  last_researched_at timestamptz,
  last_verified_at timestamptz,
  next_research_at timestamptz,
  attempts int not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists price_research_items_status_idx on public.price_research_items (status);
create index if not exists price_research_items_next_idx on public.price_research_items (next_research_at);

create table if not exists public.price_research_observations (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  source text not null,
  url text not null check (char_length(url) <= 1000),
  title text check (char_length(title) <= 600),
  brand text,
  model text,
  variant text,
  price numeric(12,2),
  currency text not null default 'EGP',
  available boolean,
  warranty text,
  observed_at timestamptz not null default now(),
  observed_day date not null default ((now() at time zone 'utc')::date),
  status text not null check (status in ('verified','rejected','blocked')),
  reasons text[] not null default '{}',
  method text,                 -- shopify_feed | woo_store_api | product_page_jsonld | owner_manual | import
  created_at timestamptz not null default now()
);
create index if not exists price_research_obs_product_idx on public.price_research_observations (product_id, observed_at desc);
-- One row per product + url + observation day (idempotent re-runs within a day).
create unique index if not exists price_research_obs_dedupe on public.price_research_observations (product_id, url, observed_day);

create table if not exists public.price_research_candidates (
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null check (char_length(url) <= 1000),
  source text not null,
  discovered_via text,
  created_at timestamptz not null default now(),
  primary key (product_id, url)
);

create table if not exists public.price_research_jobs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('research','discover')),
  product_id uuid references public.products(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  priority int not null default 5,          -- lower runs first: 1 expiring, 2 new, 3 unresolved, 4 retry
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_after timestamptz not null default now(),
  lease_until timestamptz,
  leased_by text,
  last_error text,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists price_research_jobs_pick_idx on public.price_research_jobs (status, priority, run_after);
-- At most one open job per product and kind (duplicate prevention).
create unique index if not exists price_research_jobs_one_open on public.price_research_jobs (kind, coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('queued','running');

alter table public.price_research_items enable row level security;
alter table public.price_research_observations enable row level security;
alter table public.price_research_candidates enable row level security;
alter table public.price_research_jobs enable row level security;
revoke all on public.price_research_items, public.price_research_observations, public.price_research_candidates, public.price_research_jobs from anon, authenticated;
grant all on public.price_research_items, public.price_research_observations, public.price_research_candidates, public.price_research_jobs to service_role;

-- Atomically lease up to p_limit due jobs (skip locked rows, so concurrent workers never take the same job).
-- Expired leases are reclaimed first (dead-job recovery).
create or replace function public.price_research_lease(p_worker text, p_limit int, p_lease_seconds int)
returns setof public.price_research_jobs
language plpgsql security definer set search_path = '' as $$
begin
  update public.price_research_jobs
     set status = case when attempts >= max_attempts then 'failed' else 'queued' end,
         lease_until = null, leased_by = null, last_error = coalesce(last_error, 'lease expired'), updated_at = now()
   where status = 'running' and lease_until < now();
  return query
  update public.price_research_jobs j
     set status = 'running', leased_by = p_worker, lease_until = now() + make_interval(secs => p_lease_seconds),
         attempts = j.attempts + 1, updated_at = now()
   where j.id in (
     select id from public.price_research_jobs
      where status = 'queued' and run_after <= now()
      order by priority, run_after, id
      limit greatest(1, least(p_limit, 200))
      for update skip locked)
  returning j.*;
end $$;
revoke all on function public.price_research_lease(text, int, int) from public, anon, authenticated;
grant execute on function public.price_research_lease(text, int, int) to service_role;
