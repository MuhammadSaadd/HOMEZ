-- Manual run in Supabase SQL Editor (safe to re-run).
-- Extends catalog with structured enrichment fields.

alter table public.products add column if not exists specifications jsonb default '{}'::jsonb;
alter table public.products add column if not exists key_features jsonb default '[]'::jsonb;
alter table public.products add column if not exists warranty_note text;
alter table public.products add column if not exists compatibility text;
