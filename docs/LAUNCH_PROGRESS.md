# homeX launch progress (resume here after any context reset)

Branch `recovery/claude-handoff-2026-10-18` (local commits only, not pushed). Backup: `D:\Website_recovery_b4a7d3a.bundle`.
Supabase project (homeX Gmail, created 2026-10-19): ref `bvpwbvjgleelcodgaeeb`, linked via `npx supabase link` (CLI logged in). Legacy project untouched.

## Done (2026-10-19)
- **DB live on new Supabase**: migrations `20261019000050` baseline -> `0100` checkout foundation -> `0200` launch settings (flat 90 EGP, no tax) -> `0300` staff/stock/RLS -> `0400` `product-media` bucket. Applied with `npx supabase db query --linked -f <file>`. RLS enabled on every public table; anon gets column-restricted reads of published+priced products only.
- **Catalog**: all 180 source rows (WEB 119 + PRICE 61) imported as DRAFTS (`supabase/seed/catalog_draft.sql`, source rows in `catalog/source-rows.json`; idempotent on workbook/sheet/row). 119 priced, 61 unpriced (`needs_price`). 27 rows carry review notes (4 Tornado rows without model, duplicate/conflicting models V-318, V-102, V-335, V-413, STP50, TORANDO spelling). Pilot-12 descriptions merged. 7 department categories seeded (`personal-care`, `small-appliances`, `coffee`, `coffee-machines`, `kitchen-appliances`, `health-care`, `spare-parts`).
- **Staff auth** replaced the shared login: Supabase Auth password check -> HMAC cookie bound to user id; middleware re-checks `staff_profiles`/`staff_permissions` on every `/api/admin/*` and upload request (revocation immediate, 10s cache). Owner = everything; moderator (`employee` + catalog.read, orders.read, customer_pii.read, inventory.adjust) = read + audited stock adjust (`POST /api/admin/inventory/adjust` -> `adjust_stock` RPC) only. Invite script: `node scripts/create-staff.mjs <email> <owner|moderator> "<Name>"`; password page `/staff-setup`.
- Image upload now writes to Supabase Storage (`product-media`), not local disk. Shipping UI = flat 90 EGP (no free-shipping bar); checkout shows support contact (env) + COD/terms line; unapproved 14-day return claim removed.

## Tests (evidence)
- `tests/db/checkout.test.mjs`: **63/63** on real Postgres with the real baseline (`HOMEX_BASELINE=1`), includes role/RLS denials, adjust_stock audit.
- `tests/live/live-checkout.mjs` against the REAL new Supabase: **20/20** (RLS denials, unpriced/unpublished unorderable, 90 EGP, idempotent replay, 8 concurrent buyers/2 units -> 2 orders, parallel duplicates -> 1 order, cancel restores once).
- `tests/live/live-admin.mjs` (throwaway users, deleted): **22/22** owner vs moderator vs unauthenticated/non-staff/deactivated/revoked.
- `tests/live/live-site.mjs` over HTTP (local): search by model/brand/Arabic OK, COD checkout via `/api/store/checkout` OK, double-submit OK, forged total 409, sell-out 409. PDP is client-rendered; check in browser on preview.
- `tsc`, `next lint`, `next build` clean.
- Test leftovers in the live DB: inactive `TEST-*` products and `is_test` orders. Purge before go-live (triggers block deletes; use SQL with triggers disabled).

## Session 3 (2026-10-19/20): catalog + username admin + prod prep
- Migrations added & applied (0500 public unpriced + `slug`, 0600 price flags trigger, 0700 staff usernames + one-active-per-role index). Seed `supabase/seed/catalog_enrich.sql` applied.
- **Catalog (live DB):** 180 records (all source rows preserved). **55 public** (21 purchasable = priced, stock cap 15; 34 unpriced, visible, never orderable), **125 drafts** (VGR x83, Mohair x5, Tornado x4, Akitz, SMG, Dyson, and Philips/Kenwood/LG/Panasonic/B&D models whose exact model/type could not be verified, incl. HB8230/HB8204 (likely HP8230/HP8204 typos), V-102/V-335/V-413 price conflicts, STP50 duplicate). Reasons are in `source_notes`.
- **Images: 0 approved** (no rights path; placeholder shown). **Descriptions:** 55/55 bilingual (EN + Egyptian AR), facts only where listings agree; unconfirmed items noted in `source_notes`.
- Null prices: cards/PDP show no price and no cart/buy; cart ignores unpriced; checkout RPC rejects (tested). Price filters/sort put unpriced last/excluded.
- Admin login is now **username + password** (server maps username -> auth identity; uniform errors; rate limit). `scripts/provision-staff.mjs <owner|moderator> <username>` prompts for the password privately. DB allows at most one active owner + one active moderator. Role tests 23/23 (before real accounts exist).
- Test data purged from live DB (orders/movements/test products, triggers re-enabled).
- Rollback target: production deployment `dpl_GyppQcP8KhwaapiygPbrPrqSnGz9` (imzone-store-ny69ssadt, May 2026, legacy IM ZONE on the legacy Supabase; its orders stay in the legacy project).

## Session 4: image sprint + public storefront release
- **Images: 0 uploaded.** Checked official routes: Philips Asset Library is gated (registration, digital.service@philips.com); Braun (P&G brand, made by De'Longhi under licence), Kenwood and De'Longhi publish no public licence for retailer reuse; no Commons/CC photos of these models; retailer images (Noon/Amazon/B.TECH) are not licensed to us. Blocker = written permission/asset access from distributor or client photos. Upload path ready (admin upload -> Supabase `product-media`).
- **Ordering OFF at UI + API + DB:** `NEXT_PUBLIC_ORDERING_ENABLED` (unset = off) hides cart/add-to-cart/checkout and `/api/store/checkout` returns 503; at launch EXECUTE on `create_order_atomic` is revoked from `service_role` (re-enable: `grant execute on function public.create_order_atomic(jsonb) to service_role;`). Contact form also off (`NEXT_PUBLIC_CONTACT_FORM_ENABLED`) because no staff account exists to monitor messages. Prices still display on the 21 priced products.
- Staff accounts and support details deferred by owner; legacy shared admin stays retired.

## LIVE (2026-10-20): public storefront on https://imzoneonline.com
Production deployment `imzone-store-q026f2qe2` (commit 5c0736b, new Supabase only; Production env replaced; ADMIN_USERNAME/PASSWORD removed from Vercel; old service key removed). Smoke: home/products/cart/checkout/contact pages 200, HTTPS+HSTS, admin API 401, search (model + Arabic) OK, 55 products (21 priced), unpriced show no price/buttons, no cart link, checkout API 503, contact API 503, no console errors. **Ordering OFF** (UI+API+DB revoke). Rollback: `vercel rollback` / promote `dpl_GyppQcP8KhwaapiygPbrPrqSnGz9` (old IM ZONE, legacy Supabase untouched).
Re-enable ordering later: create owner/moderator accounts, set support details, `grant execute on function public.create_order_atomic(jsonb) to service_role;`, set `NEXT_PUBLIC_ORDERING_ENABLED=true` (+ contact form flag) in Vercel Production, redeploy, run `tests/live/live-site.mjs`.

## Session 5 (2026-10-20)
- Production redeployed `imzone-store-3d9ui9mhv` (ordering still off at that point): homepage sections (category counts, featured via owner flag, personal care, small appliances, brands w/ counts; VGR + new arrivals only when real data exists), fix: NEXT_PUBLIC flags were never inlined client-side (dynamic `process.env[name]`), fix: admin Supabase fetch cached by Next (stale orders) -> `cache:'no-store'`.
- Admin URL: `https://imzoneonline.com/control-room-8fj3k92jd/login` (secret path from Vercel `ADMIN_BASE_PATH`). Usernames "admin 123"/"moderator 123" are stored as `admin123`/`moderator123` (spaces not allowed; login strips spaces so either typing works). Passwords typed privately via `scripts/provision-staff.mjs` (hidden prompt + auth self-test).
- Verified (local prod build vs real Supabase): owner login + dashboard + products; owner price edit visible on storefront and reverted; browser COD checkout 2,100+90=2,190 EGP; order visible in owner snapshot; stock 15->14; cancel restored to 15 once (2nd cancel 409); role tests 23/23; contact form -> `contact_messages` (shown in admin Contacts). Test data purged afterwards.
- Images: still 0 (rights blocker unchanged; no new sources).

1. **Zero products are publishable yet.** Storefront requires an image; no image has cleared rights, and stock is unconfirmed (rule: 15 units only per confirmed-available SKU). Need: client-supplied photos (upload in admin) or written confirmation that manufacturer/distributor images may be used; list of SKUs confirmed available.
2. 61 PRICE.xlsx rows have no prices; V-102/V-335/V-413 (and other duplicate) conflicts need the correct price.
3. Staff emails (two real addresses). Supabase built-in mailer only emails org team members and is rate-limited: use team addresses or configure custom SMTP. Also set Auth Site URL / redirect URL to the final domain.
4. Support phone / WhatsApp / email: set `NEXT_PUBLIC_STORE_PHONE`, `NEXT_PUBLIC_WHATSAPP_URL`, `NEXT_PUBLIC_STORE_EMAIL` in Vercel.
5. Production cutover not done. Production env still holds legacy values; at cutover set new Supabase vars + `ADMIN_SESSION_SECRET`, remove `ADMIN_USERNAME`/`ADMIN_PASSWORD`, rotate legacy Supabase keys.

## Preview (verified)
https://imzone-store-p4p9j3jqq-adammohamedalex2000-1776s-projects.vercel.app (Vercel-auth protected; tests run via `VCURL=1 BASE=<url>`): live-site 10/11 (PDP is client-rendered, not yet checked in a browser), live-admin 22/22, HTTPS/HSTS on, admin API 401 unauthenticated.

## Vercel
Project `imzone-store` (Adam's account) owns imzoneonline.com; production deployment untouched. Preview deployed via CLI with per-deployment env (shared Vercel env vars not modified).

## 2026-10-20 category and catalog release
- Branch `recovery/claude-handoff-2026-10-18`, commits `0635054` and `6caf6b9` pushed. Production `dpl_HZyaf6tcSPKTCnyavwXjdVVKU9LU` promoted on `imzoneonline.com`; previous ready production `dpl_ALC9fxHcxzsTeYTtppusugk4yr7G` is the rollback target.
- Homepage category cap removed, complete-products link added, retail child whitelist expanded. Read-only DB audit: **104 public products in 19 populated child categories; 0 uncovered**. All 19 live category URLs returned 200, as did home, products, one product detail, search, and catalog index (104). Anonymous admin API returned 401; checkout returned 503 as intended. Production error-log scan: no errors found.
- All **104 public products have bilingual descriptions and structured specifications**. Ninety have independently verified detail and key features; 14 BRIVA entries have only the facts present in the client source row and require supplier confirmation. `catalog/apply-batch11.cjs` applied and verified 15 entries (14 gaps plus Kenwood JE280) in the live database.
- Reviewed all **76 drafts** via their existing source notes; none had sufficient resolved identity and corroboration to publish. Duplicate/conflicting rows remain drafts.
- **Images actually uploaded: 0 primary, 0 galleries.** The 80-entry research manifest has 20 exact-model candidates, all marked `not_cleared`; no licensed local assets or storage image rows were found. Obtain written commercial website-use/derivative permission and source files from the manufacturer/distributor, or client-owned product photos, before upload.
- **Prices:** 63 public products retain confirmed prices; 41 public products remain unpriced and unpurchasable. `catalog/price-proposals.csv` holds 22 owner-approval proposals and 19 no-proposal/identity cases. No proposal was applied. Amazon.eg pages did not permit direct re-verification during this release; recheck time-sensitive offers before approval.
- **Staff accounts:** `staff_profiles` contained neither `admin123` nor `moderator123` at the audit. Owner/moderator must privately run `node --env-file=.env.local scripts/provision-staff.mjs owner admin123` and the corresponding `moderator moderator123` command, then verify real login. COD remains off at UI/API/database until owner order management is operational and a controlled order is confirmed in admin.
- Visual mobile browser QA could not run because the computer-use browser inventory was empty. Responsive code built cleanly, but this is not a visual mobile sign-off.
- Follow-up copy release: commit `274b00c`, production `dpl_CNJHDSk17pjjBgNsYyxbrYLL9WJZ` is now live on `imzoneonline.com`. COD/contact claims are conditional on enabled channels. The prior verified deployment `dpl_HZyaf6tcSPKTCnyavwXjdVVKU9LU` remains available for rollback. Staged and live quick smoke both passed: 19 homepage category links, 104 catalog entries, storefront routes and search 200, disabled-ordering copy visible, anonymous admin 401, checkout 503. Latest production error scan found no errors. Staff accounts still absent at final read-only check.

## 2026-10-20 ordering + staff launch
- Production `dpl_GobhWqJA42XeKtBET2pBMxZdBKeV` (commit 09cf2af): COD ordering ON in all layers (UI flag, API, DB execute grant via supabase/ops/enable_ordering.sql). Accounts `admin123` (owner) and `moderator123` created with random 32-char passwords (`provision-staff.mjs --random-to <file outside repo>`); both sign in on production. Password change: `/control-room-8fj3k92jd/account` (needs current password) or rerun provision-staff.
- Verified on production: `tests/live/verify-staff.mjs` 19/19; `tests/live/verify-order-flow.mjs` 9/9 (COD order, idempotent repeat, stock 15->14, owner sees customer details, total price+90, cancel restores once, 2nd cancel 409); test rows purged with supabase/ops/purge_test_orders.sql; stock back to 15 for all priced products. Contact form lands in admin Contacts (owner sees it). Image upload owner OK / moderator 403.
- Emergency stop: supabase/ops/disable_ordering.sql + remove the two NEXT_PUBLIC flags + redeploy. Rollback deployment: `dpl_CNJHDSk17pjjBgNsYyxbrYLL9WJZ`.
- Images still 0: Codex manifest has 20 exact-model candidates, all `not_cleared`; no licensed source, so nothing uploaded.

## Final client-ready release (2026-10-20)
- Contact info (address, 01101121118, WhatsApp) site-wide; 21 of 22 approved prices applied (Dual Boiler excluded as a variant exception); the 21 newly priced SKUs are stock 0 (price visible, not purchasable) until the client confirms availability.
- Mobile-first homepage, typographic no-photo product cards, upload optimisation (sharp, WebP, max 1600px).
- Admin login: generic flood ceiling raised to 60/15 min; failed-password throttle (5 fails/15 min/IP) unchanged. Live login tests refuse production unless ALLOW_PROD_LOGIN=1; run them against a local `next start` (BASE=http://localhost:3101).
- Verified (local prod build, live DB): staff/role tests 18/19 (the one miss is the hidden-path check, which only applies on the real domain), COD order flow 9/9. Test orders purged.
- Staff passwords were issued once in chat; both accounts should change them at /control-room-8fj3k92jd/account.
