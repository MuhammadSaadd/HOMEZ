-- Repair SPARE-IMPORT-* rows for storefront visibility (safe, idempotent by SKU prefix).
-- Run in Supabase SQL Editor. Does not delete rows. Leaves non-matching SKUs untouched.
-- After run: verify /products?category=spare-parts and search "fp690", "قطع غيار".

update public.products
set
  is_active = true,
  client_approved = true,
  hidden = false,
  deleted_at = null,
  category = 'Spare Parts',
  category_parent = 'Spare Parts',
  category_slug = 'spare-parts',
  subcategory = 'Replacement Parts',
  needs_review = true,
  needs_price = true,
  price_strategy = coalesce(nullif(trim(price_strategy), ''), 'contact'),
  image_url = coalesce(nullif(trim(image_url), ''), nullif(trim(image), '')),
  price = case
    when coalesce(price, 0) > 0 then price
    when coalesce(price_egp, 0) > 0 then price_egp
    else 1
  end,
  price_egp = case
    when coalesce(price_egp, 0) > 0 then price_egp
    when coalesce(price, 0) > 0 then price
    else 1
  end
where sku ilike 'SPARE-IMPORT-%';

-- Optional: ensure image_url is populated when only gallery/images exist (uncomment if needed).
-- update public.products p
-- set image_url = coalesce(
--   nullif(trim(p.image_url), ''),
--   (select (elem->>0)::text from jsonb_array_elements_text(coalesce(p.gallery_images::jsonb, '[]'::jsonb)) as elem limit 1)
-- )
-- where sku ilike 'SPARE-IMPORT-%' and (p.image_url is null or trim(p.image_url) = '');
