# homeX launch progress (resume here after any context reset)

Branch `recovery/claude-handoff-2026-10-18`. Nothing pushed, deployed, or connected to a live Supabase/Vercel project by this work.

## Done (2026-10-19)
- Verified repo/branch/handoff docs. Workbooks located: `C:\Users\drbbo\Downloads\{WEB.xlsx, WEB (1).xlsx, PRICE.xlsx}`.
- **Atomic checkout (release blocker DR-1) implemented and tested on real Postgres 18:**
  - `supabase/migrations/20261019000100_checkout_foundation.sql`: `create_order_atomic(jsonb)` (idempotency, aggregation, ordered row locks, server pricing in piastres, stock deduction, immutable lines, movements, status history, one transaction), `transition_order_status` (state machine, restock on cancel), staff/permissions/settings/audit tables, append-only triggers, RLS + grants (functions executable by `service_role` only).
  - `src/lib/server/storeCheckout.ts`, `api/store/checkout/route.ts`, checkout page (idempotency key), `api/admin/orders/[id]` now call the RPCs.
  - `tests/db/checkout.test.mjs` — **48/48 pass** (last-unit race 12 buyers -> 1 order; 8 parallel same-key -> 1 order; rollback; RLS/grant denials). Run: see `tests/db/README.md`.
  - `tsc` and `next lint` clean after the change.
- Policy encoded as defaults pending owner approval: deduct stock at order creation, restore on cancel (D1); NULL stock = not orderable; **no delivery fee exists until `store_settings.delivery` is set** (checkout refuses with DELIVERY_NOT_CONFIGURED -> 503 "Ordering is not open yet").

## Blockers (need owner)
1. Supabase: no new project/CLI/credentials available here. Need a project under the homeX account and a way to run migrations (Supabase CLI login via `! npx supabase login`, or SQL editor).
2. **Legacy baseline schema is not in the repo.** The code expects `products` (~100 columns, see `adminSnapshotSelect.ts`), `product_variants`, `orders`, `order_items`, `categories`, `homepage_sections`, `bundles*`, `product_reviews`, `contact_messages`, `product_images`. The foundation migration is additive to them. A baseline migration must be written (from code) before applying to a fresh project.
3. Business inputs D1, D2, D5–D8 (see questions in chat / `docs/stage-2-plan.md` §8). Stock quantities for products to publish. Image rights/source. Production admin email.
4. Admin auth is still the legacy env username/password cookie (`adminAuth`, middleware). Replace with Supabase Auth + `staff_profiles` after the project exists (cannot be tested before).
5. Catalog: pilot 12 are drafts with null stock; 5 Philips suffixes unconfirmed; V-102/V-335/V-413 price conflicts.

## Next steps (in order)
1. Owner answers questions -> create Supabase project -> write baseline migration -> apply both migrations -> rerun `tests/db` equivalent against it.
2. Seed `store_settings.delivery` (`{"flat_fee_piastres":..,"free_over_piastres":..}`) from approved D2; align cart/checkout display (`src/lib/shipping.ts`) with it (B8).
3. Supabase Auth owner + admin guard swap; staff capabilities enforced server-side.
4. Import approved pilot products as drafts, add stock + cleared images, publish.
5. Vercel preview -> E2E -> GO/NO-GO -> approval -> production cutover. Check which Vercel account owns the existing imzoneonline.com project first; do not move DNS.
