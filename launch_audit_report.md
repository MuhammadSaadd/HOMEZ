# IM ZONE Launch Audit Report

Audit date: 2026-04-29

## Build / Runtime

- PASS: `npm.cmd run build`
- PASS with warnings: `npm.cmd run lint`
- PASS: production smoke test with `next start -p 3020`
- Smoke-tested routes: `/`, `/products`, `/categories`, `/admin/login` all returned HTTP 200.

Remaining warnings:

- `src/app/(store)/products/page.tsx:112` missing hook dependency `resolveCategoryParam`.
- `src/app/(store)/products/page.tsx:196` missing hook dependency `slugsUnder`.
- `src/components/home/HeroBanner.tsx:112` complex hook dependency.
- `src/components/home/HeroBanner.tsx:145` uses raw `<img>` instead of `next/image`.

## Critical Blockers

- No active/ready catalog in the generated client summary. `reports/client_product_catalog_summary.md:3-8` reports 575 total products, 573 missing images, 268 missing prices, 575 pending approval, and 0 active/ready products. Code builds, but the storefront can look empty if Supabase matches this workflow state.

## High Priority Issues

- Product list query only filters `is_active = true` in `src/app/(store)/products/page.tsx:84`; it relies on the database guardrail to keep unapproved/hidden/deleted products inactive. Confirm `scripts/sql/products_activation_guardrail.sql` has been applied in Supabase before client demo.
- Admin product table exposes operational text `expected: ...` in `src/components/admin/AdminControlSystem.tsx:3475`. Acceptable for internal admin, but not polished for a picky client walkthrough.
- Admin console logging is extensive in `src/components/admin/AdminControlSystem.tsx:946`, `1982`, `2029`, `2071`, `2081`, `2136`, `2533`, and `2552`. Not visible in UI, but noisy during a client QA session with dev tools open.

## Medium / Low Issues

- Lint warnings remain in product filters and hero image code. They do not fail build, but should be cleaned up after handoff.
- Admin product table has `min-w-[1180px]` at `src/components/admin/AdminControlSystem.tsx:3407`; mobile remains usable through horizontal scroll, but it is not comfortable for heavy admin work on phones.
- Catalog import/quality tables intentionally use horizontal scroll. Good enough for admin, not ideal on small screens.
- Product cards now use white image containers and full object-contain images, but catalog completeness is the limiting factor because most products still need images.

## Security / Safety

- Admin pages are protected by middleware in `src/middleware.ts`.
- Admin image upload route checks admin session at `src/app/api/admin-product-image-upload/route.ts:31`.
- Upload path is constrained through slugified category and filename segments.
- Fixed: upload route now rejects non-WebP files and files over 5 MB.
- No Supabase service role key was found in frontend code during the inspected paths.

## Data Integrity

- DB guardrail script exists and prevents active products unless approved, priced, imaged, not hidden, and not deleted.
- Fixed: PDP direct route now requires `is_active = true`.
- Generated catalog reports show the catalog is still in review state and not client-ready as a live catalog unless the intent is to show the admin workflow only.

## Visual QA

- Header, nav, footer, category page, products page, and admin login route render by smoke test.
- Product card image area is white and object-contain after fix.
- Missing image state shows `Image pending`.
- No browser screenshot tooling was available in this run; visual judgment is based on code inspection and HTTP render smoke checks.

## Verdict

READY WITH WARNINGS for internal/client workflow demo.

NOT READY as a finished public ecommerce catalog until product approvals, prices, and images are completed or seeded with ready products.
