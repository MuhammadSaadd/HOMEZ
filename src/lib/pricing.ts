/**
 * Storefront price and stock rules shared by product cards, product pages, cart and offers.
 * Checkout never uses these for money: the server charges the database selling price only.
 */

/** A compare-at (original) price counts only when it is a real number strictly above a positive selling price. */
export function validCompareAt(price: number | null | undefined, compareAt: number | null | undefined): number | null {
  const p = Number(price);
  const c = Number(compareAt);
  if (!Number.isFinite(p) || !Number.isFinite(c) || p <= 0 || c <= 0) return null;
  return c > p ? c : null;
}

/** floor((compareAt - price) / compareAt * 100); 0 when there is no genuine comparison. */
export function discountPercentOf(price: number | null | undefined, compareAt: number | null | undefined): number {
  const c = validCompareAt(price, compareAt);
  if (c == null) return 0;
  return Math.floor(((c - Number(price)) / c) * 100);
}

export type StockState = 'in_stock' | 'last_one' | 'sold_out';

export function stockStateOf(stock: number | null | undefined): StockState {
  const n = Number(stock);
  if (!Number.isFinite(n) || n <= 0) return 'sold_out';
  return n === 1 ? 'last_one' : 'in_stock';
}

export function stockLabel(state: StockState, ar: boolean): string {
  if (state === 'sold_out') return ar ? 'نفدت الكمية' : 'Sold Out';
  if (state === 'last_one') return ar ? 'متبقي قطعة واحدة فقط' : 'Only 1 left in stock';
  return ar ? 'متوفر' : 'In Stock';
}

/** Shown instead of a price (and instead of any stock claim) for listed products that cannot be ordered yet. */
export function priceComingSoon(ar: boolean): string {
  return ar ? 'السعر قريبًا' : 'Price coming soon';
}

export function hasApprovedPrice(p: { price?: number; needsPrice?: boolean; priceStrategy?: string }): boolean {
  return p.needsPrice !== true
    && Number(p.price) > 0
    && !/^(contact|inquiry|pending)$/i.test(String(p.priceStrategy ?? '').trim());
}
