# Launch Fix Summary

## Safe Fixes Applied

- `scripts/catalog/rebuild-catalog-from-pdfs.ts:353`
  - Replaced Set spread with `Array.from(...)` so `npm run build` passes under the current TypeScript target.

- `src/components/ui/ProductCard.tsx:59`
  - Removed the fixed `max-h-[180px]` cap from product card images.
  - Product images now fill the white image area with `h-full w-full object-contain`.

- `src/app/api/admin-product-image-upload/route.ts:8`
  - Added a 5 MB upload limit.
  - Added WebP MIME and `.webp` filename validation.
  - Kept existing admin session requirement and safe path construction.

- `src/app/(store)/products/[id]/page.tsx:99`
  - Added `is_active = true` to the product detail query so inactive products do not render by direct URL.

- `src/components/admin/AdminControlSystem.tsx:3374`
  - Limited bulk product image input to WebP files.

- `src/components/admin/AdminControlSystem.tsx:3464`
  - Changed admin product thumbnails from cropped `object-cover` to white `object-contain`.

- `src/components/admin/AdminControlSystem.tsx:3540`
  - Limited single product image input to WebP files.

## Verification After Fixes

- PASS: `npm.cmd run build`
- PASS with warnings: `npm.cmd run lint`
- PASS: `next start -p 3020` smoke test
- HTTP 200: `/`, `/products`, `/categories`, `/admin/login`

## Not Changed

- No catalog product data changed.
- No broad redesigns or refactors.
- No admin workflow business logic changed beyond upload validation and active PDP guard.
- No Supabase SQL executed from this environment.
