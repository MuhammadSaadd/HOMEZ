import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import {
  fetchAllStorefrontSlimCatalogRows,
  STOREFRONT_DB_HAS_IMAGE_OR_EXTENDED,
  STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY,
} from '@/lib/server/storefrontPublicVisibility';

export const revalidate = 60;

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/catalog-index',
    keyPrefix: 'storefront-catalog-index',
    maxPerWindow: 30,
    windowMs: 60 * 1000,
    message: 'Too many catalog requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!supabaseUrl || !anonKey) {
    console.error('[storefront/catalog-index] missing Supabase env');
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let { rows: items, error } = await fetchAllStorefrontSlimCatalogRows(client, STOREFRONT_DB_HAS_IMAGE_OR_EXTENDED);
  if (error) {
    console.warn('[storefront/catalog-index] extended image OR failed; retry primary:', error);
    const retry = await fetchAllStorefrontSlimCatalogRows(client, STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY);
    items = retry.rows;
    error = retry.error;
  }

  if (error) {
    console.error('[storefront/catalog-index] batch fetch failed:', error);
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
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    },
  );
}
