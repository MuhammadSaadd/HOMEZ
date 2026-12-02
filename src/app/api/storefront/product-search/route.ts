import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import {
  STOREFRONT_CATALOG_SLIM_SELECT,
  rowIsStorefrontPublicVisible,
} from '@/lib/server/storefrontPublicVisibility';
import { storefrontSearchQueryVariants } from '@/lib/server/storefrontSearchPatterns';
import {
  buildProductSearchOrFragments,
  isUuidLike,
  normalizeEnglishSearch,
  STOREFRONT_SEARCH_COLUMNS,
} from '@/lib/server/adminCatalogSearchNormalize';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { PRODUCTS_GRID_SELECT } from '@/lib/homepageMerchandising';
import { smartSearchProducts } from '@/lib/catalog/smartSearch';
import { compareProductsSmartSearch } from '@/lib/search';
import { collapseSearchWhitespace } from '@/lib/catalog/smartSearch';
import { applySidebarProductFilters, type SidebarFilters } from '@/lib/catalog/productBrowseFilters';
import type { Product } from '@/types';

function stripDangerousSearchPatterns(value: string): string {
  return value
    .replace(/[<>{}\[\]`"'\\]/g, ' ')
    .replace(/(?:--|\/\*|\*\/|;|\bunion\b|\bselect\b|\binsert\b|\bupdate\b|\bdelete\b|\bdrop\b)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MAX_QUERY = 80;
const MAX_PAGE_SIZE = 48;
const CANDIDATE_RANGE = 2400;

async function fetchFallbackRecommendations(
  client: SupabaseClient,
  excludeIds: Set<string>,
  limit = 8,
): Promise<Product[]> {
  const { data, error } = await client
    .from('products')
    .select(PRODUCTS_GRID_SELECT)
    .eq('is_active', true)
    .eq('client_approved', true)
    .order('featured_homepage', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) {
    console.error('[storefront/product-search] fallback recommendations:', error.message);
    return [];
  }

  return (((data ?? []) as unknown) as Record<string, unknown>[])
    .filter((row) => rowIsStorefrontPublicVisible(row))
    .map((row) => sanitizeProductForPublic(normalizeProduct(row)))
    .filter((p) => !excludeIds.has(p.id))
    .slice(0, limit);
}

async function fetchSimilarRecommendations(
  client: SupabaseClient,
  seed: Product | null,
  excludeIds: Set<string>,
  limit = 8,
): Promise<Product[]> {
  if (!seed) return fetchFallbackRecommendations(client, excludeIds, limit);

  const collected: Product[] = [];
  const addRows = (rows: Record<string, unknown>[]) => {
    for (const row of rows) {
      if (!rowIsStorefrontPublicVisible(row)) continue;
      const product = sanitizeProductForPublic(normalizeProduct(row));
      if (!product.id || excludeIds.has(product.id)) continue;
      excludeIds.add(product.id);
      collected.push(product);
      if (collected.length >= limit) break;
    }
  };

  if (seed.categoryParent?.trim()) {
    const { data, error } = await client
      .from('products')
      .select(PRODUCTS_GRID_SELECT)
      .eq('is_active', true)
      .eq('client_approved', true)
      .eq('category_parent', seed.categoryParent)
      .order('featured_homepage', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(40);
    if (!error) addRows(((data ?? []) as unknown) as Record<string, unknown>[]);
  }

  if (collected.length < limit && seed.brand?.trim()) {
    const { data, error } = await client
      .from('products')
      .select(PRODUCTS_GRID_SELECT)
      .eq('is_active', true)
      .eq('client_approved', true)
      .eq('brand', seed.brand)
      .order('featured_homepage', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(40);
    if (!error) addRows(((data ?? []) as unknown) as Record<string, unknown>[]);
  }

  if (collected.length < Math.min(4, limit)) {
    const generic = await fetchFallbackRecommendations(client, excludeIds, limit - collected.length);
    collected.push(...generic);
  }

  return collected.slice(0, limit);
}

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/product-search',
    keyPrefix: 'storefront-product-search',
    maxPerWindow: 40,
    windowMs: 60 * 1000,
    message: 'Too many search requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) {
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const sp = request.nextUrl.searchParams;
  const rawQ = collapseSearchWhitespace(stripDangerousSearchPatterns(sp.get('q') ?? '').slice(0, MAX_QUERY));
  if (!rawQ.trim()) {
    return NextResponse.json({ ok: false, error: 'Missing query.' }, { status: 400 });
  }

  let page = Number.parseInt(sp.get('page') ?? '1', 10);
  let pageSize = Number.parseInt(sp.get('pageSize') ?? '30', 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = 30;
  pageSize = Math.min(MAX_PAGE_SIZE, pageSize);

  const filters: SidebarFilters = {
    selectedCategory: (sp.get('category') ?? 'all').trim() || 'all',
    childFilterSlug: (sp.get('child') ?? 'all').trim() || 'all',
    brandNormKey: (sp.get('brandKey') ?? 'all').trim() || 'all',
    priceBand: (['all', 'under-2000', '2000-10000', 'over-10000'].includes(sp.get('priceBand') ?? '')
      ? (sp.get('priceBand') as SidebarFilters['priceBand'])
      : 'all'),
    stockOnly: sp.get('stockOnly') === '1' || sp.get('stockOnly') === 'true',
    offersOnly: sp.get('offersOnly') === '1' || sp.get('offersOnly') === 'true',
  };

  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

  let candidates: Record<string, unknown>[] = [];

  if (isUuidLike(rawQ)) {
    const { data, error } = await client
      .from('products')
      .select(STOREFRONT_CATALOG_SLIM_SELECT)
      .eq('id', rawQ.trim())
      .limit(1);
    if (error) {
      console.error('[storefront/product-search] uuid query:', error.message);
      return NextResponse.json({ ok: false, error: 'Search unavailable.' }, { status: 503 });
    }
    candidates = (((data ?? []) as unknown) as Record<string, unknown>[]).filter((row) =>
      rowIsStorefrontPublicVisible(row),
    );
  } else {
    const variants = storefrontSearchQueryVariants(rawQ).slice(0, 10);
    const frags = buildProductSearchOrFragments(variants, STOREFRONT_SEARCH_COLUMNS).slice(0, 100);
    if (!frags.length) {
      return NextResponse.json(
        { ok: true, rows: [], total: 0, page, pageSize },
        { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=60' } },
      );
    }

    const { data, error } = await client
      .from('products')
      .select(STOREFRONT_CATALOG_SLIM_SELECT)
      .eq('is_active', true)
      .eq('client_approved', true)
      .or(frags.join(','))
      .order('id', { ascending: true })
      .range(0, CANDIDATE_RANGE - 1);

    if (error) {
      console.error('[storefront/product-search] candidate query:', error.message);
      return NextResponse.json({ ok: false, error: 'Search unavailable.' }, { status: 503 });
    }
    candidates = (((data ?? []) as unknown) as Record<string, unknown>[]).filter((row) =>
      rowIsStorefrontPublicVisible(row),
    );
  }

  const catalog: Product[] = candidates.map((row) => sanitizeProductForPublic(normalizeProduct(row)));
  let ranked = smartSearchProducts(catalog, rawQ);
  /** Fallback: DB returned candidates but token gate hid them — still surface close matches sorted. */
  if (ranked.length === 0 && catalog.length > 0) {
    ranked = [...catalog];
  }

  ranked = ranked.filter((p) => applySidebarProductFilters(p, filters));

  ranked.sort((a, b) => compareProductsSmartSearch(rawQ, a, b));

  const total = ranked.length;
  const start = (page - 1) * pageSize;
  const slice = ranked.slice(start, start + pageSize);
  const ids = slice.map((p) => p.id).filter(Boolean);

  const usedIds = new Set(ids);
  let recommendationIds: string[] = [];
  if (page === 1 && total > 0 && total < 12) {
    const recPros: Product[] = [];
    const words = normalizeEnglishSearch(rawQ)
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    for (const w of words) {
      for (const p of smartSearchProducts(catalog, w)) {
        if (!usedIds.has(p.id)) {
          usedIds.add(p.id);
          recPros.push(p);
          if (recPros.length >= 8) break;
        }
      }
      if (recPros.length >= 8) break;
    }
    if (recPros.length < 4 && ranked[0]) {
      const shelf = ranked[0].categoryParent ?? ranked[0].category ?? '';
      if (shelf.trim()) {
        const pick = [...catalog]
          .filter((p) => !usedIds.has(p.id) && ((p.categoryParent ?? '') === shelf || (p.category ?? '') === shelf))
          .sort((a, b) => compareProductsSmartSearch(rawQ, b, a))
          .slice(0, 8 - recPros.length);
        for (const p of pick) usedIds.add(p.id);
        recPros.push(...pick);
      }
    }
    recommendationIds = recPros.slice(0, 8).map((p) => p.id).filter(Boolean);
  }

  if (!ids.length) {
    const fallbackRecommendations = await fetchFallbackRecommendations(client, usedIds, 8);
    return NextResponse.json(
      { ok: true, rows: [], total, page, pageSize, recommendations: fallbackRecommendations },
      { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=60' } },
    );
  }

  const { data: gridRows, error: gridErr } = await client
    .from('products')
    .select(PRODUCTS_GRID_SELECT)
    .in('id', ids);

  if (gridErr) {
    console.error('[storefront/product-search] grid:', gridErr.message);
    return NextResponse.json({ ok: false, error: 'Search unavailable.' }, { status: 503 });
  }

  const gridById = new Map<string, Record<string, unknown>>();
  for (const r of ((gridRows ?? []) as unknown) as Record<string, unknown>[]) {
    const id = String(r.id ?? '');
    if (id) gridById.set(id, r);
  }

  const ordered = ids.map((id) => gridById.get(id)).filter(Boolean) as Record<string, unknown>[];
  const rows = ordered
    .filter((row) => rowIsStorefrontPublicVisible(row))
    .map((row) => sanitizeProductForPublic(normalizeProduct(row)));

  let recommendationRows: ReturnType<typeof sanitizeProductForPublic>[] = [];
  if (recommendationIds.length) {
    const { data: recGrid, error: recErr } = await client
      .from('products')
      .select(PRODUCTS_GRID_SELECT)
      .in('id', recommendationIds);
    if (!recErr && recGrid?.length) {
      const byId = new Map<string, Record<string, unknown>>();
      for (const r of (recGrid ?? []) as unknown as Record<string, unknown>[]) {
        const pid = String(r.id ?? '');
        if (pid) byId.set(pid, r);
      }
      recommendationRows = recommendationIds
        .map((rid) => byId.get(rid))
        .filter(Boolean)
        .filter((row) => rowIsStorefrontPublicVisible(row as Record<string, unknown>))
        .map((row) =>
          sanitizeProductForPublic(normalizeProduct(row as Record<string, unknown>)),
        );
    }
    recommendationRows = recommendationRows.slice(0, 8);
  }
  if (page === 1 && total > 0 && total < 6 && recommendationRows.length < 4) {
    const similar = await fetchSimilarRecommendations(client, ranked[0] ?? null, usedIds, 8 - recommendationRows.length);
    recommendationRows = [...recommendationRows, ...similar].slice(0, 8);
  }

  return NextResponse.json(
    {
      ok: true,
      rows,
      total,
      page,
      pageSize,
      hasMore: start + rows.length < total,
      recommendations: recommendationRows,
      closestMatches: total > 0 && total < 6,
    },
    {
      // Public, sanitized catalogue data (anon client, no user input beyond the query): let the CDN serve repeat
      // searches for a minute instead of re-running the function and its 2-4 Supabase queries.
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' },
    },
  );
}
