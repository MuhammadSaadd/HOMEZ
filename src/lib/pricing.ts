/**
 * Storefront price and stock rules shared by product cards, product pages, cart and offers.
 * Checkout never uses these for money: the server charges the database selling price only.
 */

/** A compare-at (original) price counts only when it is a real number strictly above a positive selling price. */
export function validCompareAt(price: number | null | undefined, compareAt: number | null | undefined): number | null {
  const p = Number(price);
  const c = Number(compareAt);
  if (!Number.isFinite(p) || !Number.isFinite(c) || p <= 0 || c <= 0) return null;
  // Owner policy: a saving is only shown to customers when it is at least 5% (same minimum as market comparisons).
  return c > p && ((c - p) / c) * 100 >= MIN_DISPLAY_SAVING_PERCENT ? c : null;
}

/** Minimum customer-facing saving for any struck-through price (homeX discount or market comparison). */
export const MIN_DISPLAY_SAVING_PERCENT = 5;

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

/* ------------------------------------------------------------------------------------------------
 * Regular-price proposals (owner policy, Nov 2026). A proposal is only a calculation: it never becomes a
 * displayed "regular"/"was" price until the owner approves it as a genuinely established price.
 * ---------------------------------------------------------------------------------------------- */

export const MAX_REFERENCE_DISCOUNT_PERCENT = 30;
const TARGET_PERCENTS = [10, 15, 20, 25] as const;

export type RegularPriceTier = { tier: 1 | 2 | 3; minIncrease: number; maxIncrease: number; from: number; to: number; step: number };

/** Below 1,000 → +50–250; 1,000–15,000 (inclusive) → +150–550; above 15,000 → +500–1,500. */
export function regularPriceTier(price: number): RegularPriceTier {
  if (price < 1000) return { tier: 1, minIncrease: 50, maxIncrease: 250, from: 0, to: 1000, step: 10 };
  if (price <= 15000) return { tier: 2, minIncrease: 150, maxIncrease: 550, from: 1000, to: 15000, step: 50 };
  return { tier: 3, minIncrease: 500, maxIncrease: 1500, from: 15000, to: 70000, step: 100 };
}

export type RegularPriceProposal =
  | { ok: true; price: number; regular: number; increase: number; percent: number; tier: 1 | 2 | 3; rule: string }
  | { ok: false; price: number; tier: 1 | 2 | 3; reason: string };

function skuBit(sku: string): number {
  let h = 0;
  for (let i = 0; i < sku.length; i += 1) h = (h * 31 + sku.charCodeAt(i)) >>> 0;
  return h & 1;
}

/** Exact share of the regular price, one decimal: (regular - price) / regular * 100. */
export function referencePercent(price: number, regular: number): number {
  return Math.round(((regular - price) / regular) * 1000) / 10;
}

/**
 * Deterministic proposal for one product (same price + SKU → same answer on every run).
 * 1. Interpolate a base increase inside the tier range by where the price sits in the tier (cheaper → smaller).
 * 2. If a 10/15/20/25% difference fits the EGP range, use the one closest to that base.
 * 3. Round the regular price to a tidy step (10 / 50 / 100 EGP), staying inside the EGP range.
 * 4. Never above a 30% difference; if even the minimum increase breaks 30%, the product is excluded.
 */
export function proposeRegularPrice(priceInput: number, sku: string): RegularPriceProposal {
  const price = Math.round(Number(priceInput));
  const t = regularPriceTier(price);
  if (!(price > 0)) return { ok: false, price, tier: t.tier, reason: 'no selling price' };
  const maxRegular = Math.floor(price / (1 - MAX_REFERENCE_DISCOUNT_PERCENT / 100));
  if (price + t.minIncrease > maxRegular) {
    return { ok: false, price, tier: t.tier, reason: `minimum increase of ${t.minIncrease} EGP would exceed a ${MAX_REFERENCE_DISCOUNT_PERCENT}% difference` };
  }
  const frac = Math.min(1, Math.max(0, (price - t.from) / (t.to - t.from)));
  const base = t.minIncrease + (t.maxIncrease - t.minIncrease) * frac;
  const fits = TARGET_PERCENTS
    .map((pct) => ({ pct, inc: (price * pct) / (100 - pct) }))
    .filter((c) => c.inc >= t.minIncrease && c.inc <= t.maxIncrease);
  const pick = fits.sort((a, b) => Math.abs(a.inc - base) - Math.abs(b.inc - base))[0];
  const wanted = price + (pick ? pick.inc : base);
  const lo = price + t.minIncrease;
  const hi = Math.min(price + t.maxIncrease, maxRegular);
  const down = Math.floor(wanted / t.step) * t.step;
  const up = Math.ceil(wanted / t.step) * t.step;
  const inRange = [down, up].filter((v) => v >= lo && v <= hi);
  let regular: number;
  if (inRange.length === 2 && down !== up) {
    const dd = wanted - down;
    const du = up - wanted;
    regular = dd < du ? down : du < dd ? up : (skuBit(sku) ? up : down);
  } else if (inRange.length) regular = inRange[0];
  else regular = Math.round(Math.min(hi, Math.max(lo, wanted)));
  const rule = pick ? `~${pick.pct}% target within tier ${t.tier}, rounded to ${t.step}` : `tier ${t.tier} scaled increase (no 10–25% target fits), rounded to ${t.step}`;
  return { ok: true, price, regular, increase: regular - price, percent: referencePercent(price, regular), tier: t.tier, rule };
}

/** Visible label for a struck-through comparison price (offers and approved regular-price references). */
export function referencePriceLabel(ar: boolean): string {
  return ar ? 'السعر المعتاد' : 'Regular price';
}

/** Actual EGP difference between an approved comparison price and the selling price (0 when none). */
export function savingOf(price: number | null | undefined, compareAt: number | null | undefined): number {
  const c = validCompareAt(price, compareAt);
  return c == null ? 0 : Math.round(c - Number(price));
}

/* ------------------------------------------------------------------------------------------------
 * External market comparisons (a verified retailer's current price). Kept separate from homeX's own
 * compare-at/offer prices: never a former homeX price, never written to old_price_egp or structured data.
 * ---------------------------------------------------------------------------------------------- */

export const MARKET_RETAILERS = {
  '2b.com.eg': '2B Egypt',
  'btech.com': 'B.TECH',
  'amazon.eg': 'Amazon.eg',
  'noon.com': 'Noon Egypt',
  'cairosales.com': 'Cairo Sales',
  'vgrofficial-eg.com': 'VGR Official Egypt',
  'martegypt.com': 'Mart Egypt',
  'elalfyeg.com': 'El Alfy',
  'fictioneg.com': 'Fiction',
  'elogailonlineshop.com': 'Elogail',
  'arzumegypt.com': 'Arzum Egypt',
  'rayashop.com': 'Raya Shop',
  'raneen.com': 'Raneen',
  'sharafdg.com': 'Sharaf DG',
  'jumia.com.eg': 'Jumia Egypt',
  'dream2000.com': 'Dream 2000',
  'elarabygroup.com': 'ELARABY',
  'carrefouregypt.com': 'Carrefour Egypt',
  'elshennawy.com': 'Elshennawy Stores',
  'kimostore.net': 'Kimo Store',
  'coffeetix.com': 'Coffeetix',
  'eastasiaeg.com': 'East Asia',
  'electronichouseegypt.com': 'Electronic House',
  'miamicenters.com': 'Miami Centers',
  'zacelectronic.com': 'ZAC Electronics',
  'abdelazizstreet.co': 'Abdelaziz Street',
  'shaheeneg.com': 'Shaheen',
  'brandmart.store': 'Brandmart',
  'elogailstores.com': 'Elogail Stores',
  'alreyadastore.com': 'Al Reyada Store',
  'almorshedymarts.net': 'Almorshedy Marts',
  'ehabcenter.com': 'Ehab Center',
  'alhaythamgroup.com': 'Al Haytham Group',
} as const;
/**
 * Owner-entered evidence must have been checked within this many days when it is saved. Saved comparisons are
 * static snapshots (owner decision 2026-11-10): they keep their true observation date and never expire on their own.
 */
export const MARKET_MAX_AGE_DAYS = 14;

/** Public shape carries only price + date; retailer and URL stay in the owner-only records. */
export type MarketReference = { price: number; observedAt: string; retailer?: string; url?: string };

/** Retailer name for an allowed retailer URL, else null. */
export function marketRetailerOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.replace(/^www\./, '');
    const hit = Object.entries(MARKET_RETAILERS).find(([h]) => host === h || host.endsWith(`.${h}`));
    return hit ? hit[1] : null;
  } catch {
    return null;
  }
}

/**
 * difference = retailer - homeX; percent = difference / retailer * 100 (floored, so it is never overstated).
 * Returns null when homeX is not cheaper or the observation date is invalid / in the future.
 * Static snapshot: no automatic age limit (the owner enables/disables comparisons in Admin).
 */
/** Minimum exact saving (reference - homeX) / reference x 100 for a market comparison to be shown anywhere. */
export const MIN_MARKET_SAVING_PERCENT = MIN_DISPLAY_SAVING_PERCENT;

export function marketComparisonOf(
  homexPrice: number | null | undefined,
  ref: MarketReference | null | undefined,
  now: number = Date.now(),
): { difference: number; percent: number; retailerPrice: number; observedAt: string } | null {
  const p = Number(homexPrice);
  if (!ref || !(p > 0) || !(Number(ref.price) > p)) return null;
  const age = (now - Date.parse(ref.observedAt)) / 86400000;
  if (!Number.isFinite(age) || age < -1) return null;
  const retailerPrice = Math.round(Number(ref.price));
  const difference = retailerPrice - Math.round(p);
  const exact = (difference / retailerPrice) * 100;
  // Any genuine positive difference counts (no 10% floor, no 30% cap); evidence is vetted before approval.
  // Owner policy (2026-11-10): a market comparison is shown only when the exact saving is at least 5%.
  if (difference <= 0 || exact < MIN_MARKET_SAVING_PERCENT) return null;
  return { difference, percent: Math.floor(exact), retailerPrice, observedAt: ref.observedAt };
}

/** Public wording: no retailer names. The reference is one observed listing for the same model, not a past homeX price. */
export function marketLabels(ar: boolean, c: { percent: number }) {
  return {
    market: ar ? 'السعر المرجعي في السوق' : 'Market reference',
    badge: c.percent >= 1 ? (ar ? `أقل ${c.percent}%` : `${c.percent}% less`) : (ar ? 'سعر أقل' : 'Lower price'),
    save: (amount: string) => (ar ? `وفّر ${amount}` : `Save ${amount}`),
    explain: (date: string) => (ar
      ? `مقارنة بسعر نفس الموديل في أحد متاجر الأجهزة في مصر، اتسجل بتاريخ ${date}. ده مش سعر سابق لـ homeX.`
      : `Compared with a market listing for the same model observed on ${date}. Not a previous homeX price.`),
  };
}

/** Neutral, non-quantified label for priced products without a verified comparison or offer. */
export function pickLabel(ar: boolean): string {
  return ar ? 'اختيار homeX' : 'homeX Pick';
}
