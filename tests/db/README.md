# Database tests (real Postgres)

`checkout.test.mjs` starts a throwaway Postgres via `embedded-postgres`, stubs Supabase roles/`auth`
(`stub-supabase.sql`), applies `supabase/migrations/*checkout_foundation.sql` twice, and checks atomic
checkout, idempotency, concurrency, rollback, the order state machine and role denials.

The two packages are intentionally not project dependencies. Install them outside the repo and point the
script at the repo root:

```
mkdir %TEMP%\pgtest && cd %TEMP%\pgtest && npm init -y && npm i embedded-postgres pg
copy D:\Website\tests\db\checkout.test.mjs t.mjs
set HOMEX_ROOT=D:\Website && node t.mjs
```

The stub tables model only the columns the checkout function touches. Re-run against a real Supabase branch
once the baseline schema exists; the stubs are not a substitute for the real schema.
