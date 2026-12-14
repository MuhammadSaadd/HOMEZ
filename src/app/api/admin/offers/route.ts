import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontCatalog, revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { MAX_REFERENCE_DISCOUNT_PERCENT, proposeRegularPrice, referencePercent } from '@/lib/pricing';

export const dynamic = 'force-dynamic';

const MAX_ITEMS = 30;
const REVIEW_KEY = 'regular_price_review';
/** Products sold in colors are priced and offered per color (Offers & Pricing); product-level writes here would be overwritten. */
const SOLD_IN_COLORS = 'This product is sold in colors: set offers on each color in Offers & Pricing.';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Owner decisions on regular-price proposals. A proposal itself is never shown to customers; only approvals are. */
type ReviewItem = {
  status: 'approved' | 'rejected';
  regular?: number;
  established_since?: string;
  evidence?: string;
  enabled?: boolean;
  note?: string;
  by: string;
  at: string;
};
type Review = { items: Record<string, ReviewItem> };
type Admin = ReturnType<typeof getAdminServiceSupabase>;

async function loadReview(admin: Admin): Promise<Review> {
  const { data } = await admin.from('store_settings').select('value').eq('key', REVIEW_KEY).maybeSingle();
  const v = (data?.value ?? {}) as Partial<Review>;
  return { items: v.items && typeof v.items === 'object' ? v.items : {} };
}
async function saveReview(admin: Admin, review: Review, uid: string) {
  const { error } = await admin.from('store_settings')
    .upsert({ key: REVIEW_KEY, value: review, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw new Error('Could not save the review.');
}
/** A struck-through price that came from an approved regular-price reference (not from a started offer). */
const isReferenceComparison = (review: Review, id: string) => review.items[id]?.status === 'approved' && review.items[id]?.enabled === true;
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
  const review = await loadReview(getAdminServiceSupabase());
  if (request.nextUrl.searchParams.get('view') === 'references') {
    const references = rows.map((p) => ({
      id: p.id, sku: p.sku, brand: p.brand, model: p.model, price: Number(p.price), old_price_egp: p.old_price_egp,
      proposal: proposeRegularPrice(Number(p.price), p.sku), decision: review.items[p.id] ?? null,
    }));
    return NextResponse.json({ ok: true, references });
  }
  const active = rows.filter((p) => Number(p.old_price_egp) > Number(p.price))
    .map((p) => ({ ...p, kind: isReferenceComparison(review, p.id) ? 'reference' : 'offer' }));
  return NextResponse.json({ ok: true, products: rows, active });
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
    const review = await loadReview(admin);
    for (const id of ids) {
      // Ending an offer restores the struck price as the selling price; for a regular-price reference that would RAISE it.
      if (isReferenceComparison(review, id)) { results.push({ id, ok: false, error: 'This is a regular-price comparison; disable it in the review instead.' }); continue; }
      const { data: p } = await admin.from('products').select('id,sku,price,old_price_egp,has_variants').eq('id', id).maybeSingle();
      if (p?.has_variants) { results.push({ id, ok: false, error: SOLD_IN_COLORS }); continue; }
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

  if (action === 'reference_approve' || action === 'reference_reject' || action === 'reference_disable') {
    try {
      return NextResponse.json(await handleReference(admin, uid, action, body));
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Failed.' }, { status: 400 });
    }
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
    .select('id,sku,brand,model,name_en,price,old_price_egp,stock_count,is_active,client_approved,deleted_at,needs_price,price_strategy,has_variants')
    .in('id', items.map((i) => i.id));
  if (error) return NextResponse.json({ ok: false, error: 'Could not load products.' }, { status: 400 });
  const byId = new Map((rows ?? []).map((p) => [p.id, p]));
  const preview = items.map((i) => {
    const p = byId.get(i.id);
    const current = p ? Number(p.price) : 0;
    const problems: string[] = [];
    if (!p || !p.is_active || !p.client_approved || p.deleted_at) problems.push('not published');
    else if (p.has_variants) problems.push(SOLD_IN_COLORS);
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

/**
 * reference_approve: owner attests each regular price was genuinely established (date + evidence) and enables the
 *   comparison. The selling price is untouched; old_price_egp = approved regular price (conditional on the price shown).
 * reference_reject: records a rejection (and removes a live reference comparison if there is one).
 * reference_disable: removes the comparison from the storefront; the approval stays on record.
 */
async function handleReference(admin: Admin, uid: string, action: string, body: Record<string, unknown>) {
  const raw = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]).slice(0, 251) : [];
  if (!raw.length || raw.length > 250) throw new Error('Choose 1 to 250 products.');
  const items = raw.map((r) => ({ id: String(r?.id ?? ''), regular: Number(r?.regular), price: Number(r?.price) }));
  if (items.some((i) => !UUID_RE.test(i.id))) throw new Error('Invalid product.');
  const review = await loadReview(admin);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const evidence = typeof body.evidence === 'string' ? body.evidence.trim().slice(0, 500) : '';
  const since = typeof body.established_since === 'string' ? body.established_since.trim() : '';
  if (action === 'reference_approve') {
    if (body.confirm !== true) throw new Error('Confirm that these regular prices were genuinely established.');
    if (evidence.length < 10) throw new Error('Describe the evidence (e.g. the price list or period the regular price was charged).');
    if (!DATE_RE.test(since) || since > today) throw new Error('Enter the date since which the regular price applied (not in the future).');
  }
  const { data: rows, error } = await admin.from('products').select('id,sku,price,old_price_egp,is_active,client_approved,deleted_at,has_variants').in('id', items.map((i) => i.id));
  if (error) throw new Error('Could not load products.');
  const byId = new Map((rows ?? []).map((p) => [p.id, p]));
  const results: { id: string; sku: string; ok: boolean; error?: string; percent?: number }[] = [];
  for (const i of items) {
    const p = byId.get(i.id);
    if (!p) { results.push({ id: i.id, sku: '', ok: false, error: 'Not found.' }); continue; }
    if (p.has_variants) { results.push({ id: i.id, sku: p.sku, ok: false, error: SOLD_IN_COLORS }); continue; }
    const price = Number(p.price);
    const current = review.items[p.id];
    const live = Number(p.old_price_egp) > price;
    if (action === 'reference_approve') {
      const problems: string[] = [];
      if (!p.is_active || !p.client_approved || p.deleted_at || !(price > 0)) problems.push('not a priced published product');
      if (price !== i.price) problems.push('price changed; reload');
      if (!(Number.isInteger(i.regular) && i.regular > price)) problems.push('regular price must be a whole number above the selling price');
      else if (referencePercent(price, i.regular) > MAX_REFERENCE_DISCOUNT_PERCENT) problems.push(`difference above ${MAX_REFERENCE_DISCOUNT_PERCENT}%`);
      if (live && !isReferenceComparison(review, p.id)) problems.push('a genuine offer is active; end it first');
      if (problems.length) { results.push({ id: p.id, sku: p.sku, ok: false, error: problems.join('; ') }); continue; }
      let q = admin.from('products').update({ old_price_egp: i.regular, is_on_sale: true }).eq('id', p.id).eq('price', price);
      q = p.old_price_egp == null ? q.is('old_price_egp', null) : q.eq('old_price_egp', p.old_price_egp);
      const { data: upd } = await q.select('id');
      if (!upd?.length) { results.push({ id: p.id, sku: p.sku, ok: false, error: 'Changed elsewhere; reload.' }); continue; }
      review.items[p.id] = { status: 'approved', regular: i.regular, established_since: since, evidence, enabled: true, by: uid, at: now };
      await admin.from('admin_audit_log').insert({ actor: uid, action: 'price.reference_approve', record_table: 'products', record_id: p.id,
        detail: { sku: p.sku, price, regular: i.regular, percent: referencePercent(price, i.regular), established_since: since, evidence,
          proposal: proposeRegularPrice(price, p.sku), previous_compare_at: p.old_price_egp } });
      results.push({ id: p.id, sku: p.sku, ok: true, percent: referencePercent(price, i.regular) });
      continue;
    }
    // reject / disable: remove a live reference comparison without touching the selling price.
    if (live && isReferenceComparison(review, p.id)) {
      const { data: upd } = await admin.from('products').update({ old_price_egp: null, is_on_sale: false })
        .eq('id', p.id).eq('price', price).eq('old_price_egp', p.old_price_egp).select('id');
      if (!upd?.length) { results.push({ id: p.id, sku: p.sku, ok: false, error: 'Changed elsewhere; reload.' }); continue; }
    } else if (live) { results.push({ id: p.id, sku: p.sku, ok: false, error: 'An offer (not a reference) is active; manage it under Active offers.' }); continue; }
    review.items[p.id] = action === 'reference_reject'
      ? { status: 'rejected', note: evidence || undefined, by: uid, at: now }
      : { ...(current ?? { status: 'approved', by: uid, at: now }), enabled: false, by: uid, at: now };
    await admin.from('admin_audit_log').insert({ actor: uid, action: action === 'reference_reject' ? 'price.reference_reject' : 'price.reference_disable',
      record_table: 'products', record_id: p.id, detail: { sku: p.sku, price, removed_compare_at: live ? p.old_price_egp : null, note: evidence || null } });
    results.push({ id: p.id, sku: p.sku, ok: true });
  }
  await saveReview(admin, review, uid);
  revalidateStorefrontCatalog();
  revalidateStorefrontHomepage();
  return { ok: true, results };
}

