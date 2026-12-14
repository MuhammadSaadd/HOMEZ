import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { MIN_MARKET_SAVING_PERCENT, marketComparisonOf, marketRetailerOf } from '@/lib/pricing';
import { loadMarketStore, MARKET_KEY, type MarketItem } from '@/lib/server/marketComparisons';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

export const dynamic = 'force-dynamic';

/**
 * Static Price Comparisons (owner-only: the admin middleware gives moderators no access to this path).
 * Saved comparisons are fixed market snapshots with their true observation date. Nothing here researches retailers,
 * and nothing changes homeX selling prices; the owner enables, disables, edits or deletes snapshots manually.
 */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const admin = getAdminServiceSupabase();
  const productId = request.nextUrl.searchParams.get('product');
  if (productId) {
    if (!UUID_RE.test(productId)) return NextResponse.json({ ok: false, error: 'Invalid product' }, { status: 400 });
    const { data: obs } = await admin.from('price_research_observations').select('source,url,title,price,available,observed_at,status,reasons,method')
      .eq('product_id', productId).order('observed_at', { ascending: false }).limit(80);
    return NextResponse.json({ ok: true, observations: obs ?? [] });
  }
  const [{ data: prods }, { data: items }, store] = await Promise.all([
    admin.from('products').select('id,sku,brand,model,name_en,name_ar,price,image').eq('is_active', true).eq('client_approved', true).is('deleted_at', null).order('brand'),
    admin.from('price_research_items').select('product_id,status,reason,evidence_count'),
    loadMarketStore(admin),
  ]);
  const byItem = new Map((items ?? []).map((i) => [i.product_id, i]));
  const rows = (prods ?? []).map((p) => {
    const m = store.items[p.id];
    const price = Number(p.price);
    const saved = !!m && (m.approval === 'approved' || m.approval === 'pending');
    const draft = !!m && m.approval === 'pending';
    // Eligible for public display = homeX cheaper by at least the policy minimum (same rule the storefront applies).
    const valid = saved && !draft && !!marketComparisonOf(price, { price: m.price, observedAt: m.observed_at });
    const it = byItem.get(p.id);
    return {
      id: p.id, sku: p.sku, brand: p.brand, model: p.model, name_en: p.name_en, name_ar: p.name_ar, image: p.image, price,
      comparison: saved ? {
        retailer: m.retailer, url: m.url, price: m.price, observed_at: m.observed_at, enabled: m.enabled, valid, draft, note: m.note ?? '', decided_by: m.decided_by ?? '',
        savings_egp: Math.round(m.price) - Math.round(price), savings_pct: Math.floor(((Math.round(m.price) - Math.round(price)) / Math.round(m.price)) * 100),
      } : null,
      live: valid && m.enabled,
      research: it ? { status: it.status, reason: it.reason ?? '', evidence_count: it.evidence_count ?? 0 } : null,
    };
  });
  return NextResponse.json({
    ok: true, rows,
    overview: {
      published: rows.length, saved: rows.filter((r) => r.comparison).length, live: rows.filter((r) => r.live).length,
      disabled: rows.filter((r) => r.comparison && !r.comparison.enabled).length, without: rows.filter((r) => !r.comparison).length,
    },
  });
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? '');
  const admin = getAdminServiceSupabase();
  const audit = (detail: Record<string, unknown>) => admin.from('admin_audit_log').insert({ actor: uid, action: `static_comparison.${action}`, record_table: 'store_settings', record_id: null, detail });

  // Read-modify-write of the comparison store with optimistic concurrency (no lost updates between two tabs).
  async function mutate(fn: (items: Record<string, MarketItem>, prices: Map<string, number>) => Record<string, unknown>) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: row } = await admin.from('store_settings').select('value,updated_at').eq('key', MARKET_KEY).maybeSingle();
      const store = { items: {}, ...((row?.value as { items?: Record<string, MarketItem> }) ?? {}) } as { items: Record<string, MarketItem> };
      const [{ data: prods }, { data: colors }] = await Promise.all([
        admin.from('products').select('id,price'),
        admin.from('product_variants').select('id,price').eq('is_active', true),
      ]);
      // Records are keyed by product id, or by color id for products sold in colors (checked against that color's price).
      const prices = new Map([...(prods ?? []), ...(colors ?? [])].map((p) => [p.id, Number(p.price)]));
      const result = fn(store.items, prices);
      const now = new Date().toISOString();
      if (!row) {
        const { error } = await admin.from('store_settings').insert({ key: MARKET_KEY, value: store, updated_by: uid, updated_at: now });
        if (error) throw new Error('Could not save.');
        return result;
      }
      const { data: upd } = await admin.from('store_settings').update({ value: store, updated_by: uid, updated_at: now }).eq('key', MARKET_KEY).eq('updated_at', row.updated_at).select('key');
      if (upd?.length) return result;
    }
    throw new Error('Comparisons were changed elsewhere; reload and try again.');
  }

  try {
    if (action === 'set_enabled') {
      const enabled = body.enabled === true;
      const all = body.all === true;
      const ids = Array.isArray(body.ids) ? body.ids.map(String).filter((x) => UUID_RE.test(x)) : [];
      if (!all && !ids.length) throw new Error('Select at least one product.');
      const r = await mutate((items, prices) => {
        let changed = 0; let skipped = 0;
        for (const [id, m] of Object.entries(items)) {
          if (!all && !ids.includes(id)) continue;
          if (m.approval !== 'approved') { skipped++; continue; }
          // A snapshot can only be shown when homeX is genuinely cheaper than the saved reference.
          if (enabled && !marketComparisonOf(prices.get(id), { price: m.price, observedAt: m.observed_at })) { skipped++; continue; }
          if (m.enabled !== enabled) { items[id] = { ...m, enabled }; changed++; }
        }
        return { changed, skipped };
      });
      await audit({ enabled, all, ids: all ? 'all' : ids, ...r });
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, ...r });
    }
    if (action === 'save_reference') {
      // Two modes: a complete, evidenced reference (published when eligible) or a hidden draft (never shown).
      const draft = body.draft === true;
      const id = String(body.id ?? '');
      const url = String(body.url ?? '').trim();
      const price = Math.round(Number(String(body.price ?? '').replace(/,/g, '')));
      const date = String(body.observed_date ?? '').trim();
      const note = String(body.note ?? '').trim().slice(0, 300);
      const today = new Date().toISOString().slice(0, 10);
      const retailer = url ? marketRetailerOf(url) : null;
      const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && date >= '2026-01-01';
      if (!UUID_RE.test(id)) throw new Error('Invalid product.');
      if (!(price > 0)) throw new Error('Enter the retailer’s actual cash selling price (not a crossed-out price).');
      if (url && !retailer) throw new Error('Use an https product link from an allowed Egyptian retailer.');
      if (date && !dateOk) throw new Error('Enter the real date you saw this price (not in the future).');
      if (!draft) {
        if (!retailer) throw new Error('A source URL from an allowed Egyptian retailer is required to publish (or save as a hidden draft).');
        if (!dateOk) throw new Error('The observation date is required to publish (or save as a hidden draft).');
        if (body.confirm !== true) throw new Error('Confirm the listing is the exact model and variant, new, and that the price is its current cash price.');
      }
      const { data: p } = await admin.from('products').select('sku,brand,model,price,has_variants').eq('id', id).single();
      if (!p) throw new Error('Product not found.');
      // Colors can differ in price, so each color is compared with its own listing (Admin → Offers & Pricing, per color).
      if (p.has_variants) throw new Error('This product is sold in colors: add the market comparison on each color in Offers & Pricing.');
      const eligible = !!marketComparisonOf(Number(p.price), { price, observedAt: new Date().toISOString() });
      const observed_at = dateOk ? `${date}T12:00:00.000Z` : new Date().toISOString();
      const publish = !draft && eligible && body.enabled !== false;
      const before = await mutate((items) => {
        const prev = items[id];
        items[id] = {
          sku: p.sku, retailer: retailer ?? (prev?.retailer || 'unknown'), url: url.slice(0, 1000) || prev?.url || '', price, observed_at, title: `${p.brand} ${p.model} (owner-entered)`, match_status: 'verified',
          observations: [...(prev?.observations ?? []).slice(0, 10), ...(retailer ? [{ retailer, url: url.slice(0, 1000), price, observed_at, title: 'owner-entered' }] : [])],
          flags: draft ? ['draft'] : [], approval: draft ? 'pending' : 'approved', enabled: publish, decided_by: uid, decided_at: new Date().toISOString(),
          note: draft ? `draft (not published)${note ? ` — ${note}` : ''}` : (eligible ? (note || 'owner-verified static snapshot') : `saved hidden: saving below ${MIN_MARKET_SAVING_PERCENT}% minimum${note ? ` — ${note}` : ''}`),
        };
        return { previous: prev ? { retailer: prev.retailer, url: prev.url, price: prev.price, observed_at: prev.observed_at, enabled: prev.enabled, approval: prev.approval } : null };
      });
      if (retailer && dateOk) {
        await admin.from('price_research_observations').upsert({ product_id: id, source: retailer, url: url.slice(0, 1000), title: `${p.brand} ${p.model} (owner-entered)${note ? ` — ${note}` : ''}`.slice(0, 600),
          brand: p.brand, model: p.model, price, available: true, observed_at, observed_day: date, status: 'verified', reasons: [], method: 'owner_manual' }, { onConflict: 'product_id,url,observed_day' });
      }
      await audit({ product_id: id, sku: p.sku, retailer, url, price, observed_date: date || null, note, draft, published: publish, ...before });
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, published: publish, draft, eligible });
    }
    if (action === 'delete_reference') {
      const id = String(body.id ?? '');
      if (!UUID_RE.test(id)) throw new Error('Invalid product.');
      const r = await mutate((items) => { const prev = items[id]; delete items[id]; return { deleted: prev ?? null }; });
      await audit({ product_id: id, ...r });
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Failed.' }, { status: 400 });
  }
}
