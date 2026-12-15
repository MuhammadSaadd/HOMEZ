import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { getPublicProductColors } from '@/lib/server/productColors';

export const revalidate = 300;

/** Colors (name, price, "was" price, in stock) of live products sold in colors, keyed by product id; for card color dots. */
export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/product-colors',
    keyPrefix: 'storefront-product-colors',
    maxPerWindow: 60,
    windowMs: 60 * 1000,
    message: 'Too many requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;
  const items = await getPublicProductColors();
  return NextResponse.json({ ok: true, items }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
}
