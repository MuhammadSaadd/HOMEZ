# homeX

Egyptian home-appliance and personal-care store. Next.js 14 (App Router), React 18, TypeScript, Tailwind 3, Supabase (Postgres, Auth, Storage), deployed on Vercel. English and Arabic (RTL), cash-on-delivery checkout (flat EGP 90 shipping, no tax).

## Getting started
1. `cp .env.example .env.local` and fill in the Supabase project URL, anon key and service-role key (server only, never `NEXT_PUBLIC_`), plus the admin variables.
2. `npm install`
3. `npm run dev`

## Layout
- `src/app/(store)` storefront pages, `src/app/admin` admin UI, `src/app/api` route handlers
- `src/lib/server` server-only helpers (service-role Supabase client, rate limiting, CSRF, sessions)
- `src/lib/catalog/smartSearch.ts` bilingual search scoring
- `supabase/migrations` ordered schema history; `supabase/seed` catalogue data; `supabase/ops` activation scripts; `supabase/security` RLS diagnostics
- `catalog/` catalogue data-maintenance scripts and the price-research record
- `tests/` see "Checks" below
- `docs/` operational notes (`OPERATIONS.md`, `CHECKOUT_ACTIVATION.md`), brand reference images; `ADMIN.md` is the security runbook

## Checks
```
npx tsc --noEmit
npm run lint
npm run build
npm run test:catalog-search      # synthetic search fixtures
npm run test:search-real         # search regression over tests/fixtures/published-catalog.json
npm run test:footer              # Ivori Digitals attribution
```
Browser and API suites (need a running `next start` and `.env.local`; they create `TEST ORDER` rows, see `docs/OPERATIONS.md` for cleanup):
```
BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-storefront-ui.py
BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-customer-journey.py
BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-checkout-ui.py
BASE=http://localhost:3111 node tests/live/verify-admin-unauth.mjs
```
Database tests (embedded Postgres, 63 checks) are described in `tests/db/README.md`.

## Credit
The footer carries "Powered by Ivori Digitals" linking to https://www.ivoridigitals.com/ (`src/components/layout/IvoriCredit.tsx`).
