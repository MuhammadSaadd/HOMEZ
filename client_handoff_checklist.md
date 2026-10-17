# Client Handoff Checklist

## Must Verify Before Showing Client

- Apply or confirm `scripts/sql/products_workflow_columns.sql` in Supabase.
- Apply or confirm `scripts/sql/products_activation_guardrail.sql` in Supabase.
- Approve the products intended for demo.
- Add product images for demo products.
- Add prices for demo products.
- Confirm at least one active/ready product appears in `/products`.
- Confirm homepage product sections have visible products if the homepage is part of the demo.

## Storefront

- Header renders.
- Search route renders.
- Products page renders.
- Category page renders.
- Product cards use white image containers.
- Product cards use object-contain images.
- Missing-image state displays cleanly.
- Product detail route blocks inactive products after fix.
- Cart route builds.
- Checkout route builds.

## Admin

- Admin login route renders.
- Middleware protects admin routes.
- Product list route builds.
- Approval status is present.
- Active/inactive status is present.
- Price status is present.
- Image status is present.
- Single WebP upload UI is present.
- Bulk WebP upload UI is present.
- Catalog import UI is present.
- Catalog quality UI is present.

## Known Warnings To Disclose Internally

- Generated catalog summary currently says 0 active/ready products.
- Most products still need images.
- Many products still need prices.
- All products are pending approval in the generated report.
- Admin product table is usable on mobile through horizontal scroll, but desktop is strongly preferred.
- Lint warnings remain but do not block build.

## Final Handoff State

READY WITH WARNINGS: suitable for admin workflow review after confirming Supabase state.

NOT READY as a polished public catalog until ready products are activated with images, prices, and approvals.
