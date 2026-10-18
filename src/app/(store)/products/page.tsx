import { getActiveCategoryRowsServer, getCatalogIndexRows } from '@/lib/server/catalogIndex';
import ProductsPageClient from './ProductsPageClient';

/**
 * Rendered per request (filters live in the URL) but the catalogue read behind it is cached for a minute,
 * so the first HTML contains the product cards and images and nothing waits for client JavaScript or a
 * browser-side fetch. If the server cannot read the catalogue, the client falls back to its own fetch
 * and shows the unavailable state with a retry button.
 */
export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  const [initialItems, initialCategories] = await Promise.all([getCatalogIndexRows(), getActiveCategoryRowsServer()]);
  return <ProductsPageClient initialItems={initialItems} initialCategories={initialCategories} />;
}
