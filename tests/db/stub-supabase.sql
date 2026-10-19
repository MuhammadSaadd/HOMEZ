-- Test-only stand-ins for Supabase platform objects and the legacy catalog tables.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid());
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;

create table public.products (
  id uuid primary key default gen_random_uuid(), name text, name_en text, name_ar text, sku text,
  price numeric, price_egp numeric, price_strategy text, needs_price boolean, is_active boolean default true,
  client_approved boolean default false, stock int, stock_count int, in_stock boolean, image text, image_url text);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid references public.products(id),
  variant_name text, color text, size text, capacity text, price numeric, stock int, is_active boolean default true);
create table public.orders (
  id uuid primary key default gen_random_uuid(), customer_name text, first_name text, last_name text, phone text,
  email text, address text, city text, area text, notes text, payment_method text, subtotal numeric,
  shipping_fee numeric, total numeric, status text default 'pending', item_count int, created_at timestamptz default now());
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id text, product_id text, product_name text,
  product_name_ar text, quantity int, unit_price numeric, line_total numeric, image_url text);
grant all on all tables in schema public to service_role;
grant select on public.products, public.product_variants to anon, authenticated;
