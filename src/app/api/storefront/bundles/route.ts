import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { PRODUCTS_GRID_SELECT } from '@/lib/homepageMerchandising';
import { normalizeProduct } from '@/lib/storefrontNormalize';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';

export async function GET(request: NextRequest) {
  const guard = guardRateLimitedApi(request, {
    routeName: 'storefront/bundles',
    keyPrefix: 'storefront-bundles',
    maxPerWindow: 40,
    windowMs: 60 * 1000,
    message: 'Too many requests.',
  });
  if (!guard.allowed) return guard.response;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) {
    return NextResponse.json({ ok: false, error: 'Unavailable.' }, { status: 503 });
  }

  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

  let bundleQuery = client
    .from('bundles')
    .select('id,title,description,discount_type,discount_value,sort_order,bundle_price_egp')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .limit(12);

  const { data: bundles, error: bErr } = await bundleQuery;

  let bundleRows = (bundles ?? []) as Record<string, unknown>[];

  if (bErr && (bErr.message?.includes('bundle_price_egp') || (bErr as { code?: string }).code === '42703')) {
    const retry = await client
      .from('bundles')
      .select('id,title,description,discount_type,discount_value,sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .limit(12);
    if (retry.error) {
      if ((retry.error as { code?: string }).code === '42P01') {
        return NextResponse.json({ ok: true, bundles: [] }, { headers: { 'Cache-Control': 'public, max-age=60' } });
      }
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    bundleRows = (retry.data ?? []) as Record<string, unknown>[];
  } else if (bErr && (bErr as { code?: string }).code === '42P01') {
    return NextResponse.json({ ok: true, bundles: [] }, { headers: { 'Cache-Control': 'public, max-age=60' } });
  } else if (bErr) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const out: {
    bundle: Record<string, unknown>;
    machine: ReturnType<typeof sanitizeProductForPublic> | null;
    addon: ReturnType<typeof sanitizeProductForPublic> | null;
  }[] = [];

  for (const b of bundleRows) {
    const bid = String(b.id ?? '');
    if (!bid) continue;
    const { data: items } = await client
      .from('bundle_items')
      .select('product_id,role,sort_order')
      .eq('bundle_id', bid)
      .order('sort_order', { ascending: true });
    const rows = (items ?? []) as { product_id?: string | null; role?: string | null }[];
    let machinePid = rows.find((r) => (r.role ?? '').toLowerCase() === 'machine')?.product_id ?? null;
    let addonPid = rows.find((r) => (r.role ?? '').toLowerCase() === 'addon')?.product_id ?? null;
    if (!machinePid && rows[0]?.product_id) machinePid = rows[0]?.product_id ?? null;
    if (!addonPid && rows.length > 1) addonPid = rows[1]?.product_id ?? null;
    const ids = [machinePid, addonPid].filter(Boolean) as string[];
    if (ids.length < 2) continue;

    const { data: prows } = await client.from('products').select(PRODUCTS_GRID_SELECT).in('id', ids);
    const pmap = new Map<string, Record<string, unknown>>();
    for (const r of ((prows ?? []) as unknown) as Record<string, unknown>[]) {
      pmap.set(String(r.id ?? ''), r);
    }
    const mr = machinePid ? pmap.get(machinePid) : undefined;
    const ar = addonPid ? pmap.get(addonPid) : undefined;
    const machine = mr && rowIsStorefrontPublicVisible(mr) ? sanitizeProductForPublic(normalizeProduct(mr)) : null;
    const addon = ar && rowIsStorefrontPublicVisible(ar) ? sanitizeProductForPublic(normalizeProduct(ar)) : null;
    if (!machine || !addon) continue;
    out.push({ bundle: b, machine, addon });
  }

  return NextResponse.json(
    { ok: true, bundles: out },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } },
  );
}
