import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { ADMIN_PUBLIC_LIVE_HAS_IMAGE_OR } from '@/lib/server/adminPublicLiveImageOr';
import {
  adminSearchQueryVariants,
  ADMIN_SEARCH_COLUMNS,
  buildProductSearchOrFragments,
  isUuidLike,
  type AdminCatalogStatus,
} from '@/lib/server/adminCatalogSearchNormalize';
import { storefrontSearchQueryVariants } from '@/lib/server/storefrontSearchPatterns';
import { compareSmartSearchProducts, computeSmartSearchScoreWithVariants } from '@/lib/catalog/smartSearch';
import { normalizeProduct } from '@/lib/storefrontNormalize';

const MAX_PAGE_SIZE = 30;
const DEFAULT_PAGE_SIZE = 30;

function parseStatus(raw: string | null): AdminCatalogStatus {
  const s = (raw ?? 'all').trim().toLowerCase();
  const allowed: AdminCatalogStatus[] = [
    'all',
    'public_live',
    'needs_approval',
    'missing_image',
    'missing_price',
    'archived_hidden',
  ];
  return (allowed.includes(s as AdminCatalogStatus) ? s : 'all') as AdminCatalogStatus;
}

type AdminProductQB = {
  eq: (column: string, value: unknown) => AdminProductQB;
  not: (column: string, operator: string, value: unknown) => AdminProductQB;
  or: (filters: string) => AdminProductQB;
  gt: (column: string, value: unknown) => AdminProductQB;
  neq: (column: string, value: unknown) => AdminProductQB;
};

function applyCatalogStatus<T extends AdminProductQB>(qb: T, status: AdminCatalogStatus): T {
  switch (status) {
    case 'all':
      return qb
        .or('is_active.is.null,is_active.eq.true')
        .or('visible.is.null,visible.eq.true')
        .or('hidden.is.null,hidden.eq.false')
        .or('archived.is.null,archived.eq.false') as unknown as T;
    case 'public_live':
      return qb
        .eq('is_active', true)
        .eq('client_approved', true)
        .gt('price', 0)
        .not('price', 'is', null)
        .or('visible.is.null,visible.eq.true')
        .or(ADMIN_PUBLIC_LIVE_HAS_IMAGE_OR) as unknown as T;
    case 'needs_approval':
      return qb.or('client_approved.eq.false,needs_review.eq.true') as unknown as T;
    case 'missing_image':
      return qb.or('image.is.null,image.eq.,image_url.is.null,image_url.eq.') as unknown as T;
    case 'missing_price':
      return qb.or('price.is.null,price.lte.0') as unknown as T;
    case 'archived_hidden':
      return qb.or('visible.eq.false,is_active.eq.false,hidden.eq.true,archived.eq.true') as unknown as T;
    default:
      return qb;
  }
}

export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    getAdminServiceSupabase();
  } catch (e) {
    console.error('[imzone-admin] catalog/products: Supabase admin client unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const url = request.nextUrl;
  let page = Number(url.searchParams.get('page') ?? '1');
  let pageSize = Number(url.searchParams.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = DEFAULT_PAGE_SIZE;
  pageSize = Math.min(MAX_PAGE_SIZE, Math.floor(pageSize));

  const qRaw = (url.searchParams.get('q') ?? '').trim();
  const category = (url.searchParams.get('category') ?? '').trim();
  const brand = (url.searchParams.get('brand') ?? '').trim();
  const status = parseStatus(url.searchParams.get('status'));

  const admin = getAdminServiceSupabase();

  // Use '*' so admin sees every column regardless of which optional columns
  // exist in the current schema. An explicit column list caused silent 400s
  // whenever schema columns added in code didn't yet exist in the DB.
  let qb = admin.from('products').select('*', { count: 'exact' }).is('deleted_at', null);
  qb = applyCatalogStatus(qb, status);

  if (category && category !== 'all') {
    qb = qb.eq('category', category);
  }

  if (brand && brand !== 'all') {
    qb = qb.eq('brand', brand);
  }

  if (qRaw && isUuidLike(qRaw)) {
    qb = qb.eq('id', qRaw);
  } else if (qRaw) {
    const merged = Array.from(new Set([...adminSearchQueryVariants(qRaw), ...storefrontSearchQueryVariants(qRaw)]));
    const frags = buildProductSearchOrFragments(merged.slice(0, 8), ADMIN_SEARCH_COLUMNS);
    if (frags.length > 0) {
      qb = qb.or(frags.slice(0, 80).join(','));
    } else {
      qb = qb.eq('id', '00000000-0000-4000-8000-000000000001'); /* sentinel: no-match */
    }
  }

  if (qRaw) {
    qb = qb.order('created_at', { ascending: false }).order('id', { ascending: true }).range(0, 999);
    const { data, error } = await qb;

    if (error) {
      console.error('[imzone-admin] catalog/products query error:', error.message, '| status:', status, '| page:', page);
      return NextResponse.json({ ok: false, error: 'Could not load products.', detail: error.message }, { status: 400 });
    }

    const candidateRows = ((data ?? []) as unknown) as Record<string, unknown>[];
    const rankedRows = isUuidLike(qRaw)
      ? candidateRows
      : candidateRows
          .map((row) => {
            const product = normalizeProduct(row);
            return { row, product, score: computeSmartSearchScoreWithVariants(qRaw, product) };
          })
          .filter((item) => item.score > 0)
          .sort((a, b) => {
            const bySmart = compareSmartSearchProducts(qRaw, a.product, b.product);
            if (bySmart !== 0) return bySmart;
            return b.score - a.score;
          })
          .map((item) => item.row);
    const rankedOrFallback = rankedRows.length > 0 ? rankedRows : candidateRows;
    const totalCount = rankedOrFallback.length;
    const from = (page - 1) * pageSize;
    const rows = rankedOrFallback.slice(from, from + pageSize);

    return NextResponse.json({
      ok: true,
      rows,
      page,
      pageSize,
      total: totalCount,
      hasMore: page * pageSize < totalCount,
      productsReturned: rows.length,
      filtersApplied: {
        q: qRaw || null,
        category: category || null,
        brand: brand || null,
        status,
      },
    });
  }

  // updated_at does not exist in the current schema — use created_at which is always present.
  qb = qb.order('created_at', { ascending: false }).order('id', { ascending: true });

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  qb = qb.range(from, to);

  const { data, error, count } = await qb;

  if (error) {
    console.error('[imzone-admin] catalog/products query error:', error.message, '| status:', status, '| page:', page);
    return NextResponse.json({ ok: false, error: 'Could not load products.', detail: error.message }, { status: 400 });
  }

  const rows = ((data ?? []) as unknown) as Record<string, unknown>[];
  const totalCount = typeof count === 'number' ? count : rows.length;

  return NextResponse.json({
    ok: true,
    rows,
    page,
    pageSize,
    total: totalCount,
    hasMore: typeof count === 'number' ? page * pageSize < count : rows.length >= pageSize,
    productsReturned: rows.length,
    filtersApplied: {
      q: qRaw || null,
      category: category || null,
      brand: brand || null,
      status,
    },
  });
}
