import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  buildSearchOrFragments,
  collapseSearchWhitespace,
  normalizeSearchText,
  smartSearchProducts,
  SUGGEST_MAX_RESULTS,
} from '@/lib/search/unifiedSearch';
import { storefrontSearchQueryVariants } from '@/lib/server/storefrontSearchPatterns';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { guardRateLimitedApi, ipFromHeaders, logSuspiciousApiUsage, rateLimitAllow } from '@/lib/server/rateLimit';
import type { Product } from '@/types';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';
import { isDeniedPublicBrand, publicBrandLabel } from '@/lib/brandDisplay';
import { PARENT_LABEL_TO_SLUG, PARENT_SLUG_TO_LABEL, type ParentShelfSlug } from '@/lib/catalog/canonicalTaxonomy';

const CANDIDATE_LIMIT = 200;
const RESULT_LIMIT = SUGGEST_MAX_RESULTS;
const MAX_QUERY_CHARS = 60;
const EMPTY_QUERY_LIMIT = 8;
const EMPTY_QUERY_WINDOW_MS = 60 * 1000;
const SAME_QUERY_DEBOUNCE_MS = 350;

const SEARCH_SAFE_SELECT = [
  'id',
  'name',
  'name_en',
  'name_ar',
  'price',
  'price_egp',
  'image',
  'image_url',
  'images',
  'gallery_images',
  'category',
  'category_ar',
  'category_parent',
  'subcategory',
  'brand',
  'model',
  'sku',
  'compatibility',
  'is_active',
  'client_approved',
  'hidden',
  'archived',
  'deleted_at',
].join(',');

const recentQueries = new Map<string, { q: string; at: number }>();

function stripDangerousSearchPatterns(value: string): string {
  return value
    .replace(/[<>{}\[\]`"'\\]/g, ' ')
    .replace(/(?:--|\/\*|\*\/|;|\bunion\b|\bselect\b|\binsert\b|\bupdate\b|\bdelete\b|\bdrop\b)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toSuggestionProduct(product: Product) {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    image: product.imageUrl ?? null,
    category: product.category,
    brand: product.brand,
  };
}

const CATEGORY_INTENT_TERMS: Array<{ slug: ParentShelfSlug; terms: string[] }> = [
  { slug: 'coffee-machines', terms: ['coffee machine', 'coffee machines', 'machine', 'espresso'] },
  { slug: 'coffee', terms: ['coffee', 'capsules', 'coffee beans', 'beans'] },
  { slug: 'kitchen-appliances', terms: ['air fryer', 'kettle', 'blender', 'kitchen appliances'] },
  { slug: 'small-appliances', terms: ['vacuum', 'small appliances'] },
  { slug: 'personal-care', terms: ['personal care', 'hair dryer', 'shaver', 'trimmer'] },
  { slug: 'spare-parts', terms: ['spare parts', 'replacement parts', 'parts', 'accessories'] },
];

function pushCategorySlug(out: string[], seen: Set<string>, slug: string | null | undefined) {
  const value = (slug ?? '').trim().toLowerCase();
  if (!value || seen.has(value)) return;
  seen.add(value);
  out.push(value);
}

function categorySlugsForSuggestion(query: string, variants: string[], ranked: Product[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const queryBlob = normalizeSearchText([query, ...variants].join(' '));

  for (const intent of CATEGORY_INTENT_TERMS) {
    if (intent.terms.some((term) => queryBlob.includes(normalizeSearchText(term)))) {
      pushCategorySlug(out, seen, intent.slug);
    }
  }

  for (const p of ranked) {
    const parentLabel = (p.categoryParent ?? '').trim();
    const parentSlug = PARENT_LABEL_TO_SLUG[parentLabel.toLowerCase()];
    if (parentSlug) {
      pushCategorySlug(out, seen, parentSlug);
    }

    const categoryLabel = (p.category ?? '').trim().toLowerCase();
    const directParentSlug = PARENT_LABEL_TO_SLUG[categoryLabel];
    if (directParentSlug) {
      pushCategorySlug(out, seen, directParentSlug);
    }

    const explicitSlug = (p as unknown as { category_slug?: string; categorySlug?: string }).category_slug
      ?? (p as unknown as { categorySlug?: string }).categorySlug;
    if (explicitSlug && explicitSlug in PARENT_SLUG_TO_LABEL) {
      pushCategorySlug(out, seen, explicitSlug);
    }

    if (out.length >= 4) break;
  }

  return out.slice(0, 4);
}

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'store/search-suggest',
    keyPrefix: 'search-suggest',
    maxPerWindow: 30,
    windowMs: 60 * 1000,
    message: 'Too many search requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  const ip = ipFromHeaders(request.headers);
  const rawParam = request.nextUrl.searchParams.get('q') ?? '';
  if (rawParam.length > MAX_QUERY_CHARS) {
    logSuspiciousApiUsage('store/search-suggest', request, 'query_too_long', { length: rawParam.length });
  }

  const rawQ = collapseSearchWhitespace(stripDangerousSearchPatterns(rawParam).slice(0, MAX_QUERY_CHARS));
  /** Light normalize for emptiness gates only — ranking uses DB + smartSearch */
  const trimmed = rawQ.trim();
  if (trimmed.length < 2) {
    if (!rateLimitAllow('search-empty', ip, EMPTY_QUERY_LIMIT, EMPTY_QUERY_WINDOW_MS)) {
      logSuspiciousApiUsage('store/search-suggest', request, 'empty_query_spam');
      return NextResponse.json({ ok: false, error: 'Too many search requests. Try again later.' }, { status: 429 });
    }
    return NextResponse.json(
      { ok: true, products: [], brands: [], category_slugs: [] },
      { headers: { 'Cache-Control': 'public, max-age=45' } },
    );
  }

  const debounceKey = `search-debounce:${ip}`;
  const now = Date.now();
  const recent = recentQueries.get(debounceKey);
  if (recent?.q === trimmed && now - recent.at < SAME_QUERY_DEBOUNCE_MS) {
    logSuspiciousApiUsage('store/search-suggest', request, 'repeated_query_debounce', { q: trimmed });
    return NextResponse.json({ ok: false, error: 'Slow down and try again.' }, { status: 429 });
  }
  recentQueries.set(debounceKey, { q: trimmed, at: now });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) {
    console.error('[store/search-suggest] missing Supabase env');
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const variants = storefrontSearchQueryVariants(trimmed).slice(0, 5);
  const frags = buildSearchOrFragments(variants).slice(0, 72);
  if (!frags.length) {
    return NextResponse.json(
      { ok: true, products: [], brands: [], category_slugs: [] },
      { headers: { 'Cache-Control': 'public, max-age=60' } },
    );
  }

  const sb = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const orClause = frags.join(',');
  const { data, error } = await sb
    .from('products')
    .select(SEARCH_SAFE_SELECT)
    .eq('is_active', true)
    .eq('client_approved', true)
    .gt('price', 0)
    .or(orClause)
    .order('id')
    .limit(CANDIDATE_LIMIT);

  if (error) {
    console.error('[store/search-suggest] query error:', error.message);
    return NextResponse.json({ ok: false, error: 'Search unavailable.' }, { status: 503 });
  }

  const rows = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
  const visible = rows.filter((row) => rowIsStorefrontPublicVisible(row));
  const catalog: Product[] = visible.map((row) => sanitizeProductForPublic(normalizeProduct(row)));
  const ranked = smartSearchProducts(catalog, trimmed);
  const topProducts = ranked.slice(0, RESULT_LIMIT);

  // Derive brands and category slugs from ranked results
  const brandsSeen = new Set<string>();
  const suggestBrands: string[] = [];
  for (const p of ranked) {
    const label = publicBrandLabel(p.brand);
    if (!label || isDeniedPublicBrand(p.brand)) continue;
    const key = label.toLowerCase();
    if (!brandsSeen.has(key)) {
      brandsSeen.add(key);
      suggestBrands.push(label);
    }
    if (suggestBrands.length >= 5) break;
  }

  const suggestCatSlugs = categorySlugsForSuggestion(trimmed, variants, ranked);

  return NextResponse.json(
    {
      ok: true,
      products: topProducts.map(toSuggestionProduct),
      brands: suggestBrands,
      category_slugs: suggestCatSlugs,
    },
    { headers: { 'Cache-Control': 'public, max-age=45' } },
  );
}
