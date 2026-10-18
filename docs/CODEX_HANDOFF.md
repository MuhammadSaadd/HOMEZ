# homeX — Codex handoff (authoritative continuation document)

Written 2026-10-18 after the laptop shutdown interrupted the previous Claude Code session.
Labels: **[V]** verified in this session, **[R]** from earlier reports (`docs/stage-1-frontend-report.md`), **[A]** assumption.

> **Latest status:** section 15 records the completed Codex continuation on 2026-10-18 and supersedes
> earlier counts, test results and next actions where they differ.

## 1. Verified project state
- Root `D:\Website`, brand homeX, Next 14.2.3 / React 18 / TS / Tailwind 3 / Supabase / Vercel. [V]
- **No file was lost in the shutdown.** Last source edits are timestamped 2026-10-17 22:31; all are on disk and compile. [V]
- The interrupted work was a **catalogue-SSR performance change** (not covered by the stage-1 report): the
  catalogue is read server-side with a 60 s data cache and passed to client components as props. [V from code]
  - `src/lib/server/catalogIndex.ts` (new): `unstable_cache` reads of catalogue / categories / homepage sections; anon key only; failure -> `null`, never cached as "empty".
  - `src/app/(store)/page.tsx` (`revalidate = 60`) and `products/page.tsx` (`force-dynamic`) pass `initialItems` to `HomePageClient` / `ProductsPageClient` (new file, 1341 lines, split out of the old client page).
  - `src/lib/catalogIndexClient.ts` (new): client fallback fetch when the server read returned `null`.
  - Browse-mode product cards now come from the catalogue index; the per-page "card payload" request is used only for text search (`/api/storefront/product-search`).
- The performance numbers for this change were measured at 22:41 (lab, `perf2-ssr2.json`): 0 duplicate API calls on home/products, CLS 0. Not re-measured today. [R]

## 2. Git
- Branch `main`; HEAD `7101bee`. **Nothing committed, pushed or deployed.** [V]
- Working tree: 58 modified, 34 deleted, 24 untracked (`git status --short`). Untracked includes `docs/`, `public/`, `.claude/skills/`, `skills-lock.json`, brand PNGs at repo root, `src/components/brand|seo/`, `src/lib/{brand,shipping,departmentAvailability,departmentSummary,departmentIcons,imageHosts,catalogIndexClient}.ts`, `src/lib/server/catalogIndex.ts`, `src/app/{manifest.ts,icon.svg,apple-icon.png}`, `src/components/ui/{CartSkeleton,LazyMount,ProductImage,ServiceState}.tsx`, `products/ProductsPageClient.tsx`.
- **Everything is uncommitted**, so Git is the only backup of the 34 deleted files (old homepage sections, `data/products.ts`, etc.). Recommend the owner commit to a branch before Codex starts (not done: user forbade commits).

## 3. Files changed by the interrupted/resumed work (identifiable)
Interrupted perf pass: `src/app/(store)/{page,HomePageClient,layout}.tsx`, `products/{page,ProductsPageClient}.tsx`, `src/lib/server/{catalogIndex,storefrontPublicVisibility}.ts`, `src/app/api/storefront/catalog-index/route.ts`, `src/lib/{catalogIndexClient,departmentAvailability,departmentSummary}.ts`, cart/checkout/PDP (last touched 22:20).
This session: **no source edits were needed**; only this file and a short addendum to the stage-1 report.

## 4. Completed features with evidence
- `tsc --noEmit` exit 0; `next lint` "No ESLint warnings or errors"; `next build` exit 0 (run today, twice). [V]
- Fixture browser suite `verify.py` (Chromium, EN+AR, 390+1440), run today against a production build with the offline Supabase host: **76/80**; the 4 failures are one obsolete check (see 6). Covers: grid, cart/checkout unit price and totals, shipping threshold, order-success four states, department visibility, footer height, admin login/navigation/Homepage panel/partial-failure banner, no overflow at 390. [V]
- Failed catalogue/search requests show the unavailable panel with retry, not "no results" (search path re-probed today at 390px). Genuine empty search shows "No results found". [V]
- Earlier: axe 0 violations, three-engine overflow checks, stage-1 perf table. [R]

## 5. Incomplete / partial
- No real catalogue: the 119-row `WEB.xlsx` is **not imported** (see `docs/product-catalog-review.md`). Storefront has only ever run on `FIXTURE …` data.
- Search with real model numbers/brands/Arabic names is **unverified** (fixtures have 12 fake products named `FixtureBrand A/B/C`); `search-suggest` and `product-search` need a database. Ranking helpers exist in `src/lib/server/storefrontSearchPatterns.ts`.
- Admin products/orders/inventory screens with real data not exercised. Logo is temporary; Arabic brand copy is a working translation.

## 6. Current frontend findings
1. `verify.py` check **A2** ("failed card request shows unavailable panel") is **obsolete, not a bug**: browse mode no longer calls the card endpoint. The equivalent search-failure panel passes. Update or delete the check.
2. With the server read failing, home/products fall back to a client fetch and show the unavailable state after the Supabase retries (~7–22 s). [R, B7]
3. Stale-data behaviour [V]: `unstable_cache` keeps serving the last good catalogue when the DB later fails ("revalidating cache … fetch failed" in logs). Acceptable, but an outage is invisible to shoppers for as long as the cache entry exists.
4. Listing prices can lag the database by up to 60 s (checkout recomputes server-side). By design.
5. Return policy still says 14 days (legacy text).

## 7. Known backend / security issues (unchanged, none fixed)
B1 account orders matched by email string without confirmed-email check; B2 checkout ignores variants; B3 no server stock check; B4 in-memory rate limit; B5 default admin path in source; B6 CSP `unsafe-inline`; B7 Supabase retries delay error states; B8 triplicated shipping rule; B9 `/api/admin/snapshot` returns 200 with empty lists on failure; B10 admin 43 s loading when backend down; B11 legacy return/warranty text; B12 no order lookup for `/order-success`. Details and file/line evidence: `docs/stage-1-frontend-report.md`. RLS SQL in `supabase/security/` has **never been applied or tested**.

## 8. Test commands (all run today in `D:\Website`)
```
npx tsc --noEmit        # exit 0
npx next lint           # clean
npx next build          # exit 0  (see traps in 14)
```
Browser suite (not in repo): `…\Temp\claude\D--Website\8849443f-3cb2-4a9f-803e-eb14ed618cc3\scratchpad\` — `isoenv.sh` (offline Supabase host + test admin env), `fixtures.py`, `verify.py`. Needs `MSYS_NO_PATHCONV=1` and `NEXT_PUBLIC_APP_URL=http://localhost:4000` when building/starting from Git Bash. Copy these into the repo (e.g. `tests/lab/`) if Codex wants to keep them; the Temp path may be cleaned up. No database transaction, order, login against real Supabase, or payment was verified.

## 9. Catalogue state
119 rows, 110 distinct brand+model keys, 4 unusable rows, price conflicts V-102 / V-335 / V-413, 22 rows classifiable by model-prefix family, 97 need identification; no names, images, stock or approved prices. Full detail: `docs/product-catalog-review.md`. Departments are driven by live data (`departmentAvailability.ts`) so new categories appear automatically; `RETAIL_DEPARTMENTS` is intact.

## 10. Prioritised tasks for Codex
1. Owner approves decisions in 12 (D1–D7 in `docs/stage-2-plan.md`); commit current tree to a branch.
2. Move the lab harness into the repo; retire check A2; add a search check against realistic model strings.
3. Stage-2 checkout integrity (server-authoritative totals, variants, stock, idempotency) — `src/lib/server/storeCheckout.ts`.
4. Apply and test `supabase/security/*.sql` on the **new** project; fix B1, B9, B5.
5. Catalogue import per `product-catalog-review.md` §5 (staging, `client_approved = false`).
6. Then admin roles, fulfilment/COD, settings, shared rate limiting (stage-2 plan §3–5).

## 11. Key paths
Storefront data: `src/lib/server/catalogIndex.ts` -> `(store)/page.tsx`, `products/page.tsx` -> `HomePageClient`, `ProductsPageClient`; client fallback `src/lib/catalogIndexClient.ts`; normalisation `src/lib/storefrontNormalize.ts`; visibility rule `src/lib/server/storefrontPublicVisibility.ts`; money `src/lib/format.ts`, `src/lib/shipping.ts`; checkout `(store)/checkout/page.tsx` + `/api/store/checkout`; admin `src/components/admin/AdminControlSystem.tsx` (~6k lines — read ranges only), `src/lib/server/admin*.ts`, `middleware`; brand `src/lib/brand.ts`, `src/components/brand/`.

## 12. Owner decisions outstanding
D1 stock reservation timing; D2 delivery fees (50 EGP / free from 500 is unconfirmed); D3 admin roles; D4 post-confirmation order edits; D5 is the sheet PRICE the display price and who approves changes; D6 returns/warranty terms; D7 domain and sender identity (currently falls back to legacy `imzoneonline.com`). Also: final logo vector, Arabic tagline, business entity/address/hours, whether to keep `src/lib/import/**` retailer scrapers.

## 13. Exact next action for Codex
Run `git status --short` and confirm it matches section 2, ask the owner to commit/branch, then run the three commands in section 8. If green, start task 3 (checkout integrity) behind the decisions D1/D2.

## 14. Do not repeat or undo
- Do not re-audit the site, re-run the full browser/axe/performance matrices, or revert the SSR catalogue change, the department logic, the order-success honesty guard, the unit-price display, or the deletion of the 25 old homepage sections.
- Do not restore invented data (fake order numbers, default warranty/delivery text, "Exclusive bundle", Ads tab).
- Do not copy third-party retailer images or specs; do not invent product data.
- Do not point test runs at the real Supabase project; keep the offline host override.
- **Traps:** (a) Git Bash rewrites `/control-room-localtest` into a Windows path — set `MSYS_NO_PATHCONV=1` or admin returns 404; (b) `.next/cache/fetch-cache` persists across builds and silently serves the previous lab's catalogue (120 fixture products appeared today); delete it between differently-seeded runs; (c) a `next build` with the default `.env.local` prerenders `/` and may perform read-only anon catalogue reads against whatever `NEXT_PUBLIC_SUPABASE_URL` is set there — today's first build did this; later builds used the offline override.

## 15. Codex continuation completed — 2026-10-18

### Recovery and safety

- Verified the real dirty tree at `D:\Website`, the expected remote and Claude's reported 58 modified,
  34 deleted and 24 grouped untracked paths before application edits. [V]
- Reviewed tracked/untracked changes for credentials, private environment files, generated output and
  unintended deletion. No real credential was staged. `.env.local`, `.claude/settings.local.json`,
  `graphify-out/` and generated `tsconfig.tsbuildinfo` were excluded from the checkpoint. [V]
- Created local branch `recovery/claude-handoff-2026-10-18` and the single authorised recovery commit
  `f7485cf checkpoint: preserve Claude handoff state` (192 added, 57 modified, 34 deleted). [V]
- All work after the checkpoint is intentionally uncommitted. Nothing was pushed, deployed or connected
  to production/Supabase. [V]

### Storefront, search and cache

- Confirmed home, products and store layout use server-provided public catalog data with client fallback
  only when server data is unavailable. Failed requests return unavailable/503 states, not successful empty
  catalogs. No fixture data exists under `src` or `public`. [V]
- Added tagged invalidation for catalog, category and homepage mutations. The 60-second cache contains
  public fields only. Next may still serve the last good public listing beyond 60 seconds when
  revalidation fails; checkout does not trust that cache for price/stock. [V]
- Exact hyphenated model queries preserve `V-102`; exact compact model equality outranks partial matches.
  English and Arabic product-name fixture searches pass. Search suggestions share the corrected query-
  variant builder. [V fixture]

### Checkout and admin stabilisation

- Checkout now sends/validates `variantId`, reads current product/variant price and stock from the database,
  aggregates duplicate lines, validates required delivery fields, snapshots the variant label, maps stock
  failures truthfully and rejects the unsupported `online` method while the UI is COD-only. [V code + fixture]
- This is not sufficient for launch: stock checking and order/header line persistence are not one database
  transaction and no idempotency key exists. See `docs/HOMEX_DIFFERENTIAL_REVIEW_2026-10-18.md` (DR-1). [V]
- Admin snapshot reads independent tables concurrently; core-table failures now return 503 instead of
  zero-filled success. Service queries have a 12-second upper bound. In the offline fixture environment,
  the visible admin error state appeared after about 5.0 seconds (previous test remained loading beyond
  100 seconds). The error banner now has `role=alert`. [V fixture]
- Existing AdminControlSystem features were preserved: product/category/order/inventory/homepage panels,
  bilingual editing, drafts/publishing, image controls, filters and search. No fake success state or admin
  rewrite was added. Owner/Employee enforcement is designed in the Stage 2 plan, not provisioned. [V]

### Catalog preparation

- Re-read `WEB.xlsx` read-only: one `PRESONAL CARE ` sheet, 119 data rows, all 119 prices present (200-7450),
  all 119 descriptions blank, four missing models. V-102, V-335 and V-413 still have conflicting selling
  prices. The owner-confirmed `PRICE` meaning is now recorded as customer selling price; tax treatment,
  approval and refresh cadence remain open. [V]
- Added `catalog/pilot-12.json` and `catalog/README.md`: 12 draft products with workbook provenance,
  bilingual original copy, verified/specification references, selling prices, exact-model confidence,
  unresolved suffixes, null stock and uncleared image rights. No third-party image/description was copied
  and nothing was imported. [V]
- Product research used manufacturer/support evidence plus Egyptian retailer identification where needed.
  Five Philips base models still need their regional suffix confirmed; MG5720 remains deliberately
  ambiguous because official bundles differ. [V]

### Database and security boundary

- Replaced `docs/stage-2-plan.md` with an implementation-ready plan covering product/category/variant and
  inventory tables, atomic checkout, immutable lines, idempotency, Owner/Employee capabilities, audit,
  RLS/grants, media, search indexes, delivery/COD and returns. [V]
- No schema migration, Supabase project, user, password, bucket or product row was created. D1-D8 in that
  document are the remaining owner decisions. [V]

### Recovered tests and final evidence

- Moved Claude's reproducible Playwright fixture harness into `tests/lab/`, added pinned requirements,
  documentation and a PowerShell build/run wrapper. Replaced obsolete A2 with the real failed-search path
  and added exact-model, bilingual-name and COD-only API cases. [V]
- Final checks on the finished code: `npx tsc --noEmit` pass; `npx next lint` pass; production `next build`
  pass; `npm run test:catalog-search` pass; pilot JSON validation pass; Playwright Chromium **89/89** pass
  at 390 px and 1440 px in English and Arabic. [V fixture]
- The production build used fake local Supabase values. Its catalog reads failed explicitly during static
  generation and the build completed with unavailable semantics. These are fixture/offline results, not
  real-data or real-RLS verification. [V]

### Files changed after checkpoint

- Catalog/cache/search: `src/lib/server/catalogIndex.ts`, `storefrontCacheInvalidation.ts`,
  `storefrontSearchPatterns.ts`, `src/lib/catalog/smartSearch.ts`, product/category/homepage admin routes.
- Checkout: `src/lib/server/storeCheckout.ts`, `src/app/api/store/checkout/route.ts`,
  `src/app/(store)/checkout/page.tsx`.
- Admin: `src/app/api/admin/snapshot/route.ts`, `src/lib/server/adminSupabase.ts`,
  `src/components/admin/AdminControlSystem.tsx`.
- Tests/docs/data: `package.json`, `tests/`, `catalog/`, `docs/product-catalog-review.md`,
  `docs/stage-2-plan.md`, `docs/HOMEX_DIFFERENTIAL_REVIEW_2026-10-18.md`, this handoff.

### Remaining blockers and exact next step

- Not launch-ready: no real Supabase/RLS/schema test, no atomic stock/order transaction or idempotency,
  no approved delivery/returns/warranty/contact policy, unresolved workbook duplicates/prices/suffixes,
  unknown stock and no cleared product images. [V]
- Exact next step: owner answers D1-D8 and confirms the 12 pilot suffixes/prices/image sources. With explicit
  approval, create a non-production Supabase branch and implement only the atomic checkout/inventory/order-
  line, individual staff profile and RLS foundation, then run real end-to-end tests there. Do not import or
  deploy before that gate.
