-- Run manually in Supabase SQL editor before relying on catalog import fields.
-- Safe to re-run: uses IF NOT EXISTS.

alter table public.products add column if not exists brand text;
alter table public.products add column if not exists model text;
alter table public.products add column if not exists subcategory text;
alter table public.products add column if not exists market_price numeric;
alter table public.products add column if not exists price_strategy text;
alter table public.products add column if not exists pricing_warning boolean default false;
alter table public.products add column if not exists image_status text;
alter table public.products add column if not exists image_quality text;
alter table public.products add column if not exists needs_review boolean default false;
alter table public.products add column if not exists reference_source text;
alter table public.products add column if not exists reference_url text;
alter table public.products add column if not exists image_source_url text;
