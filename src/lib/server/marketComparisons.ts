import { unstable_cache } from 'next/cache';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { STOREFRONT_CATALOG_TAG } from '@/lib/server/storefrontCacheInvalidation';
import { marketComparisonOf, type MarketReference } from '@/lib/pricing';

/**
 * Verified external retailer prices, one record per product (or per color, keyed by the color's id, for products
 * sold in colors), stored apart from homeX's own prices (store_settings key below; never old_price_egp). Only
 * owner-approved, enabled, fresh records reach customers.
 */
export const MARKET_KEY = 'market_comparisons';

export type MarketObservation = { retailer: string; url: string; price: number; observed_at: string; title?: string };
export type MarketItem = {
  sku: string;
  /** Selected reference: the highest verified comparable price. */
  retailer: string;
  url: string;
  price: number;
  observed_at: string;
  title?: string;
  match_status: 'verified';
  /** All verified observations for the product, kept for the audit. */
  observations: MarketObservation[];
  flags: string[];
  approval: 'pending' | 'approved' | 'rejected';
  enabled: boolean;
  decided_by?: string;
  decided_at?: string;
  note?: string;
};
export type MarketStore = { items: Record<string, MarketItem> };

type Admin = ReturnType<typeof getAdminServiceSupabase>;

export async function loadMarketStore(admin: Admin): Promise<MarketStore> {
  const { data } = await admin.from('store_settings').select('value').eq('key', MARKET_KEY).maybeSingle();
  const v = (data?.value ?? {}) as Partial<MarketStore>;
  return { items: v.items && typeof v.items === 'object' ? v.items : {} };
}

export async function saveMarketStore(admin: Admin, store: MarketStore, uid: string | null) {
  const { error } = await admin.from('store_settings')
    .upsert({ key: MARKET_KEY, value: store, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw new Error('Could not save market comparisons.');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public references keyed by product id (products without colors) or color id (products sold in colors). A record
 * still keyed by a product that is now sold in colors belongs to the color with the product's SKU (the listing was
 * checked for that model); each reference is valid only against the live price of what it is keyed by.
 */
async function readPublic(): Promise<Record<string, MarketReference>> {
  const admin = getAdminServiceSupabase();
  const store = await loadMarketStore(admin);
  const live = Object.entries(store.items).filter(([id, i]) => UUID_RE.test(id) && i.approval === 'approved' && i.enabled);
  if (!live.length) return {};
  const ids = live.map(([id]) => id);
  const [{ data: prods }, { data: vars }] = await Promise.all([
    admin.from('products').select('id,sku,price,has_variants,is_active,client_approved,deleted_at').in('id', ids),
    admin.from('product_variants')
      .select('id,product_id,sku,price,is_active,products!product_variants_product_id_fkey!inner(is_active,client_approved,deleted_at)')
      .or(`id.in.(${ids.join(',')}),product_id.in.(${ids.join(',')})`),
  ]);
  type Live = { key: string; price: number };
  const target = new Map<string, Live>(); // record id -> where it shows and the price it compares with
  const liveVar = (vars ?? []).filter((v) => {
    const p = v.products as unknown as { is_active: boolean; client_approved: boolean; deleted_at: string | null } | null;
    return v.is_active && p?.is_active && p.client_approved && !p.deleted_at;
  });
  for (const v of liveVar) if (ids.includes(v.id)) target.set(v.id, { key: v.id, price: Number(v.price) });
  for (const p of prods ?? []) {
    if (!p.is_active || !p.client_approved || p.deleted_at) continue;
    if (!p.has_variants) { target.set(p.id, { key: p.id, price: Number(p.price) }); continue; }
    const own = liveVar.find((v) => v.product_id === p.id && p.sku && v.sku?.toUpperCase() === p.sku.toUpperCase());
    if (own && !ids.includes(own.id)) target.set(p.id, { key: own.id, price: Number(own.price) });
  }
  const out: Record<string, MarketReference> = {};
  for (const [id, i] of live) {
    const t = target.get(id);
    const ref = { price: i.price, observedAt: i.observed_at };
    if (t && marketComparisonOf(t.price, ref)) out[t.key] = ref; // retailer + URL are never sent to the storefront
  }
  return out;
}

const cached = unstable_cache(readPublic, ['storefront-market-comparisons-v2'], { revalidate: 300, tags: [STOREFRONT_CATALOG_TAG] });

/** Approved comparisons that are still valid against the live selling price. Empty on any failure. */
export async function getPublicMarketReferences(): Promise<Record<string, MarketReference>> {
  try {
    return await cached();
  } catch {
    return {};
  }
}
