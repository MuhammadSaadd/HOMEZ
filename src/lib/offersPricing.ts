/**
 * Unified Offers & Pricing model (shared by the Admin panel, the Excel export/import and the server planner).
 * Two internally distinct offer types per product:
 *  - MARKET: one observed external retailer price (store_settings 'market_comparisons'); never shown as a former homeX price.
 *  - DISCOUNT: a documented previous homeX selling price (products.old_price_egp + 'regular_price_review' approval).
 * At most one is shown to customers: an active homeX discount takes precedence (storefront rule), so enabling one type
 * through this editor disables the other to keep the stored state unambiguous.
 * Products sold in colors: each color is priced and offered on its own (product_variants.price / old_price_egp, and
 * both settings stores keyed by the color id). The product row then only summarises the cheapest color in stock.
 */
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { MAX_REFERENCE_DISCOUNT_PERCENT, MIN_MARKET_SAVING_PERCENT, marketComparisonOf, marketRetailerOf, validCompareAt } from '@/lib/pricing';

export type OfferType = 'MARKET' | 'DISCOUNT' | 'NONE';

export type PricingRow = {
  id: string; sku: string; brand: string; model: string; name: string; published: boolean;
  price: number | null;
  compare_at: number | null;
  market: { price: number; retailer: string; url: string; observed_date: string; enabled: boolean; approval: string } | null;
  discount: { regular: number; since: string; evidence: string; enabled: boolean } | null;
  shown: OfferType;
  type: OfferType;            // the offer type this row is set to (shown one, else the enabled/saved one)
  enabled: boolean;
  savings: number; percent: number;
  hidden_reason: string;      // why a saved, enabled offer is not shown (e.g. below 5%)
  version: string;
  /** Active colors when the product is sold in colors: each has its own selling price; the product price is the cheapest. */
  colors?: ColorPriceRow[];
};

/** One color of a product sold in colors: its own price and offers (same shape as a product row's offer state). */
export type ColorPriceRow = {
  variant_id: string; color: string; sku: string;
  price: number | null;
  compare_at: number | null;
  market: PricingRow['market'];
  discount: PricingRow['discount'];
  shown: OfferType; type: OfferType; enabled: boolean;
  savings: number; percent: number; hidden_reason: string;
  version: string;
};

/** undefined = keep the current value; null = clear it explicitly; otherwise the new value. */
export type PricingEdit = {
  id: string; version?: string; sku?: string; model?: string; row?: number;
  /** Set for a color row: the edit applies to that color's price and offers. */
  variant_id?: string;
  price?: number | null;
  type?: OfferType;
  enabled?: boolean;
  market_price?: number | null; retailer?: string | null; url?: string | null; observed_date?: string | null;
  previous_price?: number | null; discount_since?: string | null; discount_evidence?: string | null;
};

export type PlannedChange = { field: string; from: string; to: string };
export type PlannedRow = {
  id: string; row?: number; sku: string; name: string;
  variant_id?: string;
  changes: PlannedChange[]; errors: string[]; warnings: string[];
  next?: { price: number | null; market: PricingRow['market']; discount: PricingRow['discount'] };
  /** Color rows: the new selling price of that color. */
  color_next?: { price: number; from: number | null };
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const todayIso = () => new Date().toISOString().slice(0, 10);
const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));

/** Small stable hash (FNV-1a) of the editable state; detects rows modified after an export or page load. */
export function rowVersion(r: Pick<PricingRow, 'price' | 'compare_at' | 'market' | 'discount'>): string {
  return hashString(JSON.stringify([r.price, r.compare_at, r.market, r.discount]));
}

export function colorVersion(r: Pick<ColorPriceRow, 'price' | 'compare_at' | 'market' | 'discount'>): string {
  return hashString(JSON.stringify(['color', r.price, r.compare_at, r.market, r.discount]));
}

function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

export function deriveShown(price: number | null, compareAt: number | null, market: PricingRow['market']) {
  const p = Number(price);
  if (p > 0 && compareAt && validCompareAt(p, compareAt)) {
    return { shown: 'DISCOUNT' as const, savings: compareAt - p, percent: Math.floor(((compareAt - p) / compareAt) * 100), hidden: '' };
  }
  const discountHidden = p > 0 && compareAt && compareAt > p ? `homeX discount below ${MIN_MARKET_SAVING_PERCENT}%` : '';
  if (market && market.enabled && market.approval === 'approved') {
    const c = marketComparisonOf(p, { price: market.price, observedAt: `${market.observed_date}T12:00:00.000Z` });
    if (c) return { shown: 'MARKET' as const, savings: c.difference, percent: c.percent, hidden: '' };
    return { shown: 'NONE' as const, savings: 0, percent: 0, hidden: discountHidden || `market saving below ${MIN_MARKET_SAVING_PERCENT}%` };
  }
  return { shown: 'NONE' as const, savings: 0, percent: 0, hidden: discountHidden };
}

export function buildRow(base: Omit<PricingRow, 'shown' | 'type' | 'enabled' | 'savings' | 'percent' | 'hidden_reason' | 'version'>): PricingRow {
  const d = deriveShown(base.price, base.compare_at, base.market);
  const type: OfferType = d.shown !== 'NONE' ? d.shown
    : base.discount?.enabled ? 'DISCOUNT' : base.market?.enabled ? 'MARKET' : base.discount ? 'DISCOUNT' : base.market ? 'MARKET' : 'NONE';
  const enabled = type === 'DISCOUNT' ? !!base.discount?.enabled && !!base.compare_at : type === 'MARKET' ? !!base.market?.enabled : false;
  return { ...base, shown: d.shown, type, enabled, savings: d.savings, percent: d.percent, hidden_reason: d.hidden, version: rowVersion(base) };
}

/** Offer state for one color, derived exactly like a product row's. */
export function buildColorRow(base: Pick<ColorPriceRow, 'variant_id' | 'color' | 'sku' | 'price' | 'compare_at' | 'market' | 'discount'>): ColorPriceRow {
  const r = buildRow({ id: '', sku: base.sku, brand: '', model: '', name: '', published: true, price: base.price, compare_at: base.compare_at, market: base.market, discount: base.discount });
  return {
    ...base, shown: r.shown, type: r.type, enabled: r.enabled, savings: r.savings, percent: r.percent,
    hidden_reason: r.hidden_reason, version: colorVersion(base),
  };
}

/** A color seen as a product row, so the product planner validates its price and offers with the same rules. */
export function colorSubject(cur: PricingRow, c: ColorPriceRow): PricingRow {
  return {
    ...cur, sku: c.sku || cur.sku, name: `${cur.name} — ${c.color}`,
    price: c.price, compare_at: c.compare_at, market: c.market, discount: c.discount,
    shown: c.shown, type: c.type, enabled: c.enabled, savings: c.savings, percent: c.percent, hidden_reason: c.hidden_reason,
    version: c.version, colors: undefined,
  };
}

function validDate(d: string) { return DATE_RE.test(d) && d >= '2020-01-01' && d <= todayIso() && !Number.isNaN(Date.parse(d)); }
function money(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && Number.isInteger(n) && n > 0 && n < 100_000_000 ? n : null;
}

/**
 * Plans a color row: the color's selling price and its own offers, validated with the product rules against that
 * color's price. Stored under the color (product_variants.old_price_egp; settings keyed by the color id).
 */
export function planColorRow(cur: PricingRow | undefined, e: PricingEdit): PlannedRow {
  const color = cur?.colors?.find((c) => c.variant_id === e.variant_id);
  if (!cur || !color) {
    return {
      id: e.id, row: e.row, variant_id: e.variant_id, sku: color?.sku || cur?.sku || e.sku || '',
      name: cur ? `${cur.brand} ${cur.model} — ?`.trim() : '', changes: [], errors: [
        !cur ? 'Unknown product ID.' : 'This color no longer exists for the product (it was removed or the product ID changed); download a fresh copy.',
      ], warnings: [],
    };
  }
  // SKU / model cells on a color row show the color's SKU and the product model: not identity checks here.
  const out = planProductRow(colorSubject(cur, color), { ...e, variant_id: undefined, sku: undefined, model: undefined });
  out.variant_id = color.variant_id;
  out.name = `${cur.brand} ${cur.model} — ${color.color}`.trim();
  out.changes = out.changes.map((c) => ({ ...c, field: `${c.field} (${color.color})` }));
  out.errors = out.errors.map((x) => x
    .replace('The homeX price cannot be cleared here.', 'A color price cannot be cleared here.')
    .replace('This product was changed after', 'This color was changed after'));
  if (out.next && out.next.price !== color.price && out.next.price !== null) out.color_next = { price: out.next.price, from: color.price };
  return out;
}

/** Plans one row (a product row, or a color row of a product sold in colors). */
export function planRow(cur: PricingRow | undefined, input: PricingEdit): PlannedRow {
  return input.variant_id ? planColorRow(cur, input) : planProductRow(cur, input);
}

/** Plans one product row: computes the desired state, validates it and lists only the fields that actually change. */
function planProductRow(cur: PricingRow | undefined, input: PricingEdit): PlannedRow {
  let e = input;
  const out: PlannedRow = { id: e.id, row: e.row, sku: cur?.sku ?? e.sku ?? '', name: cur ? `${cur.brand} ${cur.model}`.trim() : '', changes: [], errors: [], warnings: [] };
  if (!cur) { out.errors.push('Unknown product ID.'); return out; }
  if (e.sku !== undefined && e.sku.trim() && e.sku.trim() !== cur.sku) out.errors.push(`SKU "${e.sku}" does not match this product ID (${cur.sku}).`);
  if (e.model !== undefined && e.model.trim() && e.model.trim() !== (cur.model ?? '').trim()) out.errors.push(`Model "${e.model}" does not match this product ID (${cur.model}).`);

  // Values equal to the current ones are not edits (an unchanged re-upload plans nothing).
  e = { ...e };
  const same = (a: unknown, b: unknown) => a !== undefined && a !== null && String(a).trim() === String(b ?? '').trim();
  if (same(e.price, cur.price)) e.price = undefined;
  if (same(e.market_price, cur.market?.price)) e.market_price = undefined;
  if (same(e.url, cur.market?.url)) e.url = undefined;
  if (same(e.observed_date, cur.market?.observed_date)) e.observed_date = undefined;
  if (same(e.retailer, cur.market?.retailer) || (e.retailer !== undefined && e.retailer !== null && !cur.market && !e.url)) e.retailer = undefined;
  if (same(e.previous_price, cur.discount?.regular)) e.previous_price = undefined;
  if (same(e.discount_since, cur.discount?.since)) e.discount_since = undefined;
  if (same(e.discount_evidence, cur.discount?.evidence)) e.discount_evidence = undefined;
  if (e.market_price === null && !cur.market) e.market_price = undefined;
  if (e.previous_price === null && !cur.discount) e.previous_price = undefined;

  // Sold in colors: price and offers are set per color; the product row only summarises the cheapest color.
  if (cur.colors?.length) {
    const offerEdit = [e.market_price, e.url, e.observed_date, e.retailer, e.previous_price, e.discount_since, e.discount_evidence].some((v) => v !== undefined)
      || (e.type !== undefined && e.type !== cur.type) || (e.enabled !== undefined && e.enabled !== cur.enabled);
    if (offerEdit) out.errors.push('This product is sold in colors: set the market comparison or homeX discount on each color row.');
  }

  // Price
  let price = cur.price;
  if (e.price === null) out.errors.push('The homeX price cannot be cleared here.');
  else if (e.price !== undefined && cur.colors?.length) {
    out.errors.push('This product is sold in colors: change the price on each color row (the product shows the cheapest).');
  } else if (e.price !== undefined) {
    const p = money(e.price);
    if (p === null) out.errors.push('homeX price must be a whole number of EGP above 0.');
    else price = p;
  }

  // Market record
  let market = cur.market ? { ...cur.market } : null;
  const touchesMarket = [e.market_price, e.url, e.observed_date, e.retailer].some((v) => v !== undefined);
  if (e.market_price === null) market = null;
  else if (touchesMarket) {
    const m = market ?? { price: 0, retailer: '', url: '', observed_date: '', enabled: false, approval: 'approved' };
    if (e.market_price !== undefined) { const v = money(e.market_price); if (v === null) out.errors.push('Reference price must be a whole number of EGP.'); else m.price = v; }
    if (e.url === null || e.observed_date === null) out.errors.push('To remove a market comparison, write CLEAR in the reference price column.');
    if (typeof e.url === 'string') m.url = e.url.trim();
    if (typeof e.observed_date === 'string') m.observed_date = e.observed_date.trim();
    const derived = m.url ? marketRetailerOf(m.url) : null;
    if (m.url && !derived) out.errors.push('Evidence URL must be an https product link from an allowed Egyptian retailer.');
    if (typeof e.retailer === 'string' && e.retailer.trim() && derived && e.retailer.trim().toLowerCase() !== derived.toLowerCase()) {
      out.errors.push(`Retailer "${e.retailer}" does not match the evidence URL (${derived}).`);
    }
    if (derived) m.retailer = derived;
    if (m.observed_date && !validDate(m.observed_date)) out.errors.push('Observation date must be YYYY-MM-DD and not in the future.');
    market = m;
  }

  // Discount record
  let discount = cur.discount ? { ...cur.discount } : null;
  if (e.previous_price === null) discount = null;
  else if ([e.previous_price, e.discount_since, e.discount_evidence].some((v) => v !== undefined)) {
    const d = discount ?? { regular: 0, since: '', evidence: '', enabled: false };
    if (e.previous_price !== undefined) { const v = money(e.previous_price); if (v === null) out.errors.push('Previous homeX price must be a whole number of EGP.'); else d.regular = v; }
    if (e.discount_since === null || e.discount_evidence === null) out.errors.push('To remove a homeX discount, write CLEAR in the previous homeX price column.');
    if (typeof e.discount_since === 'string') d.since = e.discount_since.trim();
    if (typeof e.discount_evidence === 'string') d.evidence = e.discount_evidence.trim().slice(0, 500);
    discount = d;
  }

  // Offer type + enabled → exactly one shown offer
  const type = e.type ?? cur.type;
  const enabled = e.enabled ?? (e.type !== undefined && e.type !== cur.type ? true : cur.enabled);
  if ((e.type !== undefined && e.type !== cur.type) || (e.enabled !== undefined && e.enabled !== cur.enabled)) {
    if (type === 'NONE' || !enabled) {
      if (type === 'NONE' || type === 'DISCOUNT') { if (discount) discount.enabled = false; }
      if (type === 'NONE' || type === 'MARKET') { if (market) market.enabled = false; }
    } else if (type === 'MARKET') {
      if (!market) out.errors.push('No market comparison saved: enter reference price, evidence URL and observation date.');
      else { market.enabled = true; market.approval = 'approved'; }
      if (discount) discount.enabled = false;
    } else if (type === 'DISCOUNT') {
      if (!discount) out.errors.push('No documented previous homeX price: enter it with its date and evidence.');
      else discount.enabled = true;
      if (market) market.enabled = false;
    }
  }

  // Validate the desired enabled offers
  const p = Number(price);
  const discountTouched = JSON.stringify(discount) !== JSON.stringify(cur.discount);
  const priceTouched = price !== cur.price;
  if (discount?.enabled && (discountTouched || priceTouched)) {
    if (!(p > 0)) out.errors.push('A homeX discount needs a selling price.');
    else if (!(discount.regular > p)) out.errors.push('Previous homeX price must be above the selling price (disable the discount or change it).');
    else {
      const pct = ((discount.regular - p) / discount.regular) * 100;
      if (pct > MAX_REFERENCE_DISCOUNT_PERCENT) out.errors.push(`Discount above ${MAX_REFERENCE_DISCOUNT_PERCENT}% — check the numbers.`);
      if (pct < MIN_MARKET_SAVING_PERCENT) {
        if (discountTouched) out.errors.push(`Saving below the ${MIN_MARKET_SAVING_PERCENT}% minimum; disable the discount instead.`);
        else out.warnings.push(`homeX discount saving is below ${MIN_MARKET_SAVING_PERCENT}%, so customers will not see it.`);
      }
    }
    if (discountTouched) {
      if (!validDate(discount.since)) out.errors.push('Previous-price date ("since") must be YYYY-MM-DD and not in the future.');
      if (discount.evidence.length < 10) out.errors.push('Describe the evidence for the previous homeX price (at least 10 characters).');
    }
  }
  if (market && (market.enabled || touchesMarket)) {
    if (!(market.price > 0) || !market.url || !market.observed_date) {
      if (market.enabled) out.errors.push('A market comparison needs reference price, evidence URL and observation date.');
      else if (touchesMarket) out.errors.push('Market comparison incomplete: reference price, evidence URL and observation date are all required.');
    } else if (market.enabled && !marketComparisonOf(p, { price: market.price, observedAt: `${market.observed_date}T12:00:00.000Z` })) {
      if (e.type === 'MARKET' || e.enabled === true || touchesMarket) out.errors.push(`homeX must be at least ${MIN_MARKET_SAVING_PERCENT}% cheaper than the reference to show a market comparison.`);
      else out.warnings.push(`After this price change the market saving is below ${MIN_MARKET_SAVING_PERCENT}%, so the comparison will be hidden automatically.`);
    }
  }
  if (cur.price && price && price !== cur.price) {
    const ch = Math.abs(price - cur.price) / cur.price;
    if (ch > 0.4) out.warnings.push(`Large price change (${Math.round(ch * 100)}%) — double-check.`);
    if (!cur.published) out.warnings.push('Product is not published; the price is saved but customers cannot see it.');
  }

  // Changes
  const add = (field: string, from: unknown, to: unknown) => { if (fmt(from) !== fmt(to)) out.changes.push({ field, from: fmt(from), to: fmt(to) }); };
  add('homeX price', cur.price, price);
  add('Market reference price', cur.market?.price, market?.price);
  add('Market evidence URL', cur.market?.url, market?.url);
  add('Market observation date', cur.market?.observed_date, market?.observed_date);
  add('Market comparison', cur.market ? (cur.market.enabled ? 'enabled' : 'disabled') : 'none', market ? (market.enabled ? 'enabled' : 'disabled') : 'none');
  add('Previous homeX price', cur.discount?.regular, discount?.regular);
  add('Previous price since', cur.discount?.since, discount?.since);
  add('Previous price evidence', cur.discount?.evidence, discount?.evidence);
  add('homeX discount', cur.discount ? (cur.discount.enabled && cur.compare_at ? 'enabled' : 'disabled') : 'none', discount ? (discount.enabled ? 'enabled' : 'disabled') : 'none');

  if (out.changes.length && e.version !== undefined && e.version !== cur.version) {
    out.errors.push('This product was changed after your export/page load; download a fresh copy and redo this row.');
  }
  out.next = { price, market, discount };
  return out;
}

export function planEdits(rows: PricingRow[], edits: PricingEdit[]): PlannedRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const seen = new Map<string, number>();
  const key = (e: PricingEdit) => `${e.id}|${e.variant_id ?? ''}`;
  edits.forEach((e) => seen.set(key(e), (seen.get(key(e)) ?? 0) + 1));
  return edits.map((e) => {
    const p = planRow(byId.get(e.id), e);
    if ((seen.get(key(e)) ?? 0) > 1) p.errors.push(e.variant_id ? 'This color appears more than once in the file.' : 'This product ID appears more than once in the file.');
    return p;
  });
}

export const OFFER_TYPE_LABEL: Record<OfferType, string> = { MARKET: 'Market comparison', DISCOUNT: 'homeX discount', NONE: 'None' };
export function parseOfferType(v: string): OfferType | undefined {
  const s = v.trim().toLowerCase();
  if (!s) return undefined;
  if (s.startsWith('market')) return 'MARKET';
  if (s.includes('discount')) return 'DISCOUNT';
  if (s === 'none' || s === 'no offer') return 'NONE';
  return undefined;
}

export const MAX_EDITS = 1000;
const num = (v: unknown) => (v === null ? null : v === undefined || v === '' ? undefined : Number(String(v).replace(/[,\s]/g, '')));
const str = (v: unknown) => (v === null ? null : v === undefined ? undefined : String(v));

/** Sanitises client-supplied edits; everything is re-validated against the live database by planEdits. */
export function sanitizeEdits(raw: unknown): PricingEdit[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_EDITS) return null;
  const out: PricingEdit[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r.id !== 'string' || !UUID_RE.test(r.id)) return null;
    if (r.variant_id !== undefined && r.variant_id !== null && (typeof r.variant_id !== 'string' || !UUID_RE.test(r.variant_id))) return null;
    const type = ['MARKET', 'DISCOUNT', 'NONE'].includes(String(r.type)) ? (r.type as OfferType) : undefined;
    out.push({
      id: r.id, version: typeof r.version === 'string' ? r.version : undefined, row: Number.isInteger(r.row) ? Number(r.row) : undefined,
      variant_id: typeof r.variant_id === 'string' ? r.variant_id : undefined,
      sku: typeof r.sku === 'string' ? r.sku : undefined, model: typeof r.model === 'string' ? r.model : undefined,
      price: num(r.price), type, enabled: typeof r.enabled === 'boolean' ? r.enabled : undefined,
      market_price: num(r.market_price), retailer: str(r.retailer), url: str(r.url), observed_date: str(r.observed_date),
      previous_price: num(r.previous_price), discount_since: str(r.discount_since), discount_evidence: str(r.discount_evidence),
    });
  }
  return out;
}

