# homeX — Stage 2 database and security plan

Status: **implementation-ready plan only**. No Supabase project was created, linked or changed.
The current server checkout re-reads product/variant price and stock, but it is not transactional: an
order can race another order for stock, and an order-header insert can succeed before its line inserts
fail. Stage 2 must replace that path before launch.

The plan follows current Supabase guidance for [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security),
[database functions](https://supabase.com/docs/guides/database/functions),
[Storage access control](https://supabase.com/docs/guides/storage/security/access-control) and
[full-text search](https://supabase.com/docs/guides/database/full-text-search).

## 1. Data model

All primary keys are UUIDs, timestamps are `timestamptz`, money is integer EGP piastres (not floating
point), and mutable tables carry `created_at`, `updated_at` and an optimistic `version` integer.

| Table | Purpose and required fields |
|---|---|
| `categories` | Parent/child taxonomy: `parent_id`, stable `slug`, `name_en`, `name_ar`, `sort_order`, `is_active`. Unique sibling slug. |
| `brands` | Canonical `name`, `slug`, optional approved logo media ID, active flag. Aliases live separately so workbook spelling does not become display text. |
| `products` | Brand, exact base model, SKU, product type, category, bilingual names/descriptions, publication state (`draft/review/published/archived`), public flags, price policy, search document. Unique normalised brand + model. |
| `product_variants` | Product ID, regional suffix/variant SKU, bilingual label, attributes JSON constrained to simple scalar values, customer price, active flag. Variant identity is stored on every order line. |
| `inventory_locations` | Named physical/virtual stock locations. No default locations until the owner supplies them. |
| `inventory_levels` | Product or variant + location, `on_hand`, `reserved`, and checked `available = on_hand - reserved`; non-negative constraints. |
| `inventory_reservations` | Order, inventory level, quantity, expiry/release reason, released timestamp. Used only if D1 chooses reservation. |
| `inventory_movements` | Append-only receipts, adjustments, reservations, releases, sales and returns with actor, order/reference, quantity delta and reason. |
| `orders` | Public reference, optional customer user ID, contact/address snapshot, payment method, currency, subtotal/shipping/total in piastres, status, idempotency key, timestamps. |
| `order_items` | Immutable product/variant IDs plus sold SKU/model, bilingual name/variant label, quantity, unit price and line total snapshots. Never joins current price to render history. |
| `order_status_history` | Append-only from/to state, reason, actor and timestamp. Database transition function enforces allowed states. |
| `staff_profiles` | One row per `auth.users` staff account with `owner` or `employee`, active flag, display name and timestamps. No shared passwords. |
| `staff_permissions` | Per-employee capabilities after the owner decides the matrix; checked by server and RLS helper functions. |
| `admin_audit_log` | Append-only actor, request/correlation ID, action, table/record, before/after JSON, IP hash and timestamp. Sensitive values are redacted. |
| `store_settings` | Versioned typed settings. Delivery, returns, warranty and contact values remain unset until owner approval. |
| `homepage_sections` | Configurable section type, bilingual title, placement, sort order, active dates, visibility and revision. Child tables reference products/categories/media rather than embedding copies. |
| `media_assets` | Storage path, owner/uploader, MIME, byte size, dimensions, alt text EN/AR, rights source/status, checksum, approval/publication state. |
| `delivery_zones` | Governorate/area rules, fee, threshold and serviceability. Create only after D2. |
| `shipments` | Order, courier, tracking reference, state, hand-off/delivery/failure timestamps. Courier is data, not a hard-coded enum. |
| `cod_reconciliations` | Shipment/order expected amount, collected amount, remittance batch/date, variance, reconciled actor/time. |
| `returns` / `return_items` | RMA, order, reason, requested/approved/received/refunded states, quantities, refund amount and stock disposition. Create only after D6. |
| `checkout_idempotency` | Key hash, request hash, resulting order and expiry. A reused key with a different request is rejected. |

Use check constraints for non-negative money/quantity, `quantity > 0`, order arithmetic, supported
publication/status values, and the exactly-one-of product/variant inventory target. Foreign keys use
`restrict` for commercial history and `set null` only for optional actor/account references.

## 2. Atomic checkout and stock

Implement one versioned Postgres function, called only from the trusted server:

1. Validate an idempotency key and lock its row.
2. Aggregate duplicate product + variant lines and enforce quantity limits.
3. Select the current published/active product and active variant rows; reject missing or contact-price
   items.
4. Lock the matching inventory rows with `FOR UPDATE` in a stable order.
5. Verify availability using the owner-approved D1 policy. Reserve or deduct within this transaction.
6. Calculate current unit prices, shipping from approved delivery rules, subtotal and total in piastres.
7. Insert the order, immutable line snapshots, inventory movements and initial status-history row.
8. Save the idempotency result and return the order reference and authoritative totals.
9. Roll back everything on any failure.

The function defaults to `security invoker`. If a definer function is necessary, set an empty
`search_path`, fully qualify every object, revoke execute from `public`, `anon` and `authenticated`, and
grant only to a dedicated server role. The service-role key remains server-only. Client totals are
display hints, never authority.

Required tests: altered price, inactive/draft item, mismatched variant, duplicate lines, concurrent last-
unit orders, zero/negative/excess quantity, repeated and conflicting idempotency keys, order-line insert
failure, shipping boundary, cancellation release/deduction and historical-price immutability.

## 3. Roles, authentication and RLS

Enable RLS on every exposed table and set grants as well as policies. Supabase documents that policies
do not remove broad grants, and the service role bypasses RLS; both require explicit review.

### Public storefront

- `anon` and `authenticated` may select only active categories and approved, published products/variants,
  with a public-column view that excludes cost, internal notes and unpublished media.
- No public write access to catalog, price, stock, settings, media metadata or orders.
- Checkout, contact and account-order access go through narrow server APIs/functions with rate limits and
  request validation.
- Authenticated customers may read only orders whose `user_id = auth.uid()`; guest orders are never
  enumerable and use a high-entropy reference plus a server-mediated lookup policy if the owner approves
  guest lookup.

### Owner and Employee

- Each person gets an individual Supabase Auth user and one active `staff_profiles` row.
- `owner` can manage staff permissions and high-risk settings after re-authentication. It is not a shared
  database password and does not receive the service-role key.
- `employee` starts with no capability. The owner assigns explicit permissions such as
  `catalog.read`, `catalog.edit_draft`, `catalog.publish`, `inventory.adjust`, `orders.read`,
  `orders.transition`, `customer_pii.read`, `homepage.edit` and `media.approve`.
- Price publication, staff management, audit-log access, destructive archive actions and COD reconciliation
  remain Owner-only unless the owner explicitly delegates them.
- RLS checks a database-owned staff membership/permission table. Do not use user-editable
  `raw_user_meta_data` for authorization. JWT claims may cache stale roles, so disabling a staff account
  is also checked against the database on high-risk writes.
- Every admin mutation writes `admin_audit_log` in the same transaction. Audit rows are append-only and
  cannot be edited by normal staff.

Add RLS allow/deny tests for every operation and role, including unauthenticated, unrelated customer,
disabled employee, Employee without/with each capability and Owner. Run `supabase test db` before any
environment promotion.

## 4. Search and indexes

- Store `model_normalized` and `sku_normalized` for punctuation-insensitive comparison while retaining the
  exact display model. Add unique indexes on canonical brand + normalised model (+ regional suffix).
- Give exact SKU/model equality highest rank, then prefix model, English/Arabic name tokens, brand,
  category and description.
- Add a generated weighted `tsvector` over English and Arabic names, brand, model, SKU and product type;
  use the simple configuration for identifiers and test Arabic token behaviour with the actual catalog.
- Enable `pg_trgm` only if measured typo/prefix requirements justify it. Add bounded GIN indexes on the
  search vector and trigram fields, plus partial indexes for `published` + `is_active` storefront rows.
- Operational indexes: order reference unique, orders by status/created time/customer, lines by order,
  inventory by target/location, reservations by active expiry, movements by target/time, media checksum,
  audit by actor/time and object/time.
- Search suggestions return only public fields and cap results. Query failures remain 503/unavailable,
  never a successful empty response.

## 5. Media, homepage and cache invalidation

- Keep approved storefront images in a public product-media bucket only after rights review; originals and
  admin uploads stay private. Storage RLS limits upload/update/delete by capability and bucket path.
- Validate MIME from file content, byte size and dimensions server-side; generate safe derivatives and
  store checksums. A retailer reference URL is not image permission.
- Catalog/category/homepage mutations call the current tagged cache invalidators after the database write.
  The 60-second listing cache contains public fields only. During revalidation outages Next.js may serve
  the last good public listing beyond 60 seconds; checkout never trusts it for price or stock.
- Publishing changes use the same transaction as the catalog revision and enqueue/retry cache invalidation.
  Record the revision so support can compare DB and rendered state.

## 6. Delivery, COD, returns and operations

- Delivery fees come only from approved `delivery_zones`/settings. Remove the current unapproved 50 EGP /
  free-over-500 rule when D2 is supplied.
- Order transitions are a database state machine. Shipment events and stock effects are idempotent.
- COD reconciliation compares expected order total with courier remittance; mismatches stay open with an
  audit trail and cannot be silently overwritten.
- Returns reference immutable order lines. The approved reason, eligibility window, refund method and
  restock/disposal decision determine money and inventory movements. Do not encode the legacy 14-day text.
- Store customer contact/address only as long as the owner-approved retention policy requires. Limit PII
  display/export to a named capability and log access to sensitive exports.

## 7. Migration and verification sequence

1. Resolve D1-D8 below and approve the permission matrix.
2. Create a Supabase development branch/project only after explicit owner authorization; pin CLI/schema
   versions and capture a baseline migration.
3. Add schema, constraints, grants and RLS in reviewable migrations. Add RLS tests alongside each table.
4. Implement and concurrency-test the checkout function, then switch the server endpoint to it.
5. Create individual test Owner/Employee accounts; verify every permission and denial. Do not share
   passwords or put credentials in the repository.
6. Import the 12-product pilot into staging as drafts only. Reconcile counts, prices and model suffixes;
   no product becomes public automatically.
7. Exercise browser → API → transaction → database → response for checkout, admin, catalog publishing,
   inventory, delivery/COD and returns in a non-production environment.
8. Review logs, rate limits, backups, restore drill, alerting and rollback. Only then schedule production
   provisioning and a separately approved import.

## 8. Owner decisions still required

| ID | Decision needed |
|---|---|
| D1 | Reserve stock at checkout with expiry, or deduct at a later approved order state; who releases/restores stock on cancel, failed delivery and return. |
| D2 | Delivery areas, fees, free-shipping thresholds and excluded/remote areas. Current 50/500 values are not approved. |
| D3 | Exact Employee permission matrix: price edits/publication, stock adjustment, order transitions, customer phone/address visibility, homepage and media approval. |
| D4 | Which order fields staff may change after customer submission, repricing rules and when customer reconfirmation is required. |
| D5 | Whether selling prices include tax, who approves catalog prices, approval date/expiry and refresh cadence. The `PRICE` column is confirmed as the customer selling price. |
| D6 | Return eligibility/window, refund method, item-condition rules, warranty wording and stock disposition. |
| D7 | Business phone, WhatsApp, email, address, hours, legal entity, production domain and notification sender identities. |
| D8 | Customer/guest account policy, PII retention period, courier(s), COD settlement process and staff export rules. |

Recommended exact next step: the owner answers D1-D8 and signs off the role matrix and the 12 pilot
model suffixes. Then create a non-production Supabase branch and implement only the atomic checkout,
inventory, order-line snapshot, staff profile and RLS foundation first.
