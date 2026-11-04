-- Compare-at prices, homepage promotional banners, and the transactional CSV catalogue import.
-- Additive only: no existing rows are modified (old_price/old_price_egp are null for every product today).

-- ---------------------------------------------------------------------------
-- Compare-at price (old_price_egp). Optional; when set it must be a genuine higher original price.
-- ---------------------------------------------------------------------------
create or replace function public.products_compare_at_sync() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.old_price_egp is distinct from old.old_price_egp then
    new.old_price := new.old_price_egp;
  end if;
  return new;
end $$;
drop trigger if exists products_compare_at_sync on public.products;
create trigger products_compare_at_sync before insert or update on public.products
  for each row execute function public.products_compare_at_sync();

alter table public.products drop constraint if exists products_compare_at_valid;
alter table public.products add constraint products_compare_at_valid check (
  old_price_egp is null
  or (old_price_egp > 0 and old_price_egp < 100000000 and (price is null or old_price_egp > price))
);

-- ---------------------------------------------------------------------------
-- Homepage promotional banners (owner-managed; public read of live slides only)
-- ---------------------------------------------------------------------------
create table if not exists public.homepage_banners (
  id uuid primary key default gen_random_uuid(),
  title_en text not null default '' check (char_length(title_en) <= 120),
  title_ar text not null default '' check (char_length(title_ar) <= 120),
  subtitle_en text not null default '' check (char_length(subtitle_en) <= 240),
  subtitle_ar text not null default '' check (char_length(subtitle_ar) <= 240),
  cta_label_en text not null default '' check (char_length(cta_label_en) <= 40),
  cta_label_ar text not null default '' check (char_length(cta_label_ar) <= 40),
  cta_href text not null default '' check (char_length(cta_href) <= 500),
  desktop_image text not null check (char_length(desktop_image) between 1 and 1000),
  mobile_image text check (mobile_image is null or char_length(mobile_image) <= 1000),
  sort_order int not null default 0,
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists homepage_banners_live_idx on public.homepage_banners (sort_order) where is_active;

drop trigger if exists homepage_banners_touch on public.homepage_banners;
create trigger homepage_banners_touch before update on public.homepage_banners
  for each row execute function public.touch_updated_at();

alter table public.homepage_banners enable row level security;
revoke all on public.homepage_banners from anon, authenticated;
grant all on public.homepage_banners to service_role;
grant select on public.homepage_banners to anon, authenticated;
drop policy if exists homepage_banners_public_read on public.homepage_banners;
create policy homepage_banners_public_read on public.homepage_banners for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));

-- ---------------------------------------------------------------------------
-- CSV catalogue import: one call = one transaction. Rows are validated by the server first; this function
-- re-checks structure, writes only whitelisted columns, and routes every stock change through adjust_stock
-- so inventory_movements + admin_audit_log stay complete. Any failure rolls back the whole import.
-- ---------------------------------------------------------------------------
create or replace function public.apply_catalog_import(p_ops jsonb, p_actor uuid, p_file text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb;
  f jsonb;
  v_id uuid;
  v_ins int := 0;
  v_upd int := 0;
  v_stock int := 0;
begin
  if p_actor is null then raise exception 'ACTOR_REQUIRED'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 2000 then raise exception 'BAD_PAYLOAD'; end if;

  for o in select value from jsonb_array_elements(p_ops) loop
    f := coalesce(o->'fields', '{}'::jsonb);
    if o->>'op' = 'insert' then
      if coalesce(f->>'sku', '') = '' or coalesce(f->>'name_en', '') = '' then raise exception 'INSERT_NEEDS_SKU_AND_NAME'; end if;
      insert into public.products (
        sku, model, brand, name, name_en, name_ar, category, category_en, category_slug, category_parent, subcategory,
        price, old_price_egp, description, description_en, description_ar, specifications, key_features,
        image, image_url, images, is_featured, featured_homepage,
        is_active, client_approved, stock, stock_count, in_stock, price_strategy, needs_review
      ) values (
        f->>'sku', f->>'model', f->>'brand', f->>'name_en', f->>'name_en', nullif(f->>'name_ar', ''),
        f->>'subcategory', f->>'subcategory', f->>'category_slug', f->>'category_parent', f->>'subcategory',
        (f->>'price')::numeric, (f->>'old_price_egp')::numeric,
        f->>'description_en', f->>'description_en', nullif(f->>'description_ar', ''),
        f->'specifications', f->'key_features',
        f->'images'->>0, f->'images'->>0, f->'images',
        coalesce((f->>'is_featured')::boolean, false), coalesce((f->>'is_featured')::boolean, false),
        false, false, 0, 0, false,
        case when coalesce((f->>'price')::numeric, 0) > 0 then 'fixed' else 'pending' end, true
      ) returning id into v_id;
      v_ins := v_ins + 1;
    elsif o->>'op' = 'update' then
      v_id := (o->>'id')::uuid;
      update public.products p set
        sku = case when f ? 'sku' then f->>'sku' else p.sku end,
        model = case when f ? 'model' then f->>'model' else p.model end,
        brand = case when f ? 'brand' then f->>'brand' else p.brand end,
        name = case when f ? 'name_en' then f->>'name_en' else p.name end,
        name_en = case when f ? 'name_en' then f->>'name_en' else p.name_en end,
        name_ar = case when f ? 'name_ar' then nullif(f->>'name_ar', '') else p.name_ar end,
        category_slug = case when f ? 'category_slug' then f->>'category_slug' else p.category_slug end,
        category_parent = case when f ? 'category_parent' then f->>'category_parent' else p.category_parent end,
        subcategory = case when f ? 'subcategory' then f->>'subcategory' else p.subcategory end,
        category = case when f ? 'subcategory' then f->>'subcategory' else p.category end,
        category_en = case when f ? 'subcategory' then f->>'subcategory' else p.category_en end,
        price = case when f ? 'price' then (f->>'price')::numeric else p.price end,
        old_price_egp = case when f ? 'old_price_egp' then (f->>'old_price_egp')::numeric else p.old_price_egp end,
        description = case when f ? 'description_en' then f->>'description_en' else p.description end,
        description_en = case when f ? 'description_en' then f->>'description_en' else p.description_en end,
        description_ar = case when f ? 'description_ar' then nullif(f->>'description_ar', '') else p.description_ar end,
        specifications = case when f ? 'specifications' then f->'specifications' else p.specifications end,
        key_features = case when f ? 'key_features' then f->'key_features' else p.key_features end,
        images = case when f ? 'images' then f->'images' else p.images end,
        image = case when f ? 'images' then f->'images'->>0 else p.image end,
        image_url = case when f ? 'images' then f->'images'->>0 else p.image_url end,
        is_featured = case when f ? 'is_featured' then (f->>'is_featured')::boolean else p.is_featured end,
        featured_homepage = case when f ? 'is_featured' then (f->>'is_featured')::boolean else p.featured_homepage end,
        is_active = case when f ? 'is_active' then (f->>'is_active')::boolean else p.is_active end,
        client_approved = case when f ? 'client_approved' then (f->>'client_approved')::boolean else p.client_approved end
      where p.id = v_id and p.deleted_at is null;
      if not found then raise exception 'NOT_FOUND:%', v_id; end if;
      v_upd := v_upd + 1;
    else
      raise exception 'BAD_OP';
    end if;

    if o ? 'stock' and jsonb_typeof(o->'stock') = 'number' then
      perform public.adjust_stock(v_id, null, (o->>'stock')::int, p_actor, 'CSV import: ' || left(coalesce(p_file, ''), 120));
      v_stock := v_stock + 1;
    end if;
  end loop;

  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (p_actor, 'catalog.csv_import', 'products', null,
            jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'stock_changes', v_stock, 'file', left(coalesce(p_file, ''), 200)));
  return jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'stock_changes', v_stock);
end $$;

revoke all on function public.apply_catalog_import(jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_catalog_import(jsonb, uuid, text) to service_role;
