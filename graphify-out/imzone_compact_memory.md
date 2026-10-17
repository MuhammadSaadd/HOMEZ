# IM ZONE — compact agent memory (Graphify handoff anchor)

Full Graphify graph build was **not** rerun in this session; this file remains the compact handoff (“Graphify/memory” surrogate). Updated: SQL copybook, admin catalog UX, blocked-brand tooling.

## stack
- Next.js 14 App Router + TypeScript, Vercel deploy (not invoked in this task)
- Supabase Postgres + anon (storefront) + service role (server API only)
- Admin: cookie session + CSRF (`x-imzone-csrf`) + secret base path middleware

## security / RLS
- Policies NOT auto-applied; diagnostics in `reports/rls_audit_recommendations.sql`
- Account orders: `POST /api/store/account-orders` (JWT + service role); avoid anon SELECT orders
- Homepage public select trimmed; uploads: multipart size gate + magic bytes; admin JSON body limits

## current PDP fix (context placeholder)
- Public PDP uses `PDP_PUBLIC_PRODUCT_SELECT` / sanitized product payloads; QA: `scripts/qa-product-routes.ts`

## admin / catalog / search
- Snapshot capped; full browse: `/api/admin/catalog/products` (+ filters: `q`, `category`, `brand`, `status`, pagination)
- Admin Products tab: unified search + category/status/brand, URL mirror on `/admin/products`, resets page via filter handlers + debounced-q ref (avoid wiping URL `page` on load)
- English/Arab normalization + duplicated-letter variant in `adminCatalogSearchNormalize.ts`
- Status presets mirror API: `public_live`, `needs_approval`, `missing_image`, `missing_price`, `archived_hidden`
- `ADMIN/supabasecopy.md` MUST be SQL-safe (`--` only in paste blocks); Postgres rejects Markdown `#`

## current manual SQL issue
- Resolved: `#` headings in copybook broke PostgreSQL (**42601**). File is `--` SQL comments throughout.

## brand / category cleanup task
- Dry-run script: `scripts/catalog/deactivate-blocked-brands.ts` (blocked lists by taxonomy + HEALTH CARE taxonomy + categories `is_active`); **service role only**; no `DELETE`, no orders touch
- Brand audit CLI: `scripts/catalog/diagnose-brand.ts`
- Cafelax import path references `cafelax-import` buckets; Cafelax collection slugs constrained in `scripts/import-cafelax-products.ts` (espresso/capsules); Briva visibility must be validated in DB (script + PDP/public SELECT rules)

## files changed recently (typical touched areas)
- `ADMIN/supabasecopy.md`, `src/app/api/admin/catalog/products/route.ts`, `src/components/admin/AdminControlSystem.tsx`
- `src/lib/server/adminCatalogSearchNormalize.ts`, `scripts/catalog/deactivate-blocked-brands.ts`, `scripts/catalog/diagnose-brand.ts`
