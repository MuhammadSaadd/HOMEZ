# homeX Security Administration

This document describes the production security model and operational runbooks. It must never contain real secrets.

## 1. Current Security Model

- Next.js App Router runs storefront pages, admin pages, and API route handlers on Vercel.
- Public storefront reads use the Supabase anon key and must select only storefront-safe columns.
- Checkout, contact, admin writes, account order reads, image upload, and admin snapshot flows go through server API routes.
- Server API routes that need privileged database access use `SUPABASE_SERVICE_ROLE_KEY` through server-only helpers.
- Admin UI is behind the private admin base path and an HTTP-only signed admin session cookie.
- Admin mutating API calls require the admin session cookie plus `x-imzone-csrf`.
- Supabase RLS must enforce that anon/authenticated clients cannot write admin/catalog/order/contact tables directly.

## 2. Required Production Env Vars

Use Vercel environment variables and a password manager. Do not store values in the repo.

```env
NEXT_PUBLIC_SUPABASE_URL=<public>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<public>
SUPABASE_SERVICE_ROLE_KEY=<stored in Vercel env only>
ADMIN_USERNAME=<stored in password manager>
ADMIN_PASSWORD=<stored in password manager>
ADMIN_SESSION_SECRET=<stored in password manager>
ADMIN_BASE_PATH=/control-room-<rotated-secret-path>
NEXT_PUBLIC_ADMIN_BASE_PATH=/control-room-<rotated-secret-path>
```

Admin page:

```text
https://imzoneonline.com/${ADMIN_BASE_PATH}
```

## 3. Secret Rotation Checklist

- Record rotation owner, date, reason, and affected environments.
- Generate new values in the password manager only.
- Rotate `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Supabase, then update Vercel.
- Consider rotating `SUPABASE_SERVICE_ROLE_KEY`; rotate it if any local file, log, screenshot, build output, or external system may have exposed it.
- Rotate `ADMIN_PASSWORD`.
- Rotate `ADMIN_SESSION_SECRET`; this invalidates old admin cookies after redeploy.
- Update Vercel Production, Preview, and Development env vars intentionally.
- Redeploy after env updates. Do not deploy from this runbook without owner approval.
- Log out existing admin sessions after rotating `ADMIN_SESSION_SECRET`.
- Run the smoke tests below before declaring rotation complete.
- Store no generated values in tickets, markdown, chat, logs, or screenshots.

## 4. Vercel Env Update Checklist

- Open Vercel project settings for IM ZONE.
- Update only the target variable.
- Confirm environment scope: Production, Preview, Development.
- Exact Vercel env names to verify:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `ADMIN_USERNAME`
  - `ADMIN_PASSWORD`
  - `ADMIN_SESSION_SECRET`
  - `ADMIN_BASE_PATH`
  - `NEXT_PUBLIC_ADMIN_BASE_PATH`
- Trigger a fresh production deployment.
- Confirm the deployment uses the new env values.
- Verify no secret appears in build logs.

## 5. Supabase Key Rotation Checklist

- Confirm all server APIs use `SUPABASE_SERVICE_ROLE_KEY` only from Vercel env.
- Rotate Supabase anon key and service role key from Supabase dashboard.
- Update `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
- Redeploy production.
- Confirm browser storefront requests use the new anon key after redeploy.
- Run storefront browse/search/PDP smoke tests.
- Run checkout/contact/account-order smoke tests.
- Revoke the old service role key after production verification.

## 6. Admin Password / Session Secret Rotation Checklist

- Generate a new high-entropy `ADMIN_PASSWORD`.
- Generate a new high-entropy `ADMIN_SESSION_SECRET`.
- Update Vercel env vars.
- Redeploy production.
- Confirm old admin cookies stop working.
- Confirm admin login works with the new password.
- Confirm admin product activation, image upload, order status update, and logout work.

Local files that must not be shared:

- `.env`
- `.env.local`
- `.env.*` except `.env.example`
- `.vercel/`
- Vercel build logs containing env expansion
- Supabase dashboard screenshots showing keys
- Any exported admin snapshot or catalog report that includes source/import/reference fields

Folders created or changed by this security runbook:

- `ADMIN/`
- `supabase/security/`
- `src/app/api/admin/`
- `src/app/api/store/`
- `src/app/(store)/`
- `src/lib/`
- `scripts/`

## 7. RLS Rollout Checklist

- Run `supabase/security/01_rls_diagnostics.sql` first.
- Review all current grants, policies, and tables with public access.
- Confirm storefront code does not rely on inactive/unapproved products or source/import fields.
- Confirm checkout/contact/account order APIs work through server routes.
- Review `supabase/security/02_rls_manual_apply.sql` with a Supabase owner.
- Schema history lives in `supabase/migrations` (apply in order); RLS diagnostics and smoke tests are in `supabase/security`.
- Apply in a staging project first.
- Run `supabase/security/03_rls_smoke_tests.sql`.
- Run application smoke tests.
- Apply production only after staging passes.

## 8. Smoke Test Checklist After Rotation

- Home page loads with hero/homepage sections.
- Products page loads active, approved products only.
- Search suggest returns results for a two-character query and no source/reference fields.
- PDP loads active product, variants, approved reviews, and gallery images.
- Cart add/update/remove persists locally.
- Guest checkout creates one order through `/api/store/checkout`.
- Contact form submits through `/api/store/contact`.
- Logged-in account order history loads through `/api/store/account-orders`.
- Admin login works at the configured admin base path.
- Admin product activation/deactivation works.
- Admin image upload rejects SVG and accepts JPEG/PNG/WebP under limits.
- Admin logout clears the session.

## 9. Emergency Rollback Steps

- If RLS breaks storefront reads, run the reviewed rollback file for the affected table only.
- If checkout/contact breaks, confirm server API env vars first; do not grant anon writes unless a rollback owner approves.
- If admin breaks after secret rotation, restore the previous Vercel env values from the password manager and redeploy.
- If Supabase key rotation breaks production, temporarily restore the previous keys in Vercel, redeploy, then investigate.
- If a secret is exposed, rotate it immediately and treat all existing sessions/tokens as compromised.
