# homeX operations notes

## Environments
- Production: https://imzoneonline.com (Vercel project `imzone-store`), Supabase project `bvpwbvjgleelcodgaeeb`.
- Admin lives under the private base path in `ADMIN_BASE_PATH`; the path is not a security boundary, every `/api/admin/*` route checks the staff session, role and CSRF token on the server.
- `NEXT_PUBLIC_ORDERING_ENABLED=true` opens cart and checkout (the checkout API checks the same flag). `supabase/ops/disable_ordering.sql` / `enable_ordering.sql` close/open the database layer.

## Staff
Two roles, one active account each: owner (everything) and moderator (read + audited stock adjustment). Create with `node scripts/create-staff.mjs <email> <owner|moderator> "<Name>"`; the invitee sets a password at `/staff-setup`. Admin sign-in is rate limited per IP; run login tests against a local server, not production.

## Stock and prices
- Stock changes go through `adjust_stock` (writes `inventory_movements` and `admin_audit_log`). Owner-confirmed on-hand estimate on 2026-10-24: 15 units for each of the 104 published products.
- A product is purchasable only with a positive price and stock; unpriced products stay visible but cannot be ordered (enforced in `create_order_atomic`).
- Price research records (historical) are archived outside the repo in `D:/homeX_Final_Archive_2026-11-10/05_Superseded_Scripts/from_repo/catalog/`. Market comparisons and their evidence are managed in Admin > Pricing > Static Price Comparisons. Supplier cost and margin have NOT been reviewed; selling prices are lowest observed Egyptian listings.
- Five Briva products remain unpriced (no exact-model Egyptian listing found): B500 Smoothie Blender, Classic Single Loop Boiler Espresso, Grind Master grinder, Pro XL 1500 kneading machine, 1800 W 8 L Digital Air Fryer.

## Product images
Client images are in Supabase Storage bucket `product-media` (`homex-final/<product id>/NN_*.webp`), mirrored in `product_images` and `products.images`. `scripts/sync-final-images.cjs` re-syncs from `homeX_Final_Images/Products/<NNN_Name>/` (kept outside git). Image reuse rights are recorded as `not_cleared` until the client confirms authorisation.

## Test data cleanup
After running the live suites: `npx supabase db query --linked -f supabase/ops/purge_test_orders.sql`, then reset any affected product stock to 15 with `adjust_stock`. Never run it while real orders named `TEST ORDER` could exist.

## Customer password recovery
The pages `/account/forgot-password` and `/account/reset-password` use Supabase Auth. They only work when Supabase Auth has custom SMTP configured (the built-in mailer allows a few emails per hour) and `https://imzoneonline.com/account/reset-password` is in the Auth redirect allow-list.

## Known advisories
`npm audit` still reports Next.js advisories that are fixed only in Next 16 (major upgrade) and `sharp` (0.35). Plan these as a separate upgrade with a full regression run.
