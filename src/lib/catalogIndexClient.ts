import { PUBLIC_CATEGORY_SELECT } from '@/lib/publicCatalogSelect';

/**
 * One shared, de-duplicated browser fetch of the public catalogue index and category list.
 *
 * Header, homepage, products page and the department-availability hook all need the same data on
 * the same page load; before this module each issued its own request (2x `catalog-index`, 2x
 * `categories`). Within one page session the in-flight request is reused and the result is kept for
 * `TTL_MS`, matching the server's `s-maxage=60` so prices are never staler than the CDN copy.
 * Checkout never uses this: totals are recomputed on the server from the database.
 */
const TTL_MS = 60_000;

type Raw = Record<string, unknown>;

export class CatalogIndexError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'CatalogIndexError';
    this.status = status;
  }
}

let indexCache: { at: number; promise: Promise<Raw[]> } | null = null;

export function getCatalogIndexRaw(): Promise<Raw[]> {
  if (indexCache && Date.now() - indexCache.at < TTL_MS) return indexCache.promise;
  const promise = (async () => {
    const res = await fetch('/api/storefront/catalog-index');
    if (!res.ok) throw new CatalogIndexError(res.status, `catalog-index ${res.status}`);
    const body = (await res.json().catch(() => null)) as { ok?: boolean; items?: Raw[] } | null;
    if (!body?.ok || !Array.isArray(body.items)) throw new CatalogIndexError(502, 'catalog-index bad response');
    return body.items;
  })();
  const entry = { at: Date.now(), promise };
  indexCache = entry;
  // A failed attempt must not be cached: the next caller retries.
  promise.catch(() => {
    if (indexCache === entry) indexCache = null;
  });
  return promise;
}

export function invalidateCatalogIndex() {
  indexCache = null;
}

type CategoryResult = { data: Raw[] | null; error: { message: string } | null };
let categoryCache: { at: number; promise: Promise<CategoryResult> } | null = null;

export function getActiveCategoryRows(): Promise<CategoryResult> {
  if (categoryCache && Date.now() - categoryCache.at < TTL_MS) return categoryCache.promise;
  const promise: Promise<CategoryResult> = (async () => {
    try {
      // Imported lazily so layout-level code that only needs the catalogue index does not pull in supabase-js.
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase
        .from('categories')
        .select(PUBLIC_CATEGORY_SELECT)
        .eq('is_active', true)
        .order('slug', { ascending: true });
      return { data: (data as unknown as Raw[] | null) ?? null, error: error ? { message: error.message } : null };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : 'categories failed' } };
    }
  })();
  const entry = { at: Date.now(), promise };
  categoryCache = entry;
  promise.then((r) => {
    if (r.error && categoryCache === entry) categoryCache = null;
  });
  return promise;
}
