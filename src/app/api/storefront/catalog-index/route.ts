import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { getCatalogIndexRows } from '@/lib/server/catalogIndex';

export const revalidate = 300;

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/catalog-index',
    keyPrefix: 'storefront-catalog-index',
    maxPerWindow: 30,
    windowMs: 60 * 1000,
    message: 'Too many catalog requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  const items = await getCatalogIndexRows();
  if (!items) {
    return NextResponse.json({ ok: false, error: 'Catalog unavailable.' }, { status: 503 });
  }

  return NextResponse.json(
    {
      ok: true,
      items,
      total: items.length,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    },
  );
}
