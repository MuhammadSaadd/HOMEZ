import type { Product } from '@/types';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { RETAIL_CHILD_CHIPS, STOREFRONT_PARENT_NAV, productMatchesRetailShelf } from '@/lib/catalog/retailBrowsing';

/**
 * Category landing pages are `/products?category=<parent>` and `/products?category=<parent>&child=<child>`
 * (the form the storefront navigation uses). A shelf is indexable only when it shows at least one
 * public product, so the sitemap and canonical tags never point at an empty listing.
 */
export type CategoryShelf = { parent: string; child?: string; labelEn: string; labelAr: string; count: number };

export function shelfPath(parent: string, child?: string): string {
  const qs = new URLSearchParams({ category: parent });
  if (child) qs.set('child', child);
  return `/products?${qs.toString()}`;
}

export function indexableShelves(rows: Record<string, unknown>[] | null): CategoryShelf[] {
  if (!rows) return [];
  const products: Product[] = rows.map((row) => sanitizeProductForPublic(normalizeProduct(row)));
  const out: CategoryShelf[] = [];
  for (const dept of STOREFRONT_PARENT_NAV) {
    const count = products.filter((p) => productMatchesRetailShelf(p, dept.slug, 'all')).length;
    if (count === 0) continue;
    out.push({ parent: dept.slug, labelEn: dept.labelEn, labelAr: dept.labelAr, count });
    for (const chip of RETAIL_CHILD_CHIPS[dept.slug] ?? []) {
      const n = products.filter((p) => productMatchesRetailShelf(p, dept.slug, chip.slug)).length;
      if (n > 0) out.push({ parent: dept.slug, child: chip.slug, labelEn: chip.labelEn, labelAr: chip.labelAr, count: n });
    }
  }
  return out;
}

/** Legacy `parent--child` category slugs (old sitemap, product breadcrumbs) → the working URL form. */
export function splitLegacyShelfSlug(category: string): { parent: string; child: string } | null {
  const m = /^([a-z0-9-]+?)--([a-z0-9-]+)$/.exec(category.trim().toLowerCase());
  if (!m) return null;
  if (!STOREFRONT_PARENT_NAV.some((d) => d.slug === m[1])) return null;
  return { parent: m[1], child: m[2] };
}
