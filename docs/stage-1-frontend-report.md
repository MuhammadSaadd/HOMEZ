# homeX — Stage 1 frontend report (2026-10-17)

Scope: visual rebrand, frontend performance, responsiveness/accessibility, security inspection.
No database, environment value, API contract, auth mechanism or payment code was changed.
Nothing was committed, pushed or deployed.

## Test conditions

- Local production build (`next build` + `next start`, port 3100) with Supabase/admin env
  **overridden in-process only** (`NEXT_PUBLIC_SUPABASE_URL=https://homex-offline-fixture.supabase.co`,
  a non-resolving host). `.env.local` was not modified. No traffic reached the old database.
- Populated-UI checks used **test fixtures** (12 fictional products named `FIXTURE …`, inline SVG
  images) served only via Playwright request interception. Write endpoints
  (`/api/store/checkout`, `/api/store/contact`, Supabase auth/writes) were aborted. No orders,
  accounts or product changes were made.
- Engines actually run: Playwright Chromium, Firefox and WebKit builds on Windows 11.
  WebKit and Firefox were run through a local HTTPS proxy: the site's CSP
  `upgrade-insecure-requests` makes WebKit upgrade `http://localhost` asset requests, so a plain-HTTP
  WebKit run renders unstyled (an earlier run that did this was discarded). CSP was not disabled.
  **Not tested:** physical iPhone/Android devices, real Safari on macOS/iOS, Samsung Internet.
  Mobile results are viewport emulation only.

## Performance (lab, not field Core Web Vitals)

Playwright Chromium, 390×844 @2x, CPU 4× slowdown, ~slow 4G (150 ms RTT, 1.6 Mbps down),
cold cache, backend unavailable (Supabase requests aborted), median of 3 runs.
Byte figures are decoded (uncompressed) sizes.

| Page | LCP ms (before → after) | CLS | TBT ms | Fonts KB | CSS KB |
|---|---|---|---|---|---|
| `/` | 1156 → 1928 ¹ | 0 → 0 | 472 → 504 | 87 → 24 | 109 → 81 |
| `/products` | 1052 → 872 | **0.618 → 0** | 332 → 190 | 87 → 24 | 109 → 81 |
| `/categories` | 2072 → 1756 | 0 → 0 | 636 → 339 | 87 → 24 | 109 → 81 |
| `/cart` | 1200 → 936 | 0 → 0 | 597 → 232 | 87 → 24 | 109 → 81 |
| `/checkout` | 1232 → 892 | 0.065 → 0.069 | 777 → 202 | 87 → 24 | 109 → 81 |
| `/contact` | 2080 → 1796 | 0 → 0 | 576 → 275 | 87 → 24 | 109 → 81 |
| `/about` | 2080 → 1744 | 0 → 0 | 654 → 326 | 87 → 24 | 109 → 81 |

¹ Not like-for-like: before, the homepage never left its loading skeleton when the backend was
unavailable, so LCP measured a grey placeholder. After, LCP is the real hero headline.

Build output (first-load JS): `/` 194 → 187 kB; other routes within ±2 kB.

Changes behind these numbers: one variable Latin font (Manrope) replaces Inter + IBM Plex Sans
(8 static weights); Arabic font (Readex Pro) is not preloaded and only downloads when Arabic
renders; static hero renders without waiting for catalogue data; `/products` Suspense fallback
now mirrors the final layout (CLS fix); decorative infinite animations removed; global
reduced-motion handling.

Known remaining: client-rendered pages still ship ~760–920 kB decoded JS (mostly
supabase-js + page code); the homepage is fully client-rendered. Moving catalogue reads to
server components would be the next large win (stage 2, touches data fetching).

## Responsiveness and accessibility (verified)

- Overflow audit, EN and AR: Chromium 18 routes at 360/390/768/1024/1440 + 844×390 landscape
  (183 checks); Firefox and WebKit 17 storefront routes at 360/390/768/1440 + landscape
  (139 checks each, every page confirmed styled). Result: no horizontal overflow, no clipped
  offenders, no page errors.
- Backend-unavailable states verified in Chromium (Supabase aborted): home, products, product
  page and offers show the "can't be loaded" panel with retry. Because the Supabase client
  retries, the panel appears after ~7 s (product/offers) and longer on the homepage.
- axe-core 4.10.2 (WCAG 2.0/2.1 A + AA rules), 13 routes × EN/AR × 390/1440:
  **0 violations** after fixes. Automated rules do not cover everything (e.g. reading order,
  meaningful alt text); a manual screen-reader pass has not been done.
- Keyboard: skip link is the first tab stop and moves focus to `<main>`; every tested tab stop
  shows a visible focus indicator; Escape closes the mobile menu and mega menu.
- **Correction — admin 404 was a test-harness artefact, not a site bug.** Git Bash (MSYS) rewrote
  the test value `/control-room-localtest` into `C:/Program Files/Git/control-room-localtest`
  when launching the build, so the compiled middleware used that path. Rebuilt with
  `MSYS_NO_PATHCONV=1`: login page 200, unauthenticated dashboard redirects to login, sign-in API
  200 with a `Secure; HttpOnly; SameSite=strict` cookie. (Admin login, navigation, Homepage panel and
  390px overflow were then checked in the final pass below; admin tables and forms with real data
  were not.)

## Security review

Method: diff review of all stage-1 changes (differential-review triage) plus inspection of
existing server code. Built client bundles were searched for the (fake, test-only) secret values.

### Verified / fixed in this stage
- **No secrets in client bundles.** Service-role key, admin password and session secret test
  values were absent from `.next/static`. The admin path appears only in admin-route chunks.
- **Invalid structured data fixed.** JSON-LD was React-entity-escaped (invalid). Now emitted via
  `src/components/seo/JsonLd.tsx`, which escapes `<`, `>`, `&` (product names cannot break out
  of the script element). This is the only new `dangerouslySetInnerHTML`.
- **Fabricated customer-facing data removed:** random fake order number on `/order-success`
  when no `?order=` was present; "estimated delivery = today + 3 days"; default warranty and
  delivery texts injected into every product (`storefrontNormalize.ts`); generic product
  "highlights"; "Exclusive bundle offer" on auto-generated pairings; "most viewed" rail label.
- Failed requests are no longer rendered as empty results: home, products list **and its card/search
  requests**, product page, offers, categories, account orders, and the admin dashboard (partial
  snapshot failures now show a banner).
- No removed validation: CMS links still pass through `safeHref`; homepage metadata whitelist
  retained. No API route, `src/lib/server/*`, middleware or `next.config.js` changes.

### Backend findings — deferred (not changed in this stage)

| # | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| B1 | High (if email confirmation is off) | Account order history is matched by **email string**, not user ID, and the route does not check `email_confirmed_at`. If Supabase Auth allows unconfirmed sign-ups, anyone can register with a victim's email and read their guest orders (name, phone, address). | `src/app/api/store/account-orders/route.ts:41-54` | Require `user.email_confirmed_at`; store `user_id` on orders at checkout and filter by it. Verify the Auth "Confirm email" setting on the new project. |
| B2 | Medium (integrity) | Checkout ignores variants: client sends only `productId`+`quantity`; server prices with the base product. Variant prices that differ cause a total-mismatch failure, and orders don't record the chosen variant. | `src/app/(store)/checkout/page.tsx` (request body), `src/lib/server/storeCheckout.ts:59-121` | Send `variantId`; price and validate variants server-side; persist variant on order items. |
| B3 | Medium | Server checkout does not check stock; out-of-stock items can be ordered. | `src/lib/server/storeCheckout.ts` select list (no stock column) | Validate `stock_count` server-side (ideally decrement in a transaction/RPC). |
| B4 | Medium | Rate limiting is an in-memory `Map` per server instance; on serverless it resets per instance/cold start. UA blocking (`curl`, `wget`, …) is trivially spoofed. | `src/lib/server/rateLimit.ts:7-14` | Use a shared store (e.g. Upstash Redis / Vercel firewall rate-limit rules) for checkout, contact, login and catalogue routes. |
| B5 | Low–Medium | Hard-coded default admin path is in source; `.env.local` sets no `ADMIN_BASE_PATH`, so any environment without it uses the public default. (A hidden path is not an auth boundary; admin APIs do enforce session + CSRF — verified that every mutating admin handler calls `rejectAdminMutationIfInvalid`.) | `src/lib/adminBasePath.ts:11` | Fail closed when the env var is missing in production; rotate the path. |
| B6 | Low | CSP allows `'unsafe-inline'` scripts, weakening XSS defence. | `next.config.js:10` | Move to nonce-based CSP via middleware when analytics scripts are reworked. |
| B7 | Low | Supabase query retries make backend outages take 7–22 s to surface as an error state (client and `catalog-index` route both retry). | `@supabase/postgrest-js` default `retry: true` | Consider `.retry(false)` or an abort timeout on storefront reads; homepage already skips its duplicate fallback on 503. |
| B8 | Info | Shipping rule (free ≥ 500 EGP, else 50) is duplicated in cart, checkout and server. | `cart/page.tsx:16`, `checkout/page.tsx:48`, `storeCheckout.ts:123` | Single shared constant; confirm the rule for homeX. |

### Not verified (needs backend tests against the new database)
RLS policies, login/session behaviour, checkout order creation, uploads to storage, admin CRUD.
The SQL in `supabase/security/` has not been applied or tested as part of this stage.

## Brand assets and business information — outstanding

- **Logo is a temporary treatment.** The X is traced from the supplied raster
  `homeX Wordmark on Warm Off-White.png`; "home" is Manrope ExtraBold text
  (`src/components/brand/HomexLogo.tsx`). Replace with the original vector master.
- Social image `public/brand/homex-og.jpg` is cropped from the same raster. App icons
  (`src/app/icon.svg`, `apple-icon.png`, `public/brand/homex-icon-*.png`) use the traced X.
- Arabic tagline (`طريقة أذكى لبيتك`) and Arabic brand-story copy are working translations.
- **Domain:** no homeX domain approved. Metadata/sitemap use `NEXT_PUBLIC_SITE_URL`, falling back
  to the legacy `https://imzoneonline.com` (`src/lib/brand.ts`).
- Missing business info (removed rather than invented): legal entity name, business address
  (old "Alexandria" line removed), working hours, reply-time commitment, delivery coverage and
  timing, warranty terms. Contact details remain env-driven (`NEXT_PUBLIC_STORE_PHONE`,
  `NEXT_PUBLIC_WHATSAPP_URL`, `NEXT_PUBLIC_STORE_EMAIL`).

## Cleanup items

- Done in the final pass: 31 unreachable files deleted (see below). Still present on purpose:
  `src/lib/import/**` (cafelax / elalfy / raya scrapers) and `src/lib/catalog/brandNormalizer.ts`,
  unreachable from the app but possibly useful for the catalogue rebuild. They scrape third-party
  retail sites; decide whether that is something homeX wants to keep.
- Technical identifiers intentionally unchanged: `imzone_admin_session` cookie, `x-imzone-csrf`
  header, `imzone_*` sessionStorage keys, legacy-brand data-quality rules, the legacy-brand denylist
  in `brandDisplay.ts`.
- `graphify-out/` does not exist; CLAUDE.md/AGENTS.md now say so.
- Return policy still says **14 days** (`return-policy/page.tsx:24-25`). Legacy text, not approved for homeX.

## Final pass (this session): catalogue-aware navigation, truthful states, admin cleanup

Scope: frontend only. No database, environment value, API route, server code, auth, payment,
commit, push or deploy. `src/lib/shipping.ts` mirrors (does not change) the server shipping rule.

### Changes
- **Product workbook audited** -> `docs/product-catalog-review.md` (119 rows, 110 distinct
  brand+model keys, 4 unusable rows, conflicts V-102 / V-335 / V-413, 22 rows tentatively
  classifiable by model-prefix family, 97 need identification, price column unapproved).
  Nothing imported.
- **Departments follow live data** (`src/lib/departmentAvailability.ts`): header menu, mobile menu,
  footer, homepage strip, `/categories` and the products filter list only departments that have
  approved products, with sub-lines from the real child shelves (no hard-coded "Air fryers, Kettles").
  Catalogue unavailable -> plain links / unavailable panel, never an empty list. New spreadsheets
  appear automatically through `category_parent` / `subcategory`. Departments with no confirmed stock
  are hidden, not deleted (`RETAIL_DEPARTMENTS` is unchanged).
- **Hard-coded old inventory removed from ranking:** the IM ZONE brand allowlist in
  `smartSortProducts` (ranked old brands above all others) is gone.
- **A. Products grid:** confirmed a **real defect plus a fixture gap**. The count came from
  `catalog-index` but cards come from a second request whose failure was swallowed
  (`.catch(() => setGridProducts([]))`), showing an empty grid under "12 products". It now shows the
  unavailable panel with retry (same for search). The fixtures also lacked that route; added.
- **B. Totals:** arithmetic was correct (5,750 x 1 and 2,350 x 2 = 4,700 are *line totals*; 10,450 is
  their sum). The defect was missing unit prices: cart and checkout now show "unit each" for
  quantity > 1. Prices: Latin digits + `EGP` / `ج.م` through one formatter (the Arabic cart previously
  mixed Arabic-Indic digits with Latin "EGP"). Shipping constants shared by cart and checkout.
- **C. Order success:** confirmed state only when this browser holds a checkout record whose order ID
  matches the URL; otherwise an "unconfirmed" state with no green check and no order number. Purchase
  analytics previously fired for **any** `?order=` value; now only in the confirmed state. This is a
  UI-honesty guard, not verification: sessionStorage is editable and no backend lookup exists.
- **D. Mobile:** footer 633px tall at 390px (Shop and Help side by side); cart remove button moved up
  beside the name; product counts use correct Arabic agreement (3 منتجات / 11 منتجًا); hard-coded
  `text-left` fixed for RTL; product-count line no longer says "(full active catalog)".
- **E. Copy:** 17 unused dictionary keys carrying claims removed (weekend offers, fast delivery,
  official warranty, TVs...); department buying guidance, error messages and the offers intro rewritten
  in plain Egyptian-professional Arabic; "Delivery support" at checkout replaced by a neutral contact
  line. Brand and model strings untouched.
- **Admin:** Ads tab removed (no live dependency: its pixel ID lived only in the admin's localStorage;
  it also held unapproved claims). Settings hidden unless `NEXT_PUBLIC_SHOW_ADMIN_SETTINGS_PREVIEW=true`
  (screen and its logic kept). Import stays hidden unless `NEXT_PUBLIC_SHOW_DEV_IMPORT_META=true`
  (unchanged). Homepage: hero-slide controls and non-banner section types hidden unless
  `NEXT_PUBLIC_SHOW_LEGACY_HOMEPAGE_CONTROLS=true`; **kept** promo banner, installment bar and custom
  banners because the storefront still renders them; obsolete "no active hero slide" alerts removed.
  Hidden rows stay in the draft, so saving does not delete them. New banner when the snapshot reports
  `partial_errors` (previously the admin showed zeros as if there were no data).
- **Deleted (reference-checked with an import-graph walk from all Next entry points):** 25 old homepage
  sections, `ui/Button`, `ui/CategoryCard`, `data/categories.ts`, `data/products.ts`, `lib/brands.ts`,
  `lib/homepageHeroProfessional.ts`. Recoverable from Git.

### Verification actually run (local, isolated: fake Supabase host, fixtures labelled FIXTURE)
- `tsc`, `next lint`, `next build`: all pass. Run once after the batch, then again after each defect
  the tests found (admin banner, count wording): last run clean.
- Targeted browser suite (`verify.py`, Chromium, EN+AR, 390+1440): **80/80 passed** - grid renders 12
  cards; failed card request shows the panel and never "no products"; cart line/unit/subtotal/
  shipping, quantity change, under-threshold shipping 50, cart = checkout totals; order-success four
  states; departments shown/hidden/unavailable; footer height; admin login, nav, Homepage panel,
  banner on backend failure, no overflow at 390.
- Changed pages in three engines (10 pages x EN/AR x 390/1440, with a "page is styled" check):
  Chromium 40, WebKit 40, Firefox 40 - no overflow, no errors. WebKit/Firefox ran through the local
  HTTPS proxy (CSP `upgrade-insecure-requests`).
- axe-core 4.10.2, WCAG 2.0/2.1 A+AA, 15 pages x EN/AR x 390/1440: **0 violations**; skip link,
  focus visibility and Escape-to-close pass.
- Performance, same conditions as the baseline (390px, 4x CPU, slow 4G, backend unavailable, median
  of 3): LCP 0.9-1.9 s, CLS 0 on all pages except checkout 0.069 (baseline 0.065), TBT 195-419 ms, CSS
  74 kB, fonts 24 kB. Unchanged within noise from the first pass.
- **Not run this pass:** landscape and 360/768/1024 widths, physical devices, real Safari, screen reader.
  Fixture results prove UI behaviour only, **not** real catalogue, order, account or payment behaviour.

### New backend-dependent findings
| # | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| B9 | Medium | `/api/admin/snapshot` answers **200** with empty lists when tables cannot be read (only `partial_errors` hints at it), so a database outage looks like "no data". Frontend now shows a banner; the API should not report success. | `src/app/api/admin/snapshot/route.ts:47-113` | Return a non-2xx / `ok:false` when core tables fail. |
| B10 | Low | With the backend down, the admin sits on "Loading admin data..." for ~43 s (client retries). | measured | Timeouts / `.retry(false)` on admin reads. |
| B11 | Medium (legal/business) | Return policy hard-codes **14 days** from IM ZONE. Terms/policies also name "the brand, supplier or authorized service provider" for warranty. | `return-policy/page.tsx:24-25`, `terms/page.tsx` | Confirm homeX terms before launch. |
| B12 | Info | Order confirmation cannot be verified: there is no order lookup endpoint a guest can call, so `/order-success` can only trust this browser's checkout record. | `order-success/page.tsx` | Add a server order-reference check (stage 2, with idempotent checkout). |
| B8 | Info | Shipping rule (free from 500 EGP, else 50) is still triplicated (server + `src/lib/shipping.ts`); still unconfirmed for homeX. | `src/lib/shipping.ts`, `storeCheckout.ts:123` | Decision D2 in `docs/stage-2-plan.md`. |

### Unresolved
- No real catalogue: the workbook is a personal-care price list with no names, images, stock or
  approved prices (see `docs/product-catalog-review.md`). Storefront is verified only against fixtures.
- Admin tables/forms with real data, orders drawer, bulk actions: not exercised (no backend).
- Temporary logo, Arabic tagline/brand copy, domain, business details: see section above.

### Status
**Frontend stage: not declared complete.** The scoped frontend work builds, type-checks, lints and passes
the fixture-based browser, accessibility and performance checks listed above. It has not been verified
against a real catalogue, database, orders, accounts or payments, nor on physical devices. The website
is **not production-ready**; see `docs/stage-2-plan.md` for the backend work and decisions required.

## Addendum 2026-10-18 (after interrupted session)

- Interrupted work was recovered intact: catalogue is now read server-side (`src/lib/server/catalogIndex.ts`, 60 s data cache) and passed to the home and products clients. Browse-mode product cards come from that index; the "card payload" request is used only for text search, so check **A2** above (failed card request) no longer applies to browse. Search failures still show the unavailable panel (re-checked).
- Re-run today: tsc, lint, build pass; fixture suite 76/80 (only the obsolete A2 fails).
- Trap: `.next/cache/fetch-cache` survives rebuilds and can serve a previous run's fixture catalogue. See `docs/CODEX_HANDOFF.md` for the authoritative continuation state.
