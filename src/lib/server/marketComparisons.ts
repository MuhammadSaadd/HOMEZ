import { unstable_cache } from 'next/cache';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { STOREFRONT_CATALOG_TAG } from '@/lib/server/storefrontCacheInvalidation';
import { marketComparisonOf, type MarketReference } from '@/lib/pricing';

/**
 * Verified external retailer prices, one record per product, stored apart from homeX's own prices
 * (store_settings key below; never old_price_egp). Only owner-approved, enabled, fresh records reach customers.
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

async function readPublic(): Promise<Record<string, MarketReference>> {
  const admin = getAdminServiceSupabase();
  const store = await loadMarketStore(admin);
  const live = Object.entries(store.items).filter(([, i]) => i.approval === 'approved' && i.enabled);
  if (!live.length) return {};
  const { data } = await admin.from('products').select('id,price,is_active,client_approved,deleted_at').in('id', live.map(([id]) => id));
  const price = new Map((data ?? []).filter((p) => p.is_active && p.client_approved && !p.deleted_at).map((p) => [p.id, Number(p.price)]));
  const out: Record<string, MarketReference> = {};
  for (const [id, i] of live) {
    const ref = { price: i.price, observedAt: i.observed_at };
    if (marketComparisonOf(price.get(id), ref)) out[id] = ref; // retailer + URL are never sent to the storefront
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
