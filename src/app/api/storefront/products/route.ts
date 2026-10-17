import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { PRODUCTS_GRID_SELECT } from '@/lib/homepageMerchandising';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';

const MAX_IDS = 30;

export const revalidate = 30;

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/products',
    keyPrefix: 'storefront-products',
    maxPerWindow: 120,
    windowMs: 60 * 1000,
    message: 'Too many product requests. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!supabaseUrl || !anonKey) {
    console.error('[storefront/products] missing Supabase env');
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const rawIds = (request.nextUrl.searchParams.get('ids') ?? '').trim();
  if (!rawIds) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const ids = rawIds
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_IDS);

  if (!ids.length) {
    return NextResponse.json({ ok: true, rows: [] });
  }

  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client
    .from('products')
    .select(PRODUCTS_GRID_SELECT)
    .in('id', ids);

  if (error) {
    console.error('[storefront/products] query error:', error.message);
    return NextResponse.json({ ok: false, error: 'Products unavailable.' }, { status: 503 });
  }

  const rows = ((data ?? []) as unknown) as Record<string, unknown>[];
  const safe = rows.filter((row) => rowIsStorefrontPublicVisible(row));
  const rowById = new Map(safe.map((row) => [String(row.id ?? ''), row]));
  const ordered = ids.map((id) => rowById.get(id)).filter(Boolean) as Record<string, unknown>[];

  return NextResponse.json({ ok: true, rows: ordered });
}
