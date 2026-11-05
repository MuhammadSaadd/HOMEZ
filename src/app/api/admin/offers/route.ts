import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontCatalog, revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { UUID_RE } from '@/lib/adminSessionTokenShared';

export const dynamic = 'force-dynamic';

const MAX_ITEMS = 30;
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && Math.round(n * 100) === n * 100 ? n : null;
};

/**
 * Genuine offers (owner-only; middleware gives moderators no access to "offers").
 * An offer lowers a product's CURRENT approved selling price; that current price becomes the struck-through
 * compare-at price. No other "previous price" is accepted, so a reference price can never be invented.
 * GET lists priced published products; POST {action:'preview'|'apply'|'end'}.
 */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const { data, error } = await getAdminServiceSupabase()
    .from('products')
    .select('id,sku,brand,model,name_en,name_ar,price,old_price_egp,stock_count,image,is_on_sale,needs_price,price_strategy')
    .eq('is_active', true).eq('client_approved', true).is('deleted_at', null).gt('price', 0)
    .order('brand').limit(1000);
  if (error) return NextResponse.json({ ok: false, error: 'Could not load products.' }, { status: 400 });
  const rows = (data ?? []).filter((p) => !p.needs_price && !['pending', 'contact', 'inquiry'].includes(String(p.price_strategy ?? '')));
  return NextResponse.json({ ok: true, products: rows, active: rows.filter((p) => Number(p.old_price_egp) > Number(p.price)) });
}

type Item = { id: string; sale_price: number };

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const action = body.action;
  const admin = getAdminServiceSupabase();

  if (action === 'end') {
    const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && UUID_RE.test(x)).slice(0, MAX_ITEMS) : [];
    if (!ids.length) return NextResponse.json({ ok: false, error: 'Pick at least one offer to end.' }, { status: 400 });
    const results = [];
    for (const id of ids) {
      const { data: p } = await admin.from('products').select('id,sku,price,old_price_egp').eq('id', id).maybeSingle();
      if (!p || !(Number(p.old_price_egp) > Number(p.price))) { results.push({ id, ok: false, error: 'Not an active offer.' }); continue; }
      const { data: upd } = await admin.from('products')
        .update({ price: Number(p.old_price_egp), old_price_egp: null, is_on_sale: false })
        .eq('id', id).eq('price', p.price).eq('old_price_egp', p.old_price_egp).select('id');
      if (!upd?.length) { results.push({ id, ok: false, error: 'Changed elsewhere; reload.' }); continue; }
      await admin.from('admin_audit_log').insert({ actor: uid, action: 'price.offer_end', record_table: 'products', record_id: id,
        detail: { sku: p.sku, from: Number(p.price), to: Number(p.old_price_egp) } });
      results.push({ id, ok: true });
    }
    revalidateStorefrontCatalog();
    revalidateStorefrontHomepage();
    return NextResponse.json({ ok: true, results });
  }

  if (action !== 'preview' && action !== 'apply') return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS + 1) : [];
  if (!raw.length || raw.length > MAX_ITEMS) return NextResponse.json({ ok: false, error: `Choose 1 to ${MAX_ITEMS} products.` }, { status: 400 });
  const items: Item[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const sale = money(r?.sale_price);
    if (typeof r?.id !== 'string' || !UUID_RE.test(r.id) || sale === null) return NextResponse.json({ ok: false, error: 'Each offer needs a product and a valid sale price.' }, { status: 400 });
    items.push({ id: r.id, sale_price: sale });
  }
  const { data: rows, error } = await admin.from('products')
    .select('id,sku,brand,model,name_en,price,old_price_egp,stock_count,is_active,client_approved,deleted_at,needs_price,price_strategy')
    .in('id', items.map((i) => i.id));
  if (error) return NextResponse.json({ ok: false, error: 'Could not load products.' }, { status: 400 });
  const byId = new Map((rows ?? []).map((p) => [p.id, p]));
  const preview = items.map((i) => {
    const p = byId.get(i.id);
    const current = p ? Number(p.price) : 0;
    const problems: string[] = [];
    if (!p || !p.is_active || !p.client_approved || p.deleted_at) problems.push('not published');
    else {
      if (!(current > 0) || p.needs_price || ['pending', 'contact', 'inquiry'].includes(String(p.price_strategy ?? ''))) problems.push('has no approved price');
      if (Number(p.old_price_egp) > current) problems.push('already on offer');
      if (!(i.sale_price < current)) problems.push('sale price must be lower than the current price');
      if (i.sale_price < current * 0.3) problems.push('reduction above 70% — check the number');
    }
    return {
      id: i.id, sku: p?.sku ?? '', name: p ? `${p.brand} ${p.model}` : '', previous_price: current, sale_price: i.sale_price,
      saving: current - i.sale_price, percent: current > 0 ? Math.round((100 * (current - i.sale_price)) / current) : 0,
      stock: p?.stock_count ?? 0, problems, margin_note: 'Product cost is not recorded in the store, so the margin cannot be checked here.',
    };
  });
  if (action === 'preview') return NextResponse.json({ ok: true, preview });

  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
  if (body.confirm !== true) return NextResponse.json({ ok: false, error: 'Confirm that these are real price reductions.' }, { status: 400 });
  if (reason.length < 5) return NextResponse.json({ ok: false, error: 'Write the reason/approval for these offers.' }, { status: 400 });
  if (preview.some((p) => p.problems.length)) return NextResponse.json({ ok: false, error: 'Fix the highlighted rows first.', preview }, { status: 400 });
  const results = [];
  for (const p of preview) {
    // Conditional write: only if the price is still the one shown in the preview and no offer is active.
    const { data: upd } = await admin.from('products')
      .update({ price: p.sale_price, old_price_egp: p.previous_price, is_on_sale: true })
      .eq('id', p.id).eq('price', p.previous_price).select('id');
    if (!upd?.length) { results.push({ id: p.id, ok: false, error: 'Price changed elsewhere; reload.' }); continue; }
    await admin.from('admin_audit_log').insert({ actor: uid, action: 'price.offer_start', record_table: 'products', record_id: p.id,
      detail: { sku: p.sku, previous_price: p.previous_price, sale_price: p.sale_price, saving: p.saving, reason } });
    results.push({ id: p.id, ok: true });
  }
  revalidateStorefrontCatalog();
  revalidateStorefrontHomepage();
  return NextResponse.json({ ok: true, results });
}
