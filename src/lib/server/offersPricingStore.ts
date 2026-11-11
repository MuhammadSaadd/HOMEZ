import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { MARKET_KEY, type MarketItem } from '@/lib/server/marketComparisons';
import { buildRow, type PlannedRow, type PricingRow } from '@/lib/offersPricing';
import { revalidateStorefrontCatalog, revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';

type Admin = ReturnType<typeof getAdminServiceSupabase>;
const REVIEW_KEY = 'regular_price_review';

type ReviewItem = { status: 'approved' | 'rejected'; regular?: number; established_since?: string; evidence?: string; enabled?: boolean; note?: string; by: string; at: string };
type Setting<T> = { items: Record<string, T>; updated_at: string | null };

async function loadSetting<T>(admin: Admin, key: string): Promise<Setting<T>> {
  const { data, error } = await admin.from('store_settings').select('value,updated_at').eq('key', key).maybeSingle();
  if (error) throw new Error('Could not load pricing settings.');
  const v = (data?.value ?? {}) as { items?: Record<string, T> };
  return { items: v.items && typeof v.items === 'object' ? { ...v.items } : {}, updated_at: data?.updated_at ?? null };
}

async function saveSetting<T>(admin: Admin, key: string, s: Setting<T>, uid: string) {
  const now = new Date().toISOString();
  if (s.updated_at === null) {
    const { error } = await admin.from('store_settings').insert({ key, value: { items: s.items }, updated_by: uid, updated_at: now });
    if (error) throw new Error('Pricing settings were changed elsewhere; reload and try again.');
    return;
  }
  const { data } = await admin.from('store_settings').update({ value: { items: s.items }, updated_by: uid, updated_at: now })
    .eq('key', key).eq('updated_at', s.updated_at).select('key');
  if (!data?.length) throw new Error('Pricing settings were changed elsewhere; reload and try again.');
}

/** All non-deleted products with their unified offer state (owner view; retailer + URL included). */
export async function loadPricingRows(admin: Admin): Promise<PricingRow[]> {
  const [{ data: prods, error }, market, review] = await Promise.all([
    admin.from('products').select('id,sku,brand,model,name_en,price,old_price_egp,is_active,client_approved').is('deleted_at', null).order('brand').order('model'),
    loadSetting<MarketItem>(admin, MARKET_KEY),
    loadSetting<ReviewItem>(admin, REVIEW_KEY),
  ]);
  if (error) throw new Error('Could not load products.');
  return (prods ?? []).map((p) => {
    const m = market.items[p.id];
    const r = review.items[p.id];
    const price = Number(p.price) > 0 ? Number(p.price) : null;
    const compare = Number(p.old_price_egp) > 0 ? Number(p.old_price_egp) : null;
    return buildRow({
      id: p.id, sku: p.sku ?? '', brand: p.brand ?? '', model: p.model ?? '', name: p.name_en ?? '', published: !!(p.is_active && p.client_approved),
      price, compare_at: compare,
      market: m && m.approval !== 'rejected' ? {
        price: Math.round(Number(m.price)), retailer: m.retailer ?? '', url: m.url ?? '', observed_date: String(m.observed_at ?? '').slice(0, 10),
        enabled: !!m.enabled, approval: m.approval,
      } : null,
      discount: r && r.status === 'approved' && Number(r.regular) > 0
        ? { regular: Number(r.regular), since: r.established_since ?? '', evidence: r.evidence ?? '', enabled: r.enabled === true && compare !== null }
        : compare !== null ? { regular: compare, since: '', evidence: '', enabled: true } : null,
    });
  });
}

export type ApplyResult = { id: string; sku: string; row?: number; ok: boolean; error?: string; changes?: number };

/**
 * Applies validated rows. Per product: conditional price/compare-at write (fails if changed meanwhile), then the
 * two settings stores are saved once with optimistic concurrency; if that fails, the product writes are reverted.
 * Never touches stock, images, identity, publication status or orders.
 */
export async function applyPlan(admin: Admin, planned: PlannedRow[], current: PricingRow[], uid: string, source: 'editor' | 'excel'): Promise<ApplyResult[]> {
  const byId = new Map(current.map((r) => [r.id, r]));
  const results: ApplyResult[] = [];
  const done: { cur: PricingRow; plan: PlannedRow }[] = [];
  const reverts: { id: string; price: number | null; old: number | null; newPrice: number | null; newOld: number | null }[] = [];

  for (const plan of planned) {
    const cur = byId.get(plan.id);
    if (!cur || !plan.next) { results.push({ id: plan.id, sku: plan.sku, row: plan.row, ok: false, error: 'Unknown product.' }); continue; }
    if (plan.errors.length) { results.push({ id: plan.id, sku: plan.sku, row: plan.row, ok: false, error: plan.errors.join(' ') }); continue; }
    if (!plan.changes.length) continue;
    const { price, discount } = plan.next;
    const newOld = discount?.enabled ? discount.regular : null;
    if (price !== cur.price || newOld !== cur.compare_at) {
      const patch: Record<string, unknown> = { old_price_egp: newOld, is_on_sale: newOld !== null };
      if (price !== cur.price) patch.price = price;
      let q = admin.from('products').update(patch).eq('id', cur.id);
      q = cur.price === null ? q.is('price', null) : q.eq('price', cur.price);
      q = cur.compare_at === null ? q.is('old_price_egp', null) : q.eq('old_price_egp', cur.compare_at);
      const { data, error } = await q.select('id');
      if (error || !data?.length) { results.push({ id: cur.id, sku: cur.sku, row: plan.row, ok: false, error: error ? 'Database rejected the price (check that the previous price is above the selling price).' : 'Changed elsewhere; reload.' }); continue; }
      reverts.push({ id: cur.id, price: cur.price, old: cur.compare_at, newPrice: price, newOld });
    }
    done.push({ cur, plan });
  }

  if (done.length) {
    try {
      const market = await loadSetting<MarketItem>(admin, MARKET_KEY);
      const review = await loadSetting<ReviewItem>(admin, REVIEW_KEY);
      const now = new Date().toISOString();
      let marketTouched = false; let reviewTouched = false;
      for (const { cur, plan } of done) {
        const m = plan.next!.market;
        if (JSON.stringify(m) !== JSON.stringify(cur.market)) {
          marketTouched = true;
          const prev = market.items[cur.id];
          if (!m) delete market.items[cur.id];
          else {
            const observed_at = `${m.observed_date}T12:00:00.000Z`;
            const evidenceChanged = !prev || prev.url !== m.url || Math.round(Number(prev.price)) !== m.price || String(prev.observed_at).slice(0, 10) !== m.observed_date;
            market.items[cur.id] = {
              ...(prev ?? { title: `${cur.brand} ${cur.model} (owner-entered)`, match_status: 'verified', observations: [], flags: [] }),
              sku: cur.sku, retailer: m.retailer, url: m.url, price: m.price, observed_at,
              observations: evidenceChanged ? [...(prev?.observations ?? []).slice(-10), { retailer: m.retailer, url: m.url, price: m.price, observed_at, title: `owner-entered (${source})` }] : (prev?.observations ?? []),
              flags: (prev?.flags ?? []).filter((f) => f !== 'draft' || !m.enabled),
              approval: m.approval === 'pending' && !m.enabled ? 'pending' : 'approved',
              enabled: m.enabled, decided_by: uid, decided_at: now,
              note: prev?.note && !evidenceChanged ? prev.note : `owner-verified static snapshot (${source})`,
            } as MarketItem;
          }
        }
        const d = plan.next!.discount;
        if (JSON.stringify(d) !== JSON.stringify(cur.discount)) {
          reviewTouched = true;
          review.items[cur.id] = d
            ? { status: 'approved', regular: d.regular, established_since: d.since, evidence: d.evidence, enabled: d.enabled, by: uid, at: now }
            : { status: 'rejected', note: `previous price cleared (${source})`, by: uid, at: now };
        }
      }
      if (marketTouched) await saveSetting(admin, MARKET_KEY, market, uid);
      if (reviewTouched) await saveSetting(admin, REVIEW_KEY, review, uid);
    } catch (err) {
      for (const r of reverts) {
        await admin.from('products').update({ ...(r.newPrice !== r.price ? { price: r.price } : {}), old_price_egp: r.old, is_on_sale: r.old !== null }).eq('id', r.id);
      }
      for (const { cur, plan } of done) results.push({ id: cur.id, sku: cur.sku, row: plan.row, ok: false, error: err instanceof Error ? err.message : 'Save failed.' });
      return results;
    }
    for (const { cur, plan } of done) {
      await admin.from('admin_audit_log').insert({ actor: uid, action: `pricing.${source}_update`, record_table: 'products', record_id: cur.id, detail: { sku: cur.sku, changes: plan.changes } });
      results.push({ id: cur.id, sku: cur.sku, row: plan.row, ok: true, changes: plan.changes.length });
    }
    // Market evidence history (same table the previous editor used).
    const obs = done.map(({ cur, plan }) => ({ cur, m: plan.next!.market })).filter(({ cur, m }) => m && (m.url !== cur.market?.url || m.price !== cur.market?.price || m.observed_date !== cur.market?.observed_date));
    if (obs.length) {
      await admin.from('price_research_observations').upsert(obs.map(({ cur, m }) => ({
        product_id: cur.id, source: m!.retailer, url: m!.url.slice(0, 1000), title: `${cur.brand} ${cur.model} (owner-entered, ${source})`.slice(0, 600),
        brand: cur.brand, model: cur.model, price: m!.price, available: true, observed_at: `${m!.observed_date}T12:00:00.000Z`, observed_day: m!.observed_date,
        status: 'verified', reasons: [], method: 'owner_manual',
      })), { onConflict: 'product_id,url,observed_day' });
    }
    revalidateStorefrontCatalog();
    revalidateStorefrontHomepage();
  }
  return results;
}
