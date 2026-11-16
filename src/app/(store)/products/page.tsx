import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { getActiveCategoryRowsServer, getCatalogIndexRows } from '@/lib/server/catalogIndex';
import { indexableShelves, shelfPath, splitLegacyShelfSlug } from '@/lib/seo/categoryShelves';
import { BRAND_NAME, SITE_URL } from '@/lib/brand';
import ProductsPageClient from './ProductsPageClient';

/**
 * Rendered per request (filters live in the URL) but the catalogue read behind it is cached for a minute,
 * so the first HTML contains the product cards and images and nothing waits for client JavaScript or a
 * browser-side fetch. If the server cannot read the catalogue, the client falls back to its own fetch
 * and shows the unavailable state with a retry button.
 */
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? '';
}

/**
 * A category shelf with products gets its own self-referencing canonical; the bare listing, searches and
 * filters keep the `/products` canonical from the layout. An unknown or empty category is noindex.
 * Ad click IDs / UTMs never affect the canonical.
 */
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const category = first(sp.category).toLowerCase();
  if (!category || category === 'all') return {};
  const child = first(sp.child).toLowerCase();
  const shelves = indexableShelves(await getCatalogIndexRows());
  const shelf = shelves.find((s) => s.parent === category && (s.child ?? '') === (child === 'all' ? '' : child));
  if (!shelf) {
    return { robots: { index: false, follow: true } };
  }
  const url = `${SITE_URL}${shelfPath(shelf.parent, shelf.child)}`;
  const title = `${shelf.labelEn} | ${BRAND_NAME}`;
  const description = `Shop ${shelf.labelEn.toLowerCase()} in Egypt at ${BRAND_NAME}, with clear EGP prices and cash on delivery.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', locale: 'en_EG', url, title, description },
  };
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  // Old `?category=parent--child` URLs showed an empty grid; send them to the working form, keeping every
  // other parameter (ad click IDs, UTMs, search) intact.
  const legacy = splitLegacyShelfSlug(first(sp.category));
  if (legacy) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (key === 'category' || key === 'child' || value == null) continue;
      for (const v of Array.isArray(value) ? value : [value]) qs.append(key, v);
    }
    qs.set('category', legacy.parent);
    qs.set('child', legacy.child);
    permanentRedirect(`/products?${qs.toString()}`);
  }

  const [initialItems, initialCategories] = await Promise.all([getCatalogIndexRows(), getActiveCategoryRowsServer()]);
  return <ProductsPageClient initialItems={initialItems} initialCategories={initialCategories} />;
}
