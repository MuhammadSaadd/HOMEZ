# Ordering activation runbook (checkout + admin branch)

Ordering is closed in 3 layers; open all three, in this order, only after the owner and moderator accounts exist and sign in.

1. Accounts: `node --env-file=.env.local scripts/provision-staff.mjs owner "admin 123"` and `... moderator "moderator 123"` (hidden password prompt + auth self-test). Log in at `<ADMIN_BASE_PATH>/login (server env var; not published)`.
2. Database: `npx supabase db query --linked -f supabase/ops/enable_ordering.sql`.
3. Vercel Production env: `NEXT_PUBLIC_ORDERING_ENABLED=true`, `NEXT_PUBLIC_CONTACT_FORM_ENABLED=true` (contact messages appear in admin > Contacts), then one production deploy.
4. Smoke: `BASE=https://imzoneonline.com node --env-file=.env.local tests/live/live-site.mjs` (creates and deactivates a TEST product, places TEST orders), then cancel/purge test data with `/tmp/purge*.sql` style script (see LAUNCH_PROGRESS).
Rollback: `supabase/ops/disable_ordering.sql` and remove the two env flags (redeploy).

Verified before activation (local Postgres, `HOMEX_BASELINE=1 node tests/db/checkout.test.mjs`): atomic checkout, idempotency, concurrency, cancel-restores-once, RLS and role denials.
