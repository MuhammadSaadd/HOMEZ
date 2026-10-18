# homeX differential review — Claude handoff stabilisation

Scope: recovery checkpoint `f7485cf` plus the uncommitted stabilisation changes made after it. This is a
differential review of the interrupted server catalog/cache, search, checkout and admin-loading work. It
does not repeat the completed Stage 1 audit in `docs/stage-1-frontend-report.md`.

Recommendation: **conditional; not launch-ready**. The storefront/cache changes are safe for fixture use,
but real checkout must move to the Stage 2 database transaction before production orders are accepted.

## Findings

### DR-1 — High — Checkout persistence and inventory are not one transaction

Evidence: `src/lib/server/storeCheckout.ts:214-230` inserts the order header and then inserts order items
in a second request. Price and stock are freshly read and duplicate lines are now aggregated, but the
stock check at `:152-158` is still read-then-act and does not reserve or deduct stock. A second checkout can
consume the same last unit; an item insert failure can leave an orphan order header. There is also no
idempotency key, and the current order-item schema records the variant label but not a `variant_id`.

History: these two inserts and the client-total comparison trace to initial commit `6e570c4`; the
stabilisation did not introduce them. Blast radius is the public `/api/store/checkout` path and every paid/
COD order it creates.

Required action: block launch checkout until one Postgres transaction/RPC performs idempotency, current
price lookup, variant ownership, row locking, stock reservation/deduction, order + immutable line insert
and movement/history insert. The implementation contract and concurrency tests are in
`docs/stage-2-plan.md`.

### DR-2 — Medium — Listing data may remain stale beyond the nominal 60 seconds during an outage

Evidence: `src/lib/server/catalogIndex.ts:72-83` uses `unstable_cache` with a 60-second revalidation.
Reads throw on database failure and the public wrappers at `:88-112` return `null`, which produces an
unavailable state on a cold failure. Next's stale-while-revalidate behaviour can, however, keep returning
the last successful public listing when a revalidation attempt fails.

Privacy impact is low: the cached selects contain public catalog/category/homepage fields and use the anon
client; no customer, order, cost or admin fields enter this cache. Monetary impact is mitigated by checkout
re-reading current product and variant prices directly. Availability displayed in browse/search can still
lag during a database outage.

Action taken: product, category and homepage admin mutations now call granular `revalidateTag` helpers
(`src/lib/server/storefrontCacheInvalidation.ts`), so normal edits do not wait 60 seconds. Remaining action:
record a catalog revision and use a durable invalidation retry/outbox in Stage 2. Keep the outage limitation
visible to operators.

### DR-3 — Medium — Current shipping rule is unapproved business logic

Evidence: `src/lib/server/storeCheckout.ts:190` still charges 50 EGP below 500 EGP and free shipping above
that threshold. Cart and checkout present the same values and fixture tests verify consistency, but the
owner has not approved the fee or threshold.

Required action: do not treat the passing fixture as business approval. D2 in `docs/stage-2-plan.md` must be
answered, then one server-owned delivery rule replaces all hard-coded copies.

## Stabilisation evidence

- Home, products and store layout receive server catalog data. Client loaders use it when present and only
  fall back to the catalog API when absent; no production fixtures were found under `src` or `public`.
- Catalog failures remain failures: the API returns 503 and browser tests show an unavailable panel, not a
  successful empty-result message.
- Exact hyphenated model variants such as `V-102` are preserved for database search, and exact compact
  model equality receives the highest local rank. English and Arabic name searches remain supported.
- Checkout now sends `variantId`, validates fresh variant ownership/activity/price/stock, validates base
  stock, aggregates duplicate lines, and validates required name/address/city fields server-side. This
  reduces risk but does not close DR-1.
- Admin snapshot's independent reads run concurrently. Core table failures return 503 instead of empty
  successful arrays. Admin Supabase fetches are bounded, and the fixture outage state appears in about
  five seconds rather than remaining in loading for more than 100 seconds.
- Cache tags are separated for catalog, categories and homepage and invalidated after successful admin
  mutations.

## Verification boundaries

All browser data was fixture-served and all Supabase traffic was fake/aborted. This review establishes the
local data-flow and failure semantics only. It does not establish real schema compatibility, real RLS,
inventory concurrency, media rights, actual catalog correctness or production performance.
