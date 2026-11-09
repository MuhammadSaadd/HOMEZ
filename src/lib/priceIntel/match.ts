/**
 * Deterministic product matching and market-reference selection for Price Intelligence.
 * Pure functions (no I/O) so they are unit-tested and shared by the worker and admin tools.
 */

export type ProductRef = { id: string; sku: string; brand: string; model: string; name_en: string; price: number };
export type Observation = {
  source: string; url: string; title: string; price: number; available: boolean; observed_at: string;
  method: string; vendor?: string; official?: boolean;
};
export type Checked = Observation & { reasons: string[] };

const UNIT = /^\d+(w|l|ml|mm|cm|v|bar|min|mah|g|kg|in|cups?|speeds?|x|pcs|pc)$/;
const COLOURS = ['black', 'white', 'red', 'blue', 'green', 'grey', 'silver', 'pink', 'gold', 'purple', 'beige', 'rose', 'copper', 'turquoise', 'yellow', 'orange', 'brown'];
const BRAND_ALIASES: Record<string, string[]> = { blackdecker: ['blackdecker', 'blackanddecker'], babyless: ['babyliss'], mohair: ['moehair', 'mohair'] };

export const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const tokens = (s: unknown) => String(s ?? '').toLowerCase().replace(/&amp;/g, '&').split(/[^a-z0-9]+/).filter(Boolean);
const modelish = (t: string) => /^[a-z]{1,5}\d{2,6}[a-z]{0,4}$/.test(t) && !UNIT.test(t);
export const litres = (s: string) => new Set((s.match(/(\d+(?:\.\d+)?)\s*(?:l\b|liter|litre)/gi) || []).map((m) => parseFloat(m)));
const watts = (s: string) => new Set((s.match(/(\d{3,4})\s*(?:w\b|watt)/gi) || []).map((m) => parseInt(m, 10)));
const AR_COLOURS: Record<string, string> = { 'أسود': 'black', 'اسود': 'black', 'أبيض': 'white', 'ابيض': 'white', 'أحمر': 'red', 'احمر': 'red', 'أزرق': 'blue', 'ازرق': 'blue', 'أخضر': 'green', 'اخضر': 'green', 'رمادي': 'grey', 'فضي': 'silver', 'وردي': 'pink', 'ذهبي': 'gold', 'بنفسجي': 'purple', 'بيج': 'beige', 'نحاسي': 'copper' };
export const colours = (s: string) => {
  const out = new Set(tokens(s).map((t) => (t === 'gray' ? 'grey' : t)).filter((t) => COLOURS.includes(t)));
  for (const [a, e] of Object.entries(AR_COLOURS)) if (s.includes(a)) out.add(e);
  return out;
};
const cleanBrandPlus = (s: string) => s.replace(/black\s*\+\s*decker/gi, 'blackdecker');

/** Token span of the exact model inside a title (joins up to 4 tokens: "V-633", "V633", "EC685.BK", "MC-CG711"). */
export function modelSpan(title: string, model: string): [number, number] | null {
  const m = norm(model);
  if (m.length < 4) return null;
  const t = tokens(cleanBrandPlus(title));
  for (let i = 0; i < t.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(t.length, i + 4); j++) {
      acc += t[j];
      if (acc === m) return [i, j];
      if (acc.length >= m.length) break;
    }
  }
  return null;
}

/** Reasons a listing is NOT an exact, comparable, purchasable match (empty array = match). */
export function matchReasons(p: ProductRef, o: Observation): string[] {
  const r: string[] = [];
  const title = cleanBrandPlus(o.title || '');
  const sp = modelSpan(title, p.model);
  if (!sp) return ['exact model not in listing title'];
  const t = tokens(title);
  const m = norm(p.model);
  const others = t.filter((x, i) => (i < sp[0] || i > sp[1]) && modelish(x) && x !== m && !m.includes(x));
  if (others.length) r.push(`another model code in title (bundle or different model): ${others.join(',')}`);
  if (/\+|\bbundle\b|\bgift\b|\bcombo\b|\bset of\b/i.test(title)) r.push('bundle wording');
  if (/refurb|renewed|open box|\bused\b/i.test(title)) r.push('not new');
  if (/international\s*warranty|\(\s*international|[-_]int[-_]/i.test(`${o.title} ${o.url}`)) r.push('international-warranty listing (not comparable with a locally warranted product)');
  const brandKeys = BRAND_ALIASES[norm(p.brand)] || [norm(p.brand)];
  if (!brandKeys.some((b) => norm(`${o.title} ${o.vendor || ''} ${o.source}`).includes(b))) r.push('brand not confirmed');
  const hl = litres(p.name_en), rl = litres(o.title);
  if (hl.size && rl.size && !Array.from(hl).some((x) => rl.has(x))) r.push('capacity differs');
  const hw = watts(p.name_en), rw = watts(o.title);
  if (hw.size && rw.size && !Array.from(hw).some((x) => rw.has(x))) r.push('wattage differs');
  const hc = colours(`${p.name_en} ${p.sku.replace(/-/g, ' ')}`), rc = colours(o.title);
  if (hc.size && rc.size && !Array.from(hc).some((x) => rc.has(x))) r.push('colour differs');
  if (!o.available) r.push('out of stock');
  if (!(o.price > 0) || !Number.isFinite(o.price)) r.push('no cash price');
  return r;
}

export type Selection =
  | { status: 'verified'; pick: Checked; savingsEgp: number; savingsPct: number; note: string; pool: Checked[] }
  | { status: 'not_cheaper' | 'no_match' | 'model_mismatch' | 'outlier'; reason: string; pool: Checked[] };

/**
 * Choose a defensible market reference from verified observations:
 * - one observation per source (the lowest when a source lists the model twice);
 * - variant ambiguity (listed capacities disagree, or one source prices colours differently while homeX records no
 *   colour) => model_mismatch;
 * - wide spread (lowest < 75% of highest) => keep only the conservative cluster within 33% of the lowest;
 * - the highest positive difference in that pool wins; above 30% needs the brand's official store or a second
 *   independent source within 10% (otherwise 'outlier').
 */
export function selectReference(p: ProductRef, observations: Observation[]): Selection {
  const checked: Checked[] = observations.map((o) => ({ ...o, reasons: matchReasons(p, o) }));
  const clean = checked.filter((o) => !o.reasons.length);
  if (!checked.some((o) => modelSpan(o.title, p.model))) return { status: 'no_match', reason: 'no exact listing found', pool: [] };
  if (!clean.length) {
    const why = checked.filter((o) => modelSpan(o.title, p.model)).slice(0, 3).map((o) => `${o.source}: ${o.reasons.join('/')}`).join(' | ');
    return { status: 'model_mismatch', reason: why || 'no exact comparable listing', pool: [] };
  }
  const caps = new Set(clean.flatMap((o) => Array.from(litres(o.title))));
  const sameSourceSpread = !colours(p.name_en).size && clean.some((a) => clean.some((b) => a.source === b.source && Math.abs(a.price - b.price) > 0.05 * Math.min(a.price, b.price)));
  if (caps.size > 1 || sameSourceSpread) return { status: 'model_mismatch', reason: 'variant unresolved (capacity or colour pricing differs; homeX variant not recorded)', pool: clean };
  const per = new Map<string, Checked>();
  for (const o of clean) { const cur = per.get(o.source); if (!cur || o.price < cur.price) per.set(o.source, o); }
  const uniq = Array.from(per.values());
  const prices = uniq.map((o) => o.price);
  const floor = Math.min(...prices);
  const wide = uniq.length > 1 && floor < 0.75 * Math.max(...prices);
  const pool = (wide ? uniq.filter((o) => o.price <= floor / 0.75) : uniq).sort((a, b) => b.price - a.price);
  const hp = Math.round(p.price);
  const pct = (o: Checked) => ((Math.round(o.price) - hp) / Math.round(o.price)) * 100;
  for (const o of pool) {
    if (Math.round(o.price) <= hp) continue;
    const x = pct(o);
    if (x > 30) {
      const corroborated = o.official || uniq.some((u) => u !== o && Math.abs(u.price - o.price) <= 0.1 * o.price);
      if (!corroborated) continue;
    }
    return { status: 'verified', pick: o, savingsEgp: Math.round(o.price) - hp, savingsPct: Math.round(x * 100) / 100,
      note: wide ? `wide spread (${prices.join(', ')}); used listings within 33% of the lowest` : '', pool };
  }
  if (pool.some((o) => Math.round(o.price) > hp)) return { status: 'outlier', reason: 'only single-source differences above 30% (not corroborated)', pool };
  return { status: 'not_cheaper', reason: `homeX ${hp} is not cheaper than ${pool.map((o) => `${o.source} ${Math.round(o.price)}`).join(', ')}`, pool };
}

/** Capped exponential backoff for job retries: 10 min, 20, 40 ... max 24 h. */
export function retryDelayMs(attempts: number): number {
  return Math.min(24 * 3600_000, 10 * 60_000 * 2 ** Math.max(0, attempts - 1));
}

/** Parse a retailer price string/number ("EGP 1,299.00", "1.299", 1299) into a number, or NaN. */
export function parsePrice(v: unknown): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[^\d.,]/g, '');
  if (!s) return NaN;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Number(s.replace(/,/g, ''));
}
