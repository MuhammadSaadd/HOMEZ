/**
 * Final delivery entry point — delegates to `delete-blocked-catalog-products.ts`.
 * That script writes both:
 *   reports/catalog-hard-delete-*.json
 *   reports/final-hard-delete-*.json
 *
 *   npx tsx scripts/catalog/final-hard-delete-blocked-catalog.ts
 *   npx tsx scripts/catalog/final-hard-delete-blocked-catalog.ts --apply --confirm-hard-delete
 */
import './delete-blocked-catalog-products';
