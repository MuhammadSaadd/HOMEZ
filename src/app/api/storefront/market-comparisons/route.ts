import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { getPublicMarketReferences } from '@/lib/server/marketComparisons';

export const revalidate = 300;

/** Owner-approved retailer price comparisons keyed by product id (only where homeX is cheaper and the check is fresh). */
export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/market-comparisons',
    keyPrefix: 'storefront-market-comparisons',
    maxPerWindow: 60,
    windowMs: 60 * 1000,
    message: 'Too many requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;
  const items = await getPublicMarketReferences();
  return NextResponse.json({ ok: true, items }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
}
