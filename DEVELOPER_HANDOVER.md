# homeX — Developer Handover

Last updated 2026-12-09. No secrets are in this file; environment variables are listed by name only.

## 1. Overview and stack
Egyptian home-appliance / personal-care store (English + Arabic RTL). Cash-on-delivery plus Geidea card payments. Delivery fees are per governorate zone (EGP 90 / 110 / 120).

Next.js **15.5.29** (App Router) · React 18 · TypeScript · Tailwind 3 · Supabase (Postgres, Auth, Storage, pg_cron/pg_net/Vault) · `sharp` image processing · `exceljs` Excel import/export · Vercel hosting (Hobby plan) · Node 24.x on Vercel.

## 2. Repository and branch
- GitHub: `https://github.com/adammohamedalex2000-lang/HOMEZ`
- **Production branch of record: `upgrade/next-15.5`**. `main` is stale (pre-Next-15); do not merge it.
- Vercel Git auto-deploy is **disabled** (`vercel.json` → `git.deploymentEnabled:false`). Production is deployed manually with the Vercel CLI.
- To get the full history, clone: `git clone https://github.com/adammohamedalex2000-lang/HOMEZ.git && git checkout upgrade/next-15.5`. The source ZIP has no `.git`.

## 3. Local setup
```
npm install
cp .env.example .env.local     # then fill values (see §6; .env.example lists only the core names)
npm run dev                    # http://localhost:3000
```

## 4. Commands
```
npx tsc --noEmit        # type check
npm run lint
npm run build / npm start
npm run test:geidea  test:pricing  test:offers-pricing  test:catalog-import
npm run test:catalog-search  test:search-real  test:search-variants  test:footer  test:images
```
Browser/API suites live in `tests/live/` (need a running `next start` plus `.env.local`; they create `TEST ORDER` rows, so run them locally or against a throwaway project — see §14 cleanup). Example: `BASE=http://localhost:3111 node tests/live/verify-admin-unauth.mjs`. Offline Playwright fixture suite: `tests/lab/` (`pip install -r tests/lab/requirements.txt`, `playwright install chromium`, `tests/lab/run_fixture_suite.ps1`). Database tests (embedded Postgres, `tests/db/checkout.test.mjs`) need `embedded-postgres` and `pg` installed outside the repo; set `HOMEX_ROOT` to the repo root.

## 5. Folder map
- `src/app/(store)` storefront · `src/app/admin` admin UI · `src/app/api` route handlers (`store/*` public, `admin/*` staff-only, `payments/geidea/*` callback + reconcile)
- `src/components/admin/AdminControlSystem.tsx` the admin shell (all tabs)
- `src/lib/server/` server-only helpers (service-role Supabase, CSRF, rate limits, Geidea, checkout)
- `src/lib/staffAccess.ts` staff roles/capabilities · `src/middleware.ts` admin gate
- `src/lib/analytics.ts`, `attribution.ts`, `src/components/analytics/AnalyticsProvider.tsx` tracking
- `supabase/migrations` ordered schema history · `supabase/ops` enable/disable ordering, purge test orders · `supabase/security` RLS diagnostics/rollback · `supabase/seed`, `supabase/sql` legacy data/one-off SQL
- `scripts/create-staff.mjs`, `scripts/provision-staff.mjs` staff provisioning · `tests/` · `docs/brand` brand images

## 6. Environment variable names (values live only in Vercel / password manager)
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `SUPABASE_URL` (optional)
- Admin: `ADMIN_BASE_PATH`, `NEXT_PUBLIC_ADMIN_BASE_PATH`, `ADMIN_SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SECRET_PATH`, `ADMIN_IMPORT_SOURCE_FIELDS`
- Site: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_STORE_PHONE`, `NEXT_PUBLIC_STORE_EMAIL`, `NEXT_PUBLIC_WHATSAPP_URL`, `NEXT_PUBLIC_IMAGE_HOSTS`
- Feature flags: `NEXT_PUBLIC_ORDERING_ENABLED`, `NEXT_PUBLIC_CONTACT_FORM_ENABLED`, `NEXT_PUBLIC_SHOW_ADMIN_SETTINGS_PREVIEW`, `NEXT_PUBLIC_SHOW_DEV_*` (ACTION_CENTER, APPROVAL_TOOLS, CATEGORY_CREATE, CLEANUP, IMPORT_META, UPLOAD_TOOLS), `NEXT_PUBLIC_SHOW_LEGACY_HOMEPAGE_CONTROLS`
- Tracking: `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`
- Geidea: `GEIDEA_MODE`, `GEIDEA_TEST_PUBLIC_KEY`, `GEIDEA_TEST_API_PASSWORD`, `GEIDEA_LIVE_PUBLIC_KEY`, `GEIDEA_LIVE_API_PASSWORD`, `GEIDEA_LIVE_APPROVED`, `GEIDEA_ORDER_TOKEN_SECRET`, `GEIDEA_RECONCILE_SECRET`; optional overrides `GEIDEA_CALLBACK_URL`, `GEIDEA_CURRENCY`, `GEIDEA_API_BASE`, `GEIDEA_EGYPT_API_BASE`, `GEIDEA_EGYPT_HPP_SCRIPT`, `GEIDEA_SCRIPT_URL`, `GEIDEA_TIMEOUT_MS`, `GEIDEA_LIVE_APPROVAL_VALUE`, `GEIDEA_LIVE_OWNER_TEST_VALUE`
- Local `.env.local` is git-ignored. Never commit it.

## 7. Supabase
- Production project ref `bvpwbvjgleelcodgaeeb`. Apply `supabase/migrations/*.sql` in filename order (baseline `20261019000050` → `20261202000100`). The Supabase CLI (`npx supabase db query --linked -f <file>`) was used for applying SQL.
- Key objects: `create_order_atomic` (checkout), `adjust_stock` (writes `inventory_movements` + `admin_audit_log`), `transition_order_status`, `payment_attempts`, `apply_card_payment_result`, `release_unpaid_card_order`, `staff_profiles`, `staff_permissions`, storage bucket `product-media`.
- RLS blocks direct anon/authenticated writes to admin, catalog, order and contact tables; privileged work goes through server routes using the service-role key. Diagnostics: `supabase/security/01…05`.
- Customer password reset requires custom SMTP in Supabase Auth and `https://www.homex-eg.com/account/reset-password` in the Auth redirect allow-list. SMTP status is **not verified**.
- Ordering kill switch: `supabase/ops/disable_ordering.sql` / `enable_ordering.sql` plus `NEXT_PUBLIC_ORDERING_ENABLED`.

## 8. Vercel
- Project `imzone-store` (name predates the rebrand), team scope `adammohamedalex2000-1776s-projects`, framework Next.js, Node 24.x.
- Deploy: `vercel deploy --prod --yes --scope adammohamedalex2000-1776s-projects` from the repo root (the folder is linked via git-ignored `.vercel/`; run `vercel link` on a new machine).
- `next.config.js` sets `images.unoptimized: true`. Images are served as stored WebP from Supabase Storage because the Vercel image-optimization quota on Hobby was exhausted (HTTP 402) on 2026-12-02. Watch Supabase egress instead.
- Env vars are shared across deployments of the project; changing one needs a redeploy.

## 9. Geidea payments
- Checkout V2 (hosted payment page). Code: `src/lib/server/geidea.ts`, `geideaCore.ts`, `src/lib/geideaClient.ts`, routes under `src/app/api/store/payments/geidea/*` (availability, session, status) and `src/app/api/payments/geidea/*` (callback, reconcile).
- Modes are fail-closed: `GEIDEA_MODE=test` uses `GEIDEA_TEST_*` keys and the card option is shown to an **owner admin session only**; test orders use no stock and are excluded from revenue and GA4/Meta purchase events. `GEIDEA_MODE=live` needs `GEIDEA_LIVE_*` keys and `GEIDEA_LIVE_APPROVED`: `owner-test-only` (owner session only) or `approved-by-owner` (public). LIVE refuses TEST credentials.
- Per the owner's records, public LIVE was switched on 2026-12-02 (`GEIDEA_MODE=live`, `GEIDEA_LIVE_APPROVED=approved-by-owner`). Verify the current values in Vercel; they were not re-checked in this handover. To disable cards quickly: set `GEIDEA_MODE=test` and redeploy.
- A sandbox payment succeeded on 2026-11-26 with a valid callback signature. **A real-money LIVE payment end-to-end has not been confirmed** in these records. The LIVE API password was once exposed in a screenshot and should be rotated.
- "Paid" is set only from Geidea's server-to-server order lookup (`GET /pgw/api/v1/direct/order?MerchantReferenceId`). Callbacks (`POST /api/payments/geidea/callback`) only trigger that lookup; the callback JSON shape is undocumented so the parser accepts nested and flat fields.

## 10. Stock reservation and reconciliation
- COD and card orders reserve stock at order creation inside `create_order_atomic` (atomic, idempotent, concurrency-tested). Cancelling restores stock once. A product is orderable only with a positive price and stock.
- A card order stays `awaiting_payment` until verified. `release_unpaid_card_order` cancels stale unpaid card orders and returns the reserved stock.
- Automatic reconciliation: pg_cron job `geidea-reconcile` runs every 10 minutes and only does work when a card order has been awaiting payment more than 2 minutes. It calls `POST https://www.homex-eg.com/api/payments/geidea/reconcile` via pg_net with a bearer secret (Supabase Vault `geidea_reconcile_secret` = Vercel `GEIDEA_RECONCILE_SECRET`). The route verifies with Geidea and releases expired reservations. Owners can also trigger `/api/admin/payments/reconcile`. Migration: `20261202000100_geidea_reconcile_cron.sql`.

### 10a. Colors (product variants)
- One product can be sold in several colors (`product_variants`), each with its own stock, price, SKU, Arabic label (`color_ar`) and photos (`images`). Migration: `20261213000100_color_variants.sql` (apply it **before** deploying the code that reads the new columns).
- With active colors, the product row's `stock`/`stock_count`/`in_stock` are always the sum of its colors; when every color has a price, `price` and `old_price_egp` are those of the cheapest color **in stock** (the cheapest color when all are sold out) (trigger `products_a_variant_rollup`, enforced on every write; migration `20261214000100_color_offers.sql`). Listings, sorting, search and /offers keep reading the product row; cards show "From" that price, color dots (`/api/storefront/product-colors`, cached; tapping a dot opens that color) and a "Choose color" button; the product page preselects `?variant=<id>` or the first color in stock and shows each color's own price, "was" price and market comparison. Search results get an `AggregateOffer` price range when colors differ in price.
- Per-color offers: each color has its own documented previous price (`product_variants.old_price_egp`, cleared automatically when not above the color's price) and its own records in the `market_comparisons` / `regular_price_review` settings, keyed by the color's id. The product row's offer is derived and cannot be set by hand. The older Offers screen (`/api/admin/offers`) and Price research refuse products sold in colors and point to Offers & Pricing.
- Stock: change a color's stock in the product editor or via `adjust_stock(product, variant, …)` (audited). A product-level stock change on a product with colors is refused (`VARIANT_REQUIRED`). Removing a color deactivates it (kept for order history). Checkout refuses a product with colors unless a color is chosen.
- Merging products that were created once per color: `scripts/merge-color-variants.mjs` — `plan` (read-only, writes a review file) → edit the file (`status: merge|review|skip`, colors, names, `primary_id`) → `apply --plan <file>` (dry run) → `apply --plan <file> --yes`. Each group is one transaction (`merge_products_into_variants`): the primary product keeps its id and gets one color per member; the other products are soft-deleted (`merged_into_product_id`) and their URLs redirect (307, temporary so an undo is not defeated by browser caches; switch `redirect` to `permanentRedirect` in `src/app/(store)/products/[id]/layout.tsx` once merges are final) to the primary product with that color selected. The plan picks the cheapest color on sale as the primary. Each member's "was" price is copied onto its color, and its market comparison and regular-price evidence move to the color's id (undo moves them back). Undo: `undo --applied <file>.applied.json [--group gNN] --yes` (`unmerge_product_variants`). A member with an open order blocks its group until the order is delivered or cancelled.
- Tests: `node tests/color-merge-plan.test.mjs` (grouping rules) and `tests/db/variants.test.mjs` (real Postgres; same setup as `checkout.test.mjs`, set `HOMEX_PG_PORT` if 55432 is taken).
- Catalogue CSV (Products → CSV): each color is its own row under its product with `parent_sku` (the product SKU), `color`, `color_ar`, `color_id` (blank for a new color) and optionally its own `sku`, `price_egp`, `stock`, `image_urls`. A product and its colors can be created from one file (colors are applied after products, in one transaction). A color row may also carry its own `compare_at_price_egp` (empty = no previous price; must be above that color's price). On a product sold in colors, product-level price, compare-at and stock cells are refused. Colors are matched by `color_id`, else by name within the product; removing a color is done in the product editor.
- Offers & Pricing: each color is listed under its product with its own price, market comparison and homeX discount, all editable on the color's row (panel: Edit on a color row, or pick the color in the editor; Excel: one row per color with `Color ID`, `Color`). The product row is a read-only summary ("From" the cheapest color in stock, with its offer); its cells are locked. Bulk offer switches on a product sold in colors apply to each color. Workbooks exported before colors existed still upload.
- Inventory tab and the low-stock list show each color separately (a sold-out color is visible even if others are in stock) and adjust that color's stock via `adjust_stock`. The legacy dev-only "Import" section (`CatalogImportSection`) is not color-aware.

## 11. Admin access
- Admin lives under the private `ADMIN_BASE_PATH` (obscurity only). Real protection: middleware plus every `/api/admin/*` route checks the signed HTTP-only session, role/capabilities, and a CSRF header (`x-imzone-csrf`) for mutations. Login is IP rate-limited.
- Roles (`staff_profiles.role`): `owner` (everything) and `employee`/moderator (read per capability, e.g. `catalog.read`, `orders.read`, plus audited stock adjustments). Capabilities are in `staff_permissions`; rules in `src/lib/staffAccess.ts`. Create staff with `node scripts/create-staff.mjs <email> <owner|moderator> "<Name>"`; invitees set their password at `/staff-setup`.
- The custom **Analytics tab was removed** on 2026-12-09 (UI, `/api/admin/analytics`, `ga4Data.ts`). Use the GA4 and Meta dashboards for reporting. The `GA4_*` server variables, if any are still set in Vercel, are now unused and can be deleted.
- Admin tabs: Dashboard, Orders (with archive), Products, Import, Categories, Bundles, Inventory, Customers, Contacts, Offers & Pricing (Excel), Static Price Comparisons, Reviews, Homepage, Settings.

## 12. Tracking
- GA4 (`gtag`) and Meta Pixel (`fbq`) are gated by `NEXT_PUBLIC_GA_MEASUREMENT_ID` / `NEXT_PUBLIC_META_PIXEL_ID`. Event helpers in `src/lib/analytics.ts` (page_view, view_item, add_to_cart, purchase, etc.); loaded by `src/components/analytics/AnalyticsProvider.tsx` (mounted in `src/app/(store)/layout.tsx`). Purchase is fired from `src/app/(store)/checkout/page.tsx` and `order-success/page.tsx`. Campaign/UTM attribution: `src/lib/attribution.ts`.
- There is **no Google Ads conversion code** in the repo (no `AW-` tag). If Ads conversions are needed they must be set up in GA4 or added.

## 13. Known limitations / unverified
- Real-money Geidea LIVE payment not confirmed; HPP popup + 3-D Secure under the site CSP verified only in sandbox.
- Customer password-reset email depends on Supabase SMTP (unverified). GA4/Meta event delivery was not re-verified in this handover.
- `npm audit` reports advisories fixed only in Next 16 / newer `sharp`; plan as a separate upgrade with a full regression run.
- Supplier cost and margin never reviewed; prices were lowest observed Egyptian listings. Five Briva products are unpriced (no exact Egyptian listing). Image reuse rights are recorded `not_cleared` until the client confirms.
- `.env.example` lists only core variables; use §6 for the full set. `README.md` and a few comments may still use the pre-rename `imzone`/`IM ZONE` naming (Vercel project `imzone-store`, header `x-imzone-csrf`); these are functional identifiers, not bugs.
- Test-suite cleanup after live suites: `npx supabase db query --linked -f supabase/ops/purge_test_orders.sql`, then reset affected stock with `adjust_stock`. Never run it while real orders named `TEST ORDER` could exist.

## 14. Safe deploy and rollback
1. `npx tsc --noEmit && npm run build` and the relevant `npm run test:*` locally.
2. Commit and push to `upgrade/next-15.5` (no force-push), then `vercel deploy --prod --yes --scope adammohamedalex2000-1776s-projects`.
3. Smoke test: `/`, `/products`, a product page, `/cart`, `/checkout`, `/api/store/payments/geidea/availability`, admin login.
4. Rollback: `vercel ls --prod --scope adammohamedalex2000-1776s-projects`, then `vercel promote <dpl_id> --scope adammohamedalex2000-1776s-projects --yes` (promote by `dpl_…` id; promoting by URL fails with "different team"). Env changes are not rolled back by promote.
- Deployments: current production `dpl_3M7hKp1bLTwcj5PJfPTkX78NRQU7` (2026-12-09, Analytics tab removed); previous production kept for rollback: `imzone-store-oswluldm7` (2026-12-02, commit `2bdf072`; look up its `dpl_` id with `vercel inspect <url>`).
- Emergency checkout stop: run `supabase/ops/disable_ordering.sql`, set `NEXT_PUBLIC_ORDERING_ENABLED` off, redeploy. Secret rotation (Supabase keys, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`): generate in a password manager, update Vercel env for the right environments, redeploy, re-run admin and checkout smoke tests, revoke old keys last. Rotating `ADMIN_SESSION_SECRET` logs everyone out.

## 15. Domain, DNS and accounts
- Canonical site: `https://www.homex-eg.com`. Legacy `imzoneonline.com` / `www.imzoneonline.com` 301-redirect to it (`vercel.json`).
- The domain registrar and DNS host are **not recorded in the repo**; confirm with the owner. Do not change DNS without the owner.
- Accounts the owner must grant or transfer: GitHub (`adammohamedalex2000-lang/HOMEZ`), Vercel team and project `imzone-store`, Supabase project `bvpwbvjgleelcodgaeeb`, Geidea merchant portal (TEST and LIVE keys), GA4 property, Meta Pixel / Business account, domain registrar, store email/WhatsApp.
- Footer credit "Powered by Ivori Digitals" is in `src/components/layout/IvoriCredit.tsx` (covered by `npm run test:footer`).
