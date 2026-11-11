import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { loadMarketStore } from '@/lib/server/marketComparisons';
import { marketComparisonOf } from '@/lib/pricing';
import { SETTINGS_KEY, normalizeHomepageSettings, referencedProductIds, validateHomepageSettings } from '@/lib/storefrontSettings';

export const dynamic = 'force-dynamic';

/**
 * Owner-only (middleware: "storefront-settings" has no moderator capability).
 * GET returns the homepage settings plus priced, in-stock, published products eligible for the featured rail.
 */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  try {
    const admin = getAdminServiceSupabase();
    const [{ data: row, error }, { data: products, error: pErr }] = await Promise.all([
      admin.from('store_settings').select('value,updated_at').eq('key', SETTINGS_KEY).maybeSingle(),
      admin
        .from('products')
        .select('id,sku,brand,model,name_en,name_ar,price,old_price_egp,stock_count,image,needs_price,price_strategy,category_parent')
        .eq('is_active', true)
        .eq('client_approved', true)
        .is('deleted_at', null)
        .gt('price', 0)
        .order('brand', { ascending: true })
        .limit(1000),
    ]);
    if (error || pErr) return NextResponse.json({ ok: false, error: 'Could not load settings.' }, { status: 400 });
    const eligible = (products ?? []).filter(
      (p) => !p.needs_price && !['pending', 'contact', 'inquiry'].includes(String(p.price_strategy ?? '')) && Number(p.stock_count ?? 0) > 0,
    );
    // Offers = genuine homeX discounts (selling price below a real compare-at price) plus active market
    // comparisons (owner-approved, enabled, >= 5% saving) - the same rules the storefront uses.
    const market = await loadMarketStore(admin).catch(() => ({ items: {} as Awaited<ReturnType<typeof loadMarketStore>>['items'] }));
    const withKind = eligible.map((p) => {
      if (Number(p.old_price_egp) > Number(p.price)) return { ...p, offer_kind: 'discount' as const };
      const m = market.items[p.id];
      const live = m && m.approval === 'approved' && m.enabled && marketComparisonOf(Number(p.price), { price: m.price, observedAt: m.observed_at });
      return { ...p, offer_kind: live ? ('market' as const) : null };
    });
    const discounts = withKind.filter((p) => p.offer_kind === 'discount').length;
    const marketCount = withKind.filter((p) => p.offer_kind === 'market').length;
    return NextResponse.json({
      ok: true, settings: normalizeHomepageSettings(row?.value ?? null), updated_at: row?.updated_at ?? null,
      products: withKind, offers: discounts + marketCount, offer_breakdown: { discounts, market: marketCount },
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const v = validateHomepageSettings(parsed.data);
  if (!v.ok) return NextResponse.json({ ok: false, error: v.errors.join(' ') }, { status: 400 });
  try {
    const admin = getAdminServiceSupabase();
    const ids = referencedProductIds(v.value);
    if (ids.length) {
      const { data: found } = await admin
        .from('products')
        .select('id')
        .in('id', ids)
        .eq('is_active', true)
        .eq('client_approved', true)
        .is('deleted_at', null);
      const ok = new Set((found ?? []).map((p) => p.id));
      if (ids.some((id) => !ok.has(id))) {
        return NextResponse.json({ ok: false, error: 'A selected product is not published.' }, { status: 400 });
      }
    }
    const { error } = await admin
      .from('store_settings')
      .upsert({ key: SETTINGS_KEY, value: v.value, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) return NextResponse.json({ ok: false, error: 'Could not save settings.' }, { status: 400 });
    await admin.from('admin_audit_log').insert({ actor: uid, action: 'storefront.homepage_settings', record_table: 'store_settings', record_id: SETTINGS_KEY, detail: v.value });
    revalidateStorefrontHomepage();
    return NextResponse.json({ ok: true, settings: v.value });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
