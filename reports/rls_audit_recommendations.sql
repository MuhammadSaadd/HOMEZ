-- RLS audit — read-only diagnostics and documentation.
-- ⚠ Do NOT apply DROP/CREATE POLICY statements from any AI-generated script blindly.
-- Prefer: run diagnostics below, capture output, then draft policies manually against your exact schema.
-- Run in the Supabase SQL editor (or psql) as a privileged role.

-- 1) Row security flags for key public tables
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'products',
    'categories',
    'orders',
    'order_items',
    'product_images',
    'product_reviews',
    'bundles',
    'bundle_items',
    'homepage_sections',
    'contact_messages'
  )
ORDER BY tablename;

-- 1b) Count rows (sanity-check exposure if policies are missing)
SELECT 'products'::text AS tbl, COUNT(*)::bigint AS n FROM public.products
UNION ALL SELECT 'orders', COUNT(*) FROM public.orders
UNION ALL SELECT 'order_items', COUNT(*) FROM public.order_items
UNION ALL SELECT 'contact_messages', COUNT(*) FROM public.contact_messages
UNION ALL SELECT 'homepage_sections', COUNT(*) FROM public.homepage_sections;

-- 2) Existing policies (qual / with_check)
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- ---------------------------------------------------------------------------
-- Target policy model (NOT DDL — conceptual checklist for manual verification)
-- ---------------------------------------------------------------------------
-- products
--   - anon/authenticated SELECT: constrain to storefront-safe columns via views or column grants if possible;
--     else RLS predicates for `is_active` / `visible` as appropriate for your storefront.
--   - anon: no INSERT/UPDATE/DELETE.
-- categories, homepage_sections, product_images (and bundles if used on storefront)
--   - anon: SELECT where needed for public catalogue/homepage reads.
--   - anon: no INSERT/UPDATE/DELETE unless you intentionally allow CMS from client (prefer not).
-- orders
--   - anon/authenticated INSERT: scoped to validated checkout payloads only when required.
--   - anon/customer SELECT/UPDATE/DELETE: avoid blanket access; storefront account reads should use server API + service role
--     or narrowly scoped JWT-based policies aligned with verified customer identity — not email-only client queries.
-- order_items
--   - Align with orders: INSERT with checkout where needed; deny broad anon SELECT unless tied tightly to owning order/session.
-- contact_messages
--   - anon: INSERT only (contact form).
--   - anon: no SELECT / UPDATE / DELETE — admin workflows use server API + service role only.
-- product_reviews (if exposed)
--   - storefront SELECT: approved rows only; INSERT per product design (anon vs authenticated).

-- Manual smoke checks after any policy change
-- ---------------------------------------------------------------------------
-- 1) Anonymous client: SELECT products must succeed only for rows/columns intended for storefront.
-- 2) Anonymous client: INSERT orders must succeed only via intended flow; SELECT orders must FAIL for arbitrary users.
-- 3) Anonymous client: INSERT contact_messages OK; SELECT contact_messages must FAIL.
-- 4) Anonymous client: no UPDATE on products/categories/homepage/contact/orders/order_items unless explicitly required.
-- 5) Regression: authenticated account orders path uses server-verified JWT + service role (preferred) regardless of anon RLS.
-- Admin panel: always server-side-only with service role; never embed service_role in browser.

-- Re-verify: admin dashboard uses custom session cookie — RLS cannot rely on that secret path; tighten anon policies regardless.
