import type { RayaCategorySlug } from './types';

const RAYA_BASE = 'https://www.rayashop.com';

/** Deterministic key for duplicate matching when reference_url is unavailable. */
export function normalizeProductKey(name: string, category: string): string {
  const n = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const c = category
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${n}::${c}`;
}

export function rayaProductPageUrl(urlKey: string, locale: 'en' | 'ar' = 'en'): string {
  const key = urlKey.replace(/^\/+|\/+$/g, '');
  return `${RAYA_BASE}/${locale}/${key}`;
}

export function displayCategoryFromSlug(slug: RayaCategorySlug): string {
  if (slug === 'small-appliances') return 'Small Appliances';
  if (slug === 'kitchen-appliances') return 'Kitchen Appliances';
  if (slug === 'health-and-beauty') return 'Health Care';
  if (slug === 'hair-dryers') return 'Personal Care';
  if (slug === 'hair-stylers') return 'Personal Care';
  if (slug === 'hair-straighteners') return 'Personal Care';
  if (slug === 'for-men') return 'Personal Care';
  if (slug === 'for-women') return 'Personal Care';
  return slug;
}

/** Raya GraphQL category row for taxonomy cleanup. */
export type RayaCategoryNode = {
  name: string;
  level?: number | null;
  url_path?: string | null;
};

const MARKETING_NAME_RE = /anniversary|new\s*year|\boffers?\b|\bsales?\b/i;

/**
 * Promo / campaign URL segments — not real product taxonomy (still allow paths like `kitchen-appliances/kettles`).
 */
const MARKETING_URL_RE =
  /anniversary|new-year|new_year|super-sale|mother'?s?\s*day|ramadan|black-friday|hero'?s?\s*off|best-offer|summer-offer|january-offers|zero-interest|banks-installment|pickup-from-store|free-shipping|paymob|takseety|huawei-campaign|raya-anniversary|raya-shop-offers|raya-warranty|small-appliances-mother|small-appliances-ramadan|small-home-appliances-super-sale|back-to-school-offers|end-of-the-year|summer-small-appliances|january-offers-on|perfect-mother|raya-brands-best|ramadan-kitchen-essentials|new-year-small|mother-s-day-offers\/small|hero-s-offers|discount-\d|warranty|pickup-from-store|free-shipping/i;

/** Single-word nodes that are valid appliance categories (not brand-only rows like “Kenwood”). */
const SINGLE_WORD_CATEGORY_ALLOWLIST = new Set(
  [
    'kettles',
    'machines',
    'heaters',
    'dispensers',
    'fryers',
    'blenders',
    'juicers',
    'microwaves',
    'ovens',
    'grills',
    'toasters',
    'irons',
    'vacuums',
    'fans',
    'humidifiers',
    'purifiers',
    'mixers',
    'processors',
    'extractors',
    'cleaners',
    'steamers',
    'washers',
    'dryers',
    'refrigerators',
    'freezers',
    'dishwashers',
    'hoods',
    'hobs',
    'brewers',
    'grinders',
    'sterilizers',
    'choppers',
    'slicers',
    'dehumidifiers',
    'airfryers',
  ].map((s) => s.toLowerCase()),
);

function normKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** If “A & B” exists but “A” or “B” is also a candidate, drop the combined entry (prefer atomic leaf). */
function dropRedundantCombined(names: Set<string>): Set<string> {
  const remove = new Set<string>();
  for (const n of Array.from(names)) {
    if (!n.includes(' & ')) continue;
    const parts = n
      .split(' & ')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.some((p) => names.has(p))) remove.add(n);
  }
  return new Set(Array.from(names).filter((x) => !remove.has(x)));
}

/**
 * Full category name is only a color / temperature / feature modifier, not a product type.
 * Deprioritize when a real noun category (e.g. "Water Dispensers") is also present.
 */
const VAGUE_ATTRIBUTE_EXACT = new Set(
  [
    'hot & cold',
    'hot and cold',
    'cold',
    'hot',
    'black',
    'white',
    'digital',
    'smart',
  ].map((s) => normKey(s)),
);

function isVagueAttributeLabel(name: string): boolean {
  return VAGUE_ATTRIBUTE_EXACT.has(normKey(name));
}

/**
 * Pick one storefront category string from Raya’s noisy category graph.
 * Uses depth (`level`), removes marketing + brand-only nodes, then prefers the most specific valid label.
 */
export function pickCleanedRayaCategory(
  rows: RayaCategoryNode[],
  brandHint: string | null,
  fallbackParent: string,
): string {
  const brandKey = brandHint ? normKey(brandHint) : '';

  const kept: RayaCategoryNode[] = [];
  for (const row of rows) {
    const name = row.name?.trim();
    if (!name) continue;
    const path = row.url_path?.trim() ?? '';

    if (MARKETING_NAME_RE.test(name)) continue;
    if (path && MARKETING_URL_RE.test(path)) continue;

    if (brandKey && normKey(name) === brandKey) continue;

    const tokens = name.split(/\s+/).filter(Boolean);
    if (tokens.length === 1) {
      const single = normKey(tokens[0] ?? '');
      if (!SINGLE_WORD_CATEGORY_ALLOWLIST.has(single)) continue;
    }

    kept.push(row);
  }

  const byNameLevel = new Map<string, number>();
  for (const r of kept) {
    const nm = r.name.trim();
    const lvl =
      typeof r.level === 'number' && Number.isFinite(r.level) ? r.level : 0;
    byNameLevel.set(nm, Math.max(byNameLevel.get(nm) ?? 0, lvl));
  }

  let names = new Set(byNameLevel.keys());
  names = dropRedundantCombined(names);

  const nameList = Array.from(names);
  const substantiveOnly = nameList.filter((n) => !isVagueAttributeLabel(n));
  if (substantiveOnly.length > 0) {
    names = new Set(substantiveOnly);
  }

  const ranked: { name: string; level: number }[] = [];
  for (const n of Array.from(names)) {
    ranked.push({ name: n, level: byNameLevel.get(n) ?? 0 });
  }

  ranked.sort((a, b) => b.level - a.level);
  if (ranked.length === 0) return fallbackParent;

  const top = ranked[0].level;
  const tier = ranked.filter((r) => r.level === top);
  tier.sort((a, b) => {
    const ca = a.name.includes(' & ') ? 1 : 0;
    const cb = b.name.includes(' & ') ? 1 : 0;
    if (ca !== cb) return ca - cb;
    return a.name.length - b.name.length;
  });

  return tier[0].name;
}

/** Safe folder segment for Storage paths (`products/raya-import/{key}/…`). */
export function sanitizeFolderKey(urlKey: string): string {
  const s = urlKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return s || 'product';
}

/**
 * IM ZONE catalog title — derived from Raya title + parsed specs; not a verbatim copy.
 * Keeps brand, product type, measurable specs, and model suffix when present.
 */
export function rewriteProductName(originalName: string, specs: Record<string, string> = {}): string {
  let title = originalName.replace(/\s+/g, ' ').trim();
  if (!title) return '';

  const modelMatch = title.match(/\s-\s([A-Z0-9][A-Z0-9./]+(?:\.[A-Z0-9]+)*)\s*$/i);
  const trailingModel = modelMatch ? modelMatch[1].trim() : '';
  const head = modelMatch ? title.slice(0, modelMatch.index).trim() : title;

  let core = head
    .replace(/,\s*Black\s*$/i, '')
    .replace(/,\s*White\s*$/i, '')
    .replace(/,\s*Off\s+White\s*$/i, '')
    .replace(/,\s*Silver\s*$/i, '')
    .replace(/,\s*Red\s*$/i, '');

  core = core.replace(/,\s*(\d+\.?\d*)\s*Liter\b/gi, (_, n) => ` ${n}L`);
  core = core.replace(/\b(\d+\.?\d*)\s*Liter\b/gi, (_, n) => `${n}L`);
  core = core.replace(/,\s*(\d+)\s*Watt\b/gi, (_, w) => ` ${w}W`);
  core = core.replace(/\b(\d+)\s*Watt\b/gi, (_, w) => `${w}W`);
  core = core.replace(/\s*,\s*/g, ', ');
  core = core.replace(/^,\s*|,\s*$/g, '').trim();

  const typ = specs['Type'] || '';
  if (/espresso/i.test(typ) && /bean/i.test(JSON.stringify(specs).toLowerCase())) {
    core = core.replace(/\bEspresso\s+Coffee\s+Machine\b/gi, 'Automatic Espresso Machine');
  } else {
    core = core.replace(/\bEspresso\s+Coffee\s+Machine\b/gi, 'Espresso Machine');
  }

  core = core.replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').trim();

  // Kettle-style: "Brand Electric Kettle 1.7L 2200W"
  const kettleCap = specs['Capacity'] || specs['capacity'];
  if (/kettle/i.test(typ) || /kettle/i.test(core)) {
    const capM = core.match(/(\d+\.?\d*)L/i) || (kettleCap ? String(kettleCap).match(/(\d+\.?\d*)/) : null);
    const powM = core.match(/(\d+)W/i);
    const brandGuess = (specs['Brand'] || core.split(/\s+/)[0] || '').trim();
    if (capM && powM && brandGuess) {
      core = `${brandGuess} ${capM[1]}L Electric Kettle ${powM[1]}W`;
    }
  }

  if (trailingModel) {
    return `${core} - ${trailingModel}`.replace(/\s+/g, ' ').trim();
  }
  return core;
}

/** Short neutral storefront description built only from parsed factual spec lines (no Raya marketing prose). */
export function generateNeutralDescription(specs: Record<string, string>): string {
  if (!specs || Object.keys(specs).length === 0) return '';
  const typ = (specs['Type'] || specs['Product Type'] || '').trim();
  if (!typ) return '';
  const power = specs['Power'] || specs['Electric power'] || specs['power'] || '';
  const cap =
    specs['Capacity'] ||
    specs['Water Tank Capacity'] ||
    specs['Tank Capacity'] ||
    specs['volume'] ||
    '';
  const parts: string[] = [`${typ} intended for typical home use`];
  if (power) parts.push(`listed power ${power}`);
  if (cap) parts.push(`capacity ${cap}`);
  const sentence = parts.join(', ') + '.';
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function resolveGalleryFileUrl(primaryImageUrl: string | null, file: string): string {
  const trimmed = file.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    if (primaryImageUrl) {
      const u = new URL(primaryImageUrl);
      return `${u.origin}/media/catalog/product${trimmed}`;
    }
  } catch {
    /* fall through */
  }
  return `https://api-rayashop.freetls.fastly.net/media/catalog/product${trimmed}`;
}
