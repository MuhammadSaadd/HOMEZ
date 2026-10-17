alter table public.products add column if not exists is_featured boolean default false;
create index if not exists idx_products_is_featured on public.products(is_featured);
