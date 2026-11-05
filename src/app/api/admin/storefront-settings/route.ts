import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { SETTINGS_KEY, normalizeHomepageSettings, validateHomepageSettings } from '@/lib/storefrontSettings';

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
        .select('id,sku,brand,model,name_en,name_ar,price,stock_count,image,needs_price,price_strategy')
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
    return NextResponse.json({ ok: true, settings: normalizeHomepageSettings(row?.value ?? null), updated_at: row?.updated_at ?? null, products: eligible });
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
    if (v.value.featured_ids.length) {
      const { data: found } = await admin
        .from('products')
        .select('id')
        .in('id', v.value.featured_ids)
        .eq('is_active', true)
        .eq('client_approved', true)
        .is('deleted_at', null);
      const ok = new Set((found ?? []).map((p) => p.id));
      if (v.value.featured_ids.some((id) => !ok.has(id))) {
        return NextResponse.json({ ok: false, error: 'A featured product is not published.' }, { status: 400 });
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
