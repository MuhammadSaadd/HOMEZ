import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { MARKET_KEY, type MarketItem } from '@/lib/server/marketComparisons';
import { buildColorRow, buildRow, colorSubject, type ColorPriceRow, type PlannedRow, type PricingRow } from '@/lib/offersPricing';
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

function marketOf(m: MarketItem | undefined): PricingRow['market'] {
  return m && m.approval !== 'rejected' ? {
    price: Math.round(Number(m.price)), retailer: m.retailer ?? '', url: m.url ?? '', observed_date: String(m.observed_at ?? '').slice(0, 10),
    enabled: !!m.enabled, approval: m.approval,
  } : null;
}
function discountOf(r: ReviewItem | undefined, compare: number | null): PricingRow['discount'] {
  return r && r.status === 'approved' && Number(r.regular) > 0
    ? { regular: Number(r.regular), since: r.established_since ?? '', evidence: r.evidence ?? '', enabled: r.enabled === true && compare !== null }
    : compare !== null ? { regular: compare, since: '', evidence: '', enabled: true } : null;
}

/** All non-deleted products with their unified offer state (owner view; retailer + URL included). */
export async function loadPricingRows(admin: Admin): Promise<PricingRow[]> {
  const [{ data: prods, error }, market, review, colorsByProduct] = await Promise.all([
    admin.from('products').select('id,sku,brand,model,name_en,price,old_price_egp,is_active,client_approved,has_variants').is('deleted_at', null).order('brand').order('model'),
    loadSetting<MarketItem>(admin, MARKET_KEY),
    loadSetting<ReviewItem>(admin, REVIEW_KEY),
    loadColorRows(admin),
  ]);
  if (error) throw new Error('Could not load products.');
  return (prods ?? []).map((p) => {
    const colors = p.has_variants
      ? colorsByProduct.get(p.id)?.map((c) => buildColorRow({ ...c, market: marketOf(market.items[c.variant_id]), discount: discountOf(review.items[c.variant_id], c.compare_at) }))
      : undefined;
    const m = market.items[p.id];
    const r = review.items[p.id];
    const price = Number(p.price) > 0 ? Number(p.price) : null;
    const compare = Number(p.old_price_egp) > 0 ? Number(p.old_price_egp) : null;
    return buildRow({
      id: p.id, sku: p.sku ?? '', brand: p.brand ?? '', model: p.model ?? '', name: p.name_en ?? '', published: !!(p.is_active && p.client_approved),
      price, compare_at: compare,
      ...(colors?.length ? { colors } : {}),
      market: marketOf(m),
      discount: discountOf(r, compare),
    });
  });
}

type ColorBase = Pick<ColorPriceRow, 'variant_id' | 'color' | 'sku' | 'price' | 'compare_at'>;

/** Active colors per product (sorted as on the product page), with each color's own "was" price. */
async function loadColorRows(admin: Admin): Promise<Map<string, ColorBase[]>> {
  const out = new Map<string, ColorBase[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from('product_variants')
      .select('id,product_id,color,variant_name,sku,price,old_price_egp,sort_order')
      .eq('is_active', true).order('product_id').order('sort_order').order('created_at').range(from, from + 999);
    if (error) throw new Error('Could not load product colors.');
    for (const v of data ?? []) {
      const price = Number(v.price) > 0 ? Number(v.price) : null;
      const compare = Number(v.old_price_egp) > 0 ? Number(v.old_price_egp) : null;
      const list = out.get(v.product_id) ?? [];
      list.push({ variant_id: v.id, color: v.color || v.variant_name || '', sku: v.sku ?? '', price, compare_at: compare });
      out.set(v.product_id, list);
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

export type ApplyResult = { id: string; sku: string; row?: number; ok: boolean; error?: string; changes?: number };

/** What a planned row writes: a product (no colors) or one color of a product sold in colors. */
type Target = { key: string; table: 'products' | 'product_variants'; productId: string; cur: PricingRow; plan: PlannedRow };

/**
 * Applies validated rows. Per row: conditional price + "was" price write on the product or color (fails if changed
 * meanwhile), then the two settings stores are saved once with optimistic concurrency (keyed by product id, or by
 * color id for a color); if that fails, the row writes are reverted. Never touches stock, images, identity,
 * publication status or orders.
 */
export async function applyPlan(admin: Admin, planned: PlannedRow[], current: PricingRow[], uid: string, source: 'editor' | 'excel'): Promise<ApplyResult[]> {
  const byId = new Map(current.map((r) => [r.id, r]));
  const results: ApplyResult[] = [];
  const done: Target[] = [];
  const reverts: { t: Target; price: number | null; old: number | null; newPrice: number | null }[] = [];

  for (const plan of planned) {
    const base = { id: plan.id, sku: plan.sku, row: plan.row };
    const product = byId.get(plan.id);
    const color = plan.variant_id ? product?.colors?.find((x) => x.variant_id === plan.variant_id) : undefined;
    if (!product || !plan.next || (plan.variant_id && !color)) { results.push({ ...base, ok: false, error: plan.errors.join(' ') || 'Unknown product.' }); continue; }
    if (plan.errors.length) { results.push({ ...base, ok: false, error: plan.errors.join(' ') }); continue; }
    if (!plan.changes.length) continue;
    const t: Target = color
      ? { key: color.variant_id, table: 'product_variants', productId: product.id, cur: colorSubject(product, color), plan }
      : { key: product.id, table: 'products', productId: product.id, cur: product, plan };
    const { price, discount } = plan.next;
    const newOld = discount?.enabled ? discount.regular : null;
    if (price !== t.cur.price || newOld !== t.cur.compare_at) {
      const patch: Record<string, unknown> = { old_price_egp: newOld };
      if (t.table === 'products') patch.is_on_sale = newOld !== null;
      if (price !== t.cur.price) patch.price = price;
      let q = admin.from(t.table).update(patch).eq('id', t.key);
      if (t.table === 'product_variants') q = q.eq('product_id', product.id).eq('is_active', true);
      // A product sold in colors has a derived price (cheapest color): no price condition there; the database
      // still enforces previous price > selling price.
      if (!(t.table === 'products' && product.colors?.length)) {
        q = t.cur.price === null ? (t.table === 'products' ? q.is('price', null) : q.or('price.is.null,price.lte.0')) : q.eq('price', t.cur.price);
      }
      q = t.cur.compare_at === null ? q.is('old_price_egp', null) : q.eq('old_price_egp', t.cur.compare_at);
      const { data, error } = await q.select('id');
      if (error || !data?.length) {
        results.push({ ...base, ok: false, error: error ? 'Database rejected the price (check that the previous price is above the selling price).' : 'Changed elsewhere; reload.' });
        continue;
      }
      reverts.push({ t, price: t.cur.price, old: t.cur.compare_at, newPrice: price });
    }
    done.push(t);
  }

  const rowsWritten = reverts.length > 0;
  if (done.length) {
    try {
      const market = await loadSetting<MarketItem>(admin, MARKET_KEY);
      const review = await loadSetting<ReviewItem>(admin, REVIEW_KEY);
      const now = new Date().toISOString();
      let marketTouched = false; let reviewTouched = false;
      for (const { key, cur, plan } of done) {
        const m = plan.next!.market;
        if (JSON.stringify(m) !== JSON.stringify(cur.market)) {
          marketTouched = true;
          const prev = market.items[key];
          if (!m) delete market.items[key];
          else {
            const observed_at = `${m.observed_date}T12:00:00.000Z`;
            const evidenceChanged = !prev || prev.url !== m.url || Math.round(Number(prev.price)) !== m.price || String(prev.observed_at).slice(0, 10) !== m.observed_date;
            market.items[key] = {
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
          review.items[key] = d
            ? { status: 'approved', regular: d.regular, established_since: d.since, evidence: d.evidence, enabled: d.enabled, by: uid, at: now }
            : { status: 'rejected', note: `previous price cleared (${source})`, by: uid, at: now };
        }
      }
      if (marketTouched) await saveSetting(admin, MARKET_KEY, market, uid);
      if (reviewTouched) await saveSetting(admin, REVIEW_KEY, review, uid);
    } catch (err) {
      for (const r of reverts) {
        const patch: Record<string, unknown> = { ...(r.newPrice !== r.price ? { price: r.price } : {}), old_price_egp: r.old };
        if (r.t.table === 'products') patch.is_on_sale = r.old !== null;
        await admin.from(r.t.table).update(patch).eq('id', r.t.key);
      }
      for (const { cur, plan } of done) results.push({ id: plan.id, sku: cur.sku, row: plan.row, ok: false, error: err instanceof Error ? err.message : 'Save failed.' });
      if (rowsWritten) { revalidateStorefrontCatalog(); revalidateStorefrontHomepage(); }
      return results;
    }
    for (const { key, table, productId, cur, plan } of done) {
      await admin.from('admin_audit_log').insert({
        actor: uid, action: `pricing.${source}_update`, record_table: table, record_id: key,
        detail: { ...(table === 'product_variants' ? { product_id: productId } : {}), sku: cur.sku, changes: plan.changes },
      });
      results.push({ id: plan.id, sku: cur.sku, row: plan.row, ok: true, changes: plan.changes.length });
    }
    // Market evidence history (same table the previous editor used).
    const obs = done.map((t) => ({ t, m: t.plan.next!.market })).filter(({ t, m }) => m && (m.url !== t.cur.market?.url || m.price !== t.cur.market?.price || m.observed_date !== t.cur.market?.observed_date));
    if (obs.length) {
      await admin.from('price_research_observations').upsert(obs.map(({ t, m }) => ({
        product_id: t.productId, source: m!.retailer, url: m!.url.slice(0, 1000), title: `${t.cur.brand} ${t.cur.model} (owner-entered, ${source})`.slice(0, 600),
        brand: t.cur.brand, model: t.cur.model, price: m!.price, available: true, observed_at: `${m!.observed_date}T12:00:00.000Z`, observed_day: m!.observed_date,
        status: 'verified', reasons: [], method: 'owner_manual',
      })), { onConflict: 'product_id,url,observed_day' });
    }
  }
  if (done.length) {
    revalidateStorefrontCatalog();
    revalidateStorefrontHomepage();
  }
  return results;
}
