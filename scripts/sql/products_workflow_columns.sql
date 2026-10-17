-- Manual run in Supabase SQL Editor (safe to re-run).
-- Adds workflow columns needed for admin review + manual image upload pipeline.

alter table public.products add column if not exists client_approved boolean default false;
alter table public.products add column if not exists hidden boolean default false;
alter table public.products add column if not exists needs_image boolean default true;
alter table public.products add column if not exists needs_price boolean default true;
alter table public.products add column if not exists needs_client_approval boolean default true;
alter table public.products add column if not exists manual_upload_required boolean default true;
alter table public.products add column if not exists image_status text default 'missing';
alter table public.products add column if not exists review_status text default 'pending_client_review';
alter table public.products add column if not exists source_confidence text default 'medium';
alter table public.products add column if not exists source_notes text;
alter table public.products add column if not exists expected_local_filename text;
alter table public.products add column if not exists market_lowest_price_egp numeric;
alter table public.products add column if not exists market_reference_source text;
alter table public.products add column if not exists market_reference_url text;
alter table public.products add column if not exists product_page_url text;

-- Optional review lifecycle fields.
alter table public.products add column if not exists deleted_at timestamptz;
alter table public.products add column if not exists correction_notes text;
