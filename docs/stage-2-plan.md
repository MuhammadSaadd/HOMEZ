# homeX — Stage 2 plan (backend and operations)

Status: **plan only, nothing implemented.** Stage 2 touches the database, server code and auth, so it
needs the decisions in section 7 first. Evidence for each item is in
`docs/stage-1-frontend-report.md` (findings B1-B12).

Principles: server-authoritative money; every order mutation idempotent and auditable; no schema
before the open decisions are answered; every item ships with backend tests (RLS, checkout, auth).

## 1. Checkout integrity (first)
- **Server-authoritative totals.** The client sends only product/variant IDs and quantities; the server
  computes subtotal, shipping and total and returns them. Remove the client-total comparison.
- **Variants.** Send `variantId`; price and validate it server-side; store it on the order line (B2).
- **Immutable price snapshot.** Each order line stores name, SKU/model, unit price and variant label as
  sold. Later catalogue edits never change past orders.
- **Idempotency.** An idempotency key per checkout attempt so a double-tap or retry cannot create two orders.
- Tests: tampered price/quantity/variant, inactive product, double submit.

## 2. Stock and order state
- **Stock handling** (decision D1): transactional reservation or deduction in one database function,
  never read-then-write from the app (B3).
- **Status transitions** as an explicit state machine (pending → confirmed → shipped → delivered;
  cancelled / failed delivery / returned), enforced server-side with a history row per change.
- **Cancellation rules**: what is allowed from which state, and what happens to stock (D1).
- Order edits after the confirmation call (D4) go through the same server path and recompute totals.

## 3. Authentication, RLS and account access
- Apply and **test** `supabase/security/*.sql` on the new project (RLS has never been verified here).
- Account orders by `user_id`, require confirmed email (B1). Guest orders stay lookup-by-reference only.
- Per-staff admin accounts and roles (D3) replacing the single shared login; **audit log** of admin
  writes (who, what, when, before/after).
- Fail closed when `ADMIN_BASE_PATH` is unset in production (B5). Shared-store rate limiting (B4).
- Admin snapshot API: return an error status (not `200` with empty lists) when tables cannot be read (B9).

## 4. Fulfilment and cash on delivery
- Courier, tracking number, handed-over / delivered / **failed-delivery** / returned states.
- Printable packing slip per order.
- **COD reconciliation:** expected vs collected cash per courier and day; flag unpaid delivered orders.
- Delivery fee rules by governorate (D2) in one table, replacing the three hard-coded copies (B8).

## 5. Settings, returns, notifications
- Real, editable store settings (phone, WhatsApp, email, address, hours, shipping rules, policy text)
  stored in the database and read by the storefront. Then re-enable the Settings screen
  (`NEXT_PUBLIC_SHOW_ADMIN_SETTINGS_PREVIEW` is the temporary flag).
- Returns/RMA flow linked to the order (the 14-day return text is unapproved legacy text, B11).
- Staff alerts for new orders/messages and customer confirmation messages.

## 6. Catalogue import (can run in parallel with 1-3)
Follow `docs/product-catalog-review.md` section 5: normalise → human review of flagged rows → staging
import with `client_approved = false` → approve in admin. Blocked until the price column meaning,
the V-102 / V-335 / V-413 conflicts and a supplier list for the 97 unidentified rows are confirmed.

## 7. Decisions required before any schema work
| ID | Decision | Options and trade-off |
|---|---|---|
| D1 | **Stock reservation vs deduction timing** | Reserve at order creation (prevents overselling, but unconfirmed or abandoned COD orders hold stock until released) vs deduct at confirmation call (simpler, small oversell window). Also: who releases stock on cancel/failed delivery. |
| D2 | **Delivery fees** | Flat fee, free-over threshold (currently 50 EGP / free from 500, unconfirmed for homeX), or per-governorate table. Also: are remote areas excluded? |
| D3 | **Admin roles** | Owner / operations / catalogue / support, or fewer. Which roles can change prices, cancel orders, see customer phones. |
| D4 | **Order edits** | May staff change items, quantity, address or price after the confirmation call? If yes: reprice rules, customer re-confirmation, and audit requirements. |
| D5 | **Price source** | Is the supplier sheet's price the selling price? Who approves display prices and how often do they change? |
| D6 | **Returns window and terms** | The current 14 days is legacy IM ZONE text. Warranty and delivery wording per brand. |
| D7 | **Domain and sender identity** | Needed for canonical URLs, email and WhatsApp notifications. |

## Suggested order
1 → 2 → 3 (in parallel with 6 once D5 is answered) → 4 → 5.
