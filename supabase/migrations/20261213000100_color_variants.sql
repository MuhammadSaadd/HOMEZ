-- Color variants: one product, several colors, each with its own stock, price, SKU and images.
--
-- 1. product_variants gains Arabic labels, SKU and ordering; product_images can belong to one variant.
-- 2. A product with active variants keeps stock / stock_count / in_stock equal to the sum of its active
--    variants (and price equal to the lowest variant price when every variant is priced), so listings,
--    search, badges and the cart keep reading the product row as before.
-- 3. merge_products_into_variants() turns several per-color products into one product with variants,
--    atomically, and records a snapshot so unmerge_product_variants() can undo it.
-- Re-runnable. Additive: no existing row changes until a merge is applied.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
alter table public.product_variants
  add column if not exists variant_name_ar text,
  add column if not exists color_ar text,
  add column if not exists sku text,
  add column if not exists sort_order int not null default 0,
  add column if not exists images jsonb,   -- this color's public gallery (like products.images)
  add column if not exists updated_at timestamptz not null default now();
grant select (variant_name_ar, color_ar, sku, sort_order, images) on public.product_variants to anon, authenticated;

alter table public.product_images
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
create index if not exists product_images_variant_idx on public.product_images (variant_id) where variant_id is not null;

-- Server-only: where a merged (soft-deleted) product now lives, for 301 redirects of old URLs.
alter table public.products
  add column if not exists merged_into_product_id uuid references public.products(id) on delete set null,
  add column if not exists merged_into_variant_id uuid references public.product_variants(id) on delete set null;

alter table public.inventory_movements drop constraint if exists inventory_movements_reason_check;
alter table public.inventory_movements add constraint inventory_movements_reason_check
  check (reason in ('sale', 'cancel_restore', 'adjustment', 'receipt', 'variant_merge', 'variant_unmerge'));

-- ---------------------------------------------------------------------------
-- 2. Product rollup from its variants
-- ---------------------------------------------------------------------------
-- Enforced on every product write (admin editor, batch edit, CSV/Excel import...), so no writer can leave the
-- product out of step with its colors. Named "products_a_..." so it runs before the other BEFORE triggers
-- (alphabetical), letting products_price_flags / products_compare_at_sync see the final price.
create or replace function public.products_variant_rollup_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
  v_priced int;
  v_stock int;
  v_price numeric(12,2);
begin
  select count(*), count(*) filter (where price > 0), coalesce(sum(greatest(coalesce(stock, 0), 0)), 0), min(price) filter (where price > 0)
    into v_n, v_priced, v_stock, v_price
    from public.product_variants where product_id = new.id and is_active;
  if v_n = 0 then
    -- The last color was just removed: its units went with it. Without this the product would sell again at
    -- product level with the old sum of its colors' stock. The owner sets a product stock if it sells on.
    if old.has_variants is true then
      new.stock := 0;
      new.stock_count := 0;
      new.in_stock := false;
    end if;
    new.has_variants := false;
    return new;
  end if;
  new.has_variants := true;
  new.stock := v_stock;
  new.stock_count := v_stock;
  new.in_stock := v_stock > 0;
  -- "From" price = cheapest color, only when every active color has its own price (otherwise an unpriced
  -- color falls back to the product price, which must then stay as the owner set it).
  if v_priced = v_n then
    new.price := v_price;
    if new.old_price_egp is not null and new.old_price_egp <= v_price then new.old_price_egp := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists products_a_variant_rollup on public.products;
create trigger products_a_variant_rollup before update on public.products
  for each row execute function public.products_variant_rollup_guard();

-- Re-evaluates one product after its colors change (the guard above computes the values).
create or replace function public.sync_product_variant_rollup(p_product_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.products set has_variants = has_variants where id = p_product_id;
end $$;
revoke all on function public.sync_product_variant_rollup(uuid) from public, anon, authenticated;
grant execute on function public.sync_product_variant_rollup(uuid) to service_role;

create or replace function public.product_variants_rollup_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.sync_product_variant_rollup(new.product_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.product_id is distinct from new.product_id) then
    perform public.sync_product_variant_rollup(old.product_id);
  end if;
  return null;
end $$;
drop trigger if exists product_variants_rollup on public.product_variants;
create trigger product_variants_rollup after insert or update or delete on public.product_variants
  for each row execute function public.product_variants_rollup_trigger();

create or replace function public.product_variants_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists product_variants_touch on public.product_variants;
create trigger product_variants_touch before update on public.product_variants
  for each row execute function public.product_variants_touch();

-- Product-level stock edits on a product with colors would be overwritten by the rollup: adjust a color instead.
create or replace function public.adjust_stock(p_product_id uuid, p_variant_id uuid, p_new_stock int, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old int;
begin
  if p_new_stock is null or p_new_stock < 0 then raise exception 'INVALID_STOCK'; end if;
  if p_variant_id is not null then
    select stock into v_old from public.product_variants where id = p_variant_id and product_id = p_product_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update public.product_variants set stock = p_new_stock where id = p_variant_id;
  else
    if exists (select 1 from public.product_variants where product_id = p_product_id and is_active) then
      raise exception 'VARIANT_REQUIRED';
    end if;
    select coalesce(stock_count, stock) into v_old from public.products where id = p_product_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update public.products set stock = p_new_stock, stock_count = p_new_stock,
      in_stock = (p_new_stock > 0) where id = p_product_id;
  end if;
  if coalesce(v_old, 0) <> p_new_stock then
    insert into public.inventory_movements (product_id, variant_id, delta, reason, actor)
      values (p_product_id::text, p_variant_id::text, p_new_stock - coalesce(v_old, 0), 'adjustment', p_actor);
  end if;
  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (p_actor, 'stock.adjust', case when p_variant_id is null then 'products' else 'product_variants' end,
            coalesce(p_variant_id, p_product_id)::text,
            jsonb_build_object('from', v_old, 'to', p_new_stock, 'reason', left(p_reason, 300)));
  return jsonb_build_object('from', v_old, 'to', p_new_stock);
end $$;
revoke all on function public.adjust_stock(uuid, uuid, int, uuid, text) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, uuid, int, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Merge per-color products into one product with variants (and undo)
-- ---------------------------------------------------------------------------
create table if not exists public.product_variant_merges (
  id uuid primary key default gen_random_uuid(),
  primary_product_id uuid not null references public.products(id) on delete cascade,
  snapshot jsonb not null,      -- {products:[full rows before], images:[{id,product_id,variant_id}]}
  variant_map jsonb not null,   -- [{product_id, variant_id}]
  actor uuid,
  note text,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
alter table public.product_variant_merges enable row level security;
revoke all on public.product_variant_merges from anon, authenticated;
grant all on public.product_variant_merges to service_role;

-- Drops "Colour" / "Color" / "اللون" entries from a spec object: the color now lives on each variant.
create or replace function public.strip_color_specs(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'object'
    then coalesce((select jsonb_object_agg(k, v) from jsonb_each(p) e(k, v) where k !~* '^\s*(colou?r|اللون)'), '{}'::jsonb)
    else p end
$$;

-- p: { primary_id, name_en, name_ar, actor?, note?, members: [{product_id, color, color_ar?}] }
-- The primary product (one of the members) survives and receives one variant per member, in array order.
create or replace function public.merge_products_into_variants(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_primary uuid := (p->>'primary_id')::uuid;
  v_actor uuid := nullif(p->>'actor', '')::uuid;
  v_ids uuid[];
  v_m record;
  v_prod public.products;
  v_var uuid;
  v_stock int;
  v_map jsonb := '[]'::jsonb;
  v_snapshot jsonb;
  v_merge uuid;
begin
  select array_agg((m->>'product_id')::uuid) into v_ids from jsonb_array_elements(p->'members') m;
  if v_ids is null or array_length(v_ids, 1) < 2 then raise exception 'MERGE_INVALID: at least two members are required'; end if;
  if not (v_primary = any(v_ids)) then raise exception 'MERGE_INVALID: primary_id must be one of the members'; end if;
  if (select count(distinct x) from unnest(v_ids) x) <> array_length(v_ids, 1) then raise exception 'MERGE_INVALID: duplicate member'; end if;
  if coalesce(trim(p->>'name_en'), '') = '' then raise exception 'MERGE_INVALID: name_en is required'; end if;
  if exists (select 1 from jsonb_array_elements(p->'members') m where coalesce(trim(m->>'color'), '') = '') then
    raise exception 'MERGE_INVALID: every member needs a color';
  end if;

  perform 1 from public.products where id = any(v_ids) order by id for update;
  if (select count(*) from public.products where id = any(v_ids) and deleted_at is null) <> array_length(v_ids, 1) then
    raise exception 'MERGE_INVALID: a member is missing or already deleted';
  end if;
  if exists (select 1 from public.product_variants where product_id = any(v_ids)) then
    raise exception 'MERGE_INVALID: a member already has variants';
  end if;
  -- An open order would later restore stock onto a product that no longer sells.
  if exists (select 1 from public.order_items oi join public.orders o on o.id::text = oi.order_id::text
             where oi.product_id::text = any(v_ids::text[])
               and o.status in ('pending', 'confirmed', 'processing', 'shipped')) then
    raise exception 'MERGE_BLOCKED: a member has an open order; finish or cancel it first';
  end if;

  v_snapshot := jsonb_build_object(
    'products', (select jsonb_agg(to_jsonb(x)) from public.products x where x.id = any(v_ids)),
    'images', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'product_id', i.product_id, 'variant_id', i.variant_id))
                        from public.product_images i where i.product_id = any(v_ids)), '[]'::jsonb));

  for v_m in
    select (m->>'product_id')::uuid as product_id, trim(m->>'color') as color, nullif(trim(m->>'color_ar'), '') as color_ar, ord
      from jsonb_array_elements(p->'members') with ordinality as t(m, ord)
      order by ord
  loop
    select * into v_prod from public.products where id = v_m.product_id;
    v_stock := greatest(coalesce(v_prod.stock_count, v_prod.stock, 0), 0);

    insert into public.product_variants (product_id, variant_name, variant_name_ar, color, color_ar, sku, price, stock, image, is_active, sort_order)
    values (
      v_primary, left(v_m.color, 480), left(v_m.color_ar, 480), left(v_m.color, 120), left(v_m.color_ar, 120), v_prod.sku,
      nullif(coalesce(v_prod.price, v_prod.price_egp), 0), v_stock,
      coalesce(nullif(v_prod.image_url, ''), nullif(v_prod.image, '')),
      -- A color that was not on sale (hidden, unapproved, unpriced) stays off until the owner turns it on.
      coalesce(v_prod.is_active, false) and v_prod.client_approved and v_prod.needs_price is not true
        and coalesce(v_prod.hidden, false) = false and coalesce(v_prod.archived, false) = false,
      v_m.ord::int)
    returning id into v_var;

    -- The storefront gallery comes from the product row (image_url + images/gallery_images), so this color
    -- gets the member's public gallery as its own list. The member's image records (admin/provenance rows)
    -- move under the primary product, tagged with this color.
    update public.product_variants set images = to_jsonb(array(
      select u from (
        select nullif(trim(v_prod.image_url), '') as u, 0 as o
        union all select nullif(trim(v_prod.image), ''), 1
        union all select nullif(trim(x), ''), 2 from jsonb_array_elements_text(
          case when jsonb_typeof(v_prod.images) = 'array' then v_prod.images else '[]'::jsonb end) x
        union all select nullif(trim(x), ''), 3 from jsonb_array_elements_text(
          case when jsonb_typeof(v_prod.gallery_images) = 'array' then v_prod.gallery_images else '[]'::jsonb end) x
      ) s where u is not null group by u order by min(o)))
    where id = v_var;
    update public.product_images set product_id = v_primary, variant_id = v_var where product_id = v_prod.id;

    if v_stock > 0 then
      insert into public.inventory_movements (product_id, variant_id, delta, reason, actor) values
        (v_prod.id::text, null, -v_stock, 'variant_merge', v_actor),
        (v_primary::text, v_var::text, v_stock, 'variant_merge', v_actor);
    end if;

    if v_prod.id <> v_primary then
      update public.products set
        deleted_at = now(), is_active = false, stock = 0, stock_count = 0, in_stock = false,
        merged_into_product_id = v_primary, merged_into_variant_id = v_var
      where id = v_prod.id;
    end if;
    v_map := v_map || jsonb_build_object('product_id', v_prod.id, 'variant_id', v_var);
  end loop;

  update public.products set
    name_en = left(trim(p->>'name_en'), 400),
    name = case when name is not null then left(trim(p->>'name_en'), 400) end,
    title = case when title is not null then left(trim(p->>'name_en'), 400) end,
    title_en = case when title_en is not null then left(trim(p->>'name_en'), 400) end,
    name_ar = coalesce(nullif(left(trim(p->>'name_ar'), 400), ''), name_ar),
    title_ar = case when title_ar is not null then coalesce(nullif(left(trim(p->>'name_ar'), 400), ''), title_ar) end,
    specs = public.strip_color_specs(specs),
    specifications = public.strip_color_specs(specifications)
  where id = v_primary;
  perform public.sync_product_variant_rollup(v_primary);
  -- The product now shows the cheapest color's price, so its "was" price must be that color's own. Keeping the
  -- survivor's would overstate the discount when the survivor was not the cheapest color.
  update public.products pr set old_price_egp = (
    select case when min(w.was) > pr.price then min(w.was) end
      from (select nullif(x->>'old_price_egp', '')::numeric as was,
                   coalesce(nullif(x->>'price', '')::numeric, nullif(x->>'price_egp', '')::numeric) as price
              from jsonb_array_elements(v_snapshot->'products') x) w
     where w.price = pr.price)
  where pr.id = v_primary;

  insert into public.product_variant_merges (primary_product_id, snapshot, variant_map, actor, note)
    values (v_primary, v_snapshot, v_map, v_actor, left(p->>'note', 500))
    returning id into v_merge;
  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (v_actor, 'product.variant_merge', 'products', v_primary::text,
            jsonb_build_object('merge_id', v_merge, 'variants', v_map));

  return jsonb_build_object('merge_id', v_merge, 'primary_id', v_primary, 'variants', v_map);
end $$;
revoke all on function public.merge_products_into_variants(jsonb) from public, anon, authenticated;
grant execute on function public.merge_products_into_variants(jsonb) to service_role;

-- Restores the products of one merge as they were (stock comes back from each color's current stock).
create or replace function public.unmerge_product_variants(p_merge_id uuid, p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_log public.product_variant_merges;
  v_e record;
  v_stock int;
  v_before jsonb;
  v_var_ids uuid[];
  v_prod_ids uuid[];
  v_stocks jsonb := '{}'::jsonb;
begin
  select * into v_log from public.product_variant_merges where id = p_merge_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_log.undone_at is not null then raise exception 'MERGE_ALREADY_UNDONE'; end if;

  select array_agg((e->>'variant_id')::uuid), array_agg((e->>'product_id')::uuid)
    into v_var_ids, v_prod_ids from jsonb_array_elements(v_log.variant_map) e;
  perform 1 from public.products where id = any(v_prod_ids) order by id for update;
  if exists (select 1 from public.order_items oi join public.orders o on o.id::text = oi.order_id::text
             where oi.variant_id = any(v_var_ids::text[])
               and o.status in ('pending', 'confirmed', 'processing', 'shipped')) then
    raise exception 'UNMERGE_BLOCKED: a color has an open order; finish or cancel it first';
  end if;
  if exists (select 1 from public.product_variants where product_id = v_log.primary_product_id and not (id = any(v_var_ids))) then
    raise exception 'UNMERGE_BLOCKED: colors were added after the merge; remove them first';
  end if;

  -- Image records go back to the product they came from.
  update public.product_images i set product_id = (s->>'product_id')::uuid, variant_id = nullif(s->>'variant_id', '')::uuid
    from jsonb_array_elements(v_log.snapshot->'images') s
   where i.id = (s->>'id')::uuid;

  for v_e in select (e->>'product_id')::uuid as product_id, (e->>'variant_id')::uuid as variant_id
               from jsonb_array_elements(v_log.variant_map) e loop
    select greatest(coalesce(stock, 0), 0) into v_stock from public.product_variants where id = v_e.variant_id;
    v_stock := coalesce(v_stock, 0);
    select s into v_before from jsonb_array_elements(v_log.snapshot->'products') s where (s->>'id')::uuid = v_e.product_id;
    update public.products set
      name = v_before->>'name', name_en = v_before->>'name_en', name_ar = v_before->>'name_ar',
      title = v_before->>'title', title_en = v_before->>'title_en', title_ar = v_before->>'title_ar',
      specs = v_before->'specs', specifications = v_before->'specifications',
      deleted_at = nullif(v_before->>'deleted_at', '')::timestamptz,
      merged_into_product_id = null, merged_into_variant_id = null
    where id = v_e.product_id;
    if v_stock > 0 then
      insert into public.inventory_movements (product_id, variant_id, delta, reason, actor) values
        (v_log.primary_product_id::text, v_e.variant_id::text, -v_stock, 'variant_unmerge', p_actor),
        (v_e.product_id::text, null, v_stock, 'variant_unmerge', p_actor);
    end if;
    -- Kept until the variants are gone: deleting them re-runs the rollup on the primary product.
    v_stocks := v_stocks || jsonb_build_object(v_e.product_id::text, v_stock);
  end loop;

  delete from public.product_variants where id = any(v_var_ids);

  for v_e in select (e->>'product_id')::uuid as product_id from jsonb_array_elements(v_log.variant_map) e loop
    v_stock := coalesce((v_stocks->>v_e.product_id::text)::int, 0);
    select s into v_before from jsonb_array_elements(v_log.snapshot->'products') s where (s->>'id')::uuid = v_e.product_id;
    update public.products set
      has_variants = coalesce((v_before->>'has_variants')::boolean, false),
      is_active = coalesce((v_before->>'is_active')::boolean, false),
      price = nullif(v_before->>'price', '')::numeric,
      old_price_egp = nullif(v_before->>'old_price_egp', '')::numeric,
      stock = v_stock, stock_count = v_stock, in_stock = v_stock > 0
    where id = v_e.product_id;
  end loop;

  update public.product_variant_merges set undone_at = now() where id = p_merge_id;
  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (p_actor, 'product.variant_unmerge', 'products', v_log.primary_product_id::text, jsonb_build_object('merge_id', p_merge_id));
  return jsonb_build_object('merge_id', p_merge_id, 'restored', v_prod_ids);
end $$;
revoke all on function public.unmerge_product_variants(uuid, uuid) from public, anon, authenticated;
grant execute on function public.unmerge_product_variants(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- CSV catalogue import, colour-aware: an op {op:'color'} creates or updates one colour of a product
-- (matched by colour id, or created under parent_id / parent_sku); its stock goes through adjust_stock.
-- Colour ops run after the product ops, so a product and its colours can be created from one file.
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
  v_vid uuid;
  v_ins int := 0;
  v_upd int := 0;
  v_stock int := 0;
  v_colors int := 0;
  v_reason text := 'CSV import: ' || left(coalesce(p_file, ''), 120);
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
    elsif o->>'op' = 'color' then
      if o ? 'id' then
        v_vid := (o->>'id')::uuid;
        select v.product_id into v_id from public.product_variants v
          join public.products p on p.id = v.product_id and p.deleted_at is null
          where v.id = v_vid and v.is_active for update of v;
        if not found then raise exception 'COLOR_NOT_FOUND:%', v_vid; end if;
        update public.product_variants v set
          color = case when f ? 'color' then f->>'color' else v.color end,
          variant_name = case when f ? 'color' then f->>'color' else v.variant_name end,
          color_ar = case when f ? 'color_ar' then nullif(f->>'color_ar', '') else v.color_ar end,
          variant_name_ar = case when f ? 'color_ar' then nullif(f->>'color_ar', '') else v.variant_name_ar end,
          sku = case when f ? 'sku' then nullif(f->>'sku', '') else v.sku end,
          price = case when f ? 'price' then (f->>'price')::numeric else v.price end,
          images = case when f ? 'images' then f->'images' else v.images end,
          image = case when f ? 'images' then f->'images'->>0 else v.image end
        where v.id = v_vid;
      else
        v_id := coalesce(
          (o->>'parent_id')::uuid,
          (select p.id from public.products p where upper(p.sku) = upper(o->>'parent_sku') and p.deleted_at is null limit 1));
        if v_id is null or not exists (select 1 from public.products p where p.id = v_id and p.deleted_at is null) then
          raise exception 'PARENT_NOT_FOUND:%', coalesce(o->>'parent_sku', o->>'parent_id');
        end if;
        if coalesce(f->>'color', '') = '' then raise exception 'COLOR_NAME_REQUIRED'; end if;
        insert into public.product_variants (product_id, color, variant_name, color_ar, variant_name_ar, sku, price, images, image, stock, is_active, sort_order)
        values (v_id, f->>'color', f->>'color', nullif(f->>'color_ar', ''), nullif(f->>'color_ar', ''), nullif(f->>'sku', ''),
                (f->>'price')::numeric, coalesce(f->'images', '[]'::jsonb), f->'images'->>0, 0, true,
                coalesce((select max(sort_order) + 1 from public.product_variants where product_id = v_id), 0))
        returning id into v_vid;
      end if;
      v_colors := v_colors + 1;
      if o ? 'stock' and jsonb_typeof(o->'stock') = 'number' then
        perform public.adjust_stock(v_id, v_vid, (o->>'stock')::int, p_actor, v_reason);
        v_stock := v_stock + 1;
      end if;
      continue;
    else
      raise exception 'BAD_OP';
    end if;

    if o ? 'stock' and jsonb_typeof(o->'stock') = 'number' then
      perform public.adjust_stock(v_id, null, (o->>'stock')::int, p_actor, v_reason);
      v_stock := v_stock + 1;
    end if;
  end loop;

  insert into public.admin_audit_log (actor, action, record_table, record_id, detail)
    values (p_actor, 'catalog.csv_import', 'products', null,
            jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'colors', v_colors, 'stock_changes', v_stock, 'file', left(coalesce(p_file, ''), 200)));
  return jsonb_build_object('inserted', v_ins, 'updated', v_upd, 'colors', v_colors, 'stock_changes', v_stock);
end $$;

revoke all on function public.apply_catalog_import(jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_catalog_import(jsonb, uuid, text) to service_role;
