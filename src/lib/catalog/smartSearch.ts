/**
 * Storefront product search: normalization, typo/synonym expansion, lightweight fuzzy scoring.
 */
import { publicBrandLabel } from '@/lib/brandDisplay';
import type { Product } from '@/types';

/** Arabic letter normalization + tashkil removal (applied when query contains Arabic). */
export function normalizeArabic(text: string): string {
  if (!text) return '';
  return (
    text
      .toLowerCase()
      .replace(/\u0640/g, '')
      // normalize Arabic letters
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      // remove tashkil / combining marks commonly used as diacritics
      .replace(/[\u064B-\u065F\u0670]/g, '')
  );
}

const HAS_ARABIC = /[\u0600-\u06FF]/;

/**
 * Arabic → English glossary (keys normalized via synonymKeyArabicNormalize; longest phrases match first).
 * Expand carefully: short tokens use whole-word matching to avoid stray substring hits.
 */
export const ARABIC_SYNONYMS: Record<string, string> = {
  قلايه: 'air fryer',
  'قلايه هواء': 'air fryer',
  'اير فراير': 'air fryer',

  فرن: 'oven',
  'فرن كهرباء': 'oven',

  ميكرويف: 'microwave',
  مايكرويف: 'microwave',

  غلايه: 'kettle',
  غلاية: 'kettle',

  خلاط: 'blender',
  بلندر: 'blender',
  'هاند بلندر': 'hand blender',

  عجان: 'stand mixer',
  عجانه: 'stand mixer',

  مفرمه: 'food processor',
  مفرمة: 'food processor',

  شوايه: 'grill',
  شواية: 'grill',

  توستر: 'toaster',

  مكنسه: 'vacuum',
  مكنسة: 'vacuum',

  مكواه: 'iron',
  مكواة: 'iron',

  قهوه: 'coffee',
  قهوة: 'coffee',

  'ماكينة قهوة': 'coffee machine',
  'ماكينه قهوه': 'coffee machine',

  اسبرسو: 'espresso',
  اسبريسو: 'espresso',

  كبسولات: 'capsules',
  كبسولة: 'capsules',

  بن: 'coffee beans',

  سيشوار: 'hair dryer',
  'مجفف شعر': 'hair dryer',

  'مكواه شعر': 'hair straightener',
  'مكواة شعر': 'hair straightener',

  'ماكينة حلاقة': 'trimmer',
  حلاقه: 'trimmer',

  فيليبس: 'philips',
  فيلبس: 'philips',

  'بلاك اند ديكر': 'black decker',
  'بلاك ديكر': 'black decker',

  ديلونجي: 'delonghi',
  دلونجي: 'delonghi',
  كوفي: 'coffee',
  كابسول: 'capsules',
  اكسبريسو: 'espresso',
  اكسسوارات: 'accessories',
  إكسسوارات: 'accessories',
  'عناية شخصية': 'personal care',
  بوش: 'bosch',
  'قطع غيار': 'spare parts',
  'قطع الغيار': 'spare parts',
  كينوود: 'kenwood',
  براون: 'braun',
  تورنيدو: 'tornado',
  فريش: 'fresh',

  // Brand spellings customers type in Arabic
  'دي لونجي': 'delonghi',
  ديلونغي: 'delonghi',
  ديلونجى: 'delonghi',
  فلبس: 'philips',
  فيليبز: 'philips',
  بروان: 'braun',
  كنوود: 'kenwood',
  كينود: 'kenwood',
  بريفا: 'briva',
  بابليس: 'babyliss',
  'بيبي ليس': 'babyliss',
  بيبيليس: 'babyliss',
  'بلاك آند ديكر': 'black decker',
  'بلاك & ديكر': 'black decker',
  'بلاك اند دكر': 'black decker',
  'في جي ار': 'vgr',

  // Plurals and common product words
  مكاوي: 'iron',
  'مكاوي بخار': 'iron',
  'مكواة بخار': 'iron',
  خلاطات: 'blender',
  غلايات: 'kettle',
  كاتل: 'kettle',
  مكانس: 'vacuum',
  سشوار: 'hair dryer',
  سشوارات: 'hair dryer',
  استشوار: 'hair dryer',
  'ماكينات حلاقة': 'trimmer',
  'ماكينه حلاقه': 'trimmer',
  شيفر: 'shaver',
  تريمر: 'trimmer',
  'ازالة الشعر': 'epilator',
  'إزالة الشعر': 'epilator',
  ابيليتور: 'epilator',
  عصارة: 'juicer',
  عصاره: 'juicer',
  عصارات: 'juicer',
  'محضر طعام': 'food processor',
  'ماكينات قهوة': 'coffee machine',
  'مطحنة قهوة': 'coffee grinder',
  مطحنة: 'grinder',
  'صانعة سندوتشات': 'sandwich maker',
  سندوتش: 'sandwich',
  'فير فراير': 'air fryer',
  'ايرفراير': 'air fryer',
  'مكواة فرد': 'hair straightener',
  'فرد الشعر': 'hair straightener',
};

const ARABIC_SYNONYMS_RAW = ARABIC_SYNONYMS;

function synonymKeyArabicNormalize(keyOrQuery: string): string {
  const collapsed = collapseSearchWhitespace(normalizeDigitsForSearch(String(keyOrQuery ?? '')));
  if (!HAS_ARABIC.test(collapsed)) return collapseSearchWhitespace(collapsed.toLowerCase());
  return normalizeArabic(collapsed).replace(/\s+/g, ' ').trim();
}

const ARABIC_SYNONYMS_LOOKUP: Record<string, string> = (() => {
  const sorted = Object.entries(ARABIC_SYNONYMS_RAW).sort((left, right) => right[0].length - left[0].length);
  const out: Record<string, string> = {};
  for (const [ar, en] of sorted) {
    out[synonymKeyArabicNormalize(ar)] = en;
  }
  return out;
})();

/** Whole-word-ish match for single-token Arabic keys so e.g. "لبن" does not satisfy "بن". */
function includesArabicPhrase(remain: string, key: string): boolean {
  if (!key || !remain) return false;
  if (key.includes(' ')) return remain.includes(key);
  if (remain === key) return true;
  let start = 0;
  while (start < remain.length) {
    const idx = remain.indexOf(key, start);
    if (idx === -1) return false;
    const beforeOk = idx === 0 || remain[idx - 1] === ' ';
    const afterOk = idx + key.length >= remain.length || remain[idx + key.length] === ' ';
    if (beforeOk && afterOk) return true;
    start = idx + 1;
  }
  return false;
}

/** Longest-Arabic-phrase-first extraction of English equivalents (deterministic greedy). */
function extractEnglishWithRemainder(arLayer: string): { englishHits: string[]; remainder: string } {
  const keys = Object.keys(ARABIC_SYNONYMS_LOOKUP).sort((a, b) => b.length - a.length);
  const englishHits: string[] = [];
  let remain = synonymKeyArabicNormalize(arLayer).replace(/\s+/g, ' ').trim();
  let guard = 0;
  while (remain && guard++ < 32) {
    let hitKey: string | null = null;
    for (const key of keys) {
      if (key && includesArabicPhrase(remain, key)) {
        hitKey = key;
        break;
      }
    }
    if (!hitKey) break;
    englishHits.push(ARABIC_SYNONYMS_LOOKUP[hitKey] ?? '');
    remain = remain.replace(hitKey, ' ').replace(/\s+/g, ' ').trim();
  }
  return { englishHits: englishHits.filter(Boolean), remainder: remain.trim() };
}

/**
 * Queries to score independently; max score wins. Includes original + merged English when Arabic synonyms match.
 */
export function getSearchScoringVariants(raw: string): string[] {
  const t = collapseSearchWhitespace(String(raw ?? ''));
  if (!t) return [];
  const out: string[] = [t];
  if (!HAS_ARABIC.test(t)) return out;
  const layer = synonymKeyArabicNormalize(t);
  const { englishHits, remainder } = extractEnglishWithRemainder(layer);
  const enParts = englishHits.join(' ').trim();
  if (enParts && !out.includes(enParts)) out.push(enParts);

  /* Latin leftovers after stripping matched Arabic phrases (e.g. "philips قلايه" → philips). */
  const latinRemainder = remainder
    .replace(/[\u0600-\u06FF]+/g, ' ')
    .replace(/[^a-zA-Z0-9\s/+＋&.''’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (latinRemainder.length >= 2 && !out.includes(latinRemainder)) out.push(latinRemainder);

  return out;
}

export function normalizeDigitsForSearch(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

function decodeSearchHtmlEntities(input: string): string {
  return input
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

function stripLatinAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Trim ends and collapse Unicode whitespace runs to a single ASCII space — idempotent */
export function collapseSearchWhitespace(input: string): string {
  return String(input ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Lowercase, trim, punctuation stripped, Arabic normalized, light digit normalization,
 * common brand punctuation normalized (Kärcher, De’Longhi, Black+Decker).
 */
export function normalizeSearchText(text: string): string {
  let s = collapseSearchWhitespace(decodeSearchHtmlEntities(String(text ?? '')));
  s = s
    .replace(/â€™|â€˜|â€|Ã¢â‚¬â„¢|Ã¢â‚¬Ëœ|Ã¢â‚¬|\u201a\u00c2|\u00e2\u20ac\u2122/gi, "'")
    .replace(/\uFFFD/g, '');
  try {
    s = normalizeDigitsForSearch(s);
  } catch {
    /* non-Unicode env */
  }
  if (HAS_ARABIC.test(s)) {
    s = normalizeArabic(s);
  }
  s = stripLatinAccents(s);
  s = s.toLowerCase();
  s = s.replace(/black\s*([+＋]|&|and)\s*decker/gi, 'black decker');
  s = s.replace(/k[aä]rcher/gi, 'karcher');
  s = s.replace(/de\s*[`'’]?\s*longhi/gi, 'delonghi');
  s = s.replace(/deâ€™?\s*longhi/gi, 'delonghi');
  s = s.replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Ordered longest-first phrase replacements (on normalized space-separated text). */
const PHRASE_SYNONYMS: [RegExp, string][] = [
  [/de\s+longhi/g, 'delonghi'],
  [/microwave\s+oven/g, 'microwave'],
  [/black\s+and\s+decker/g, 'black decker'],
  [/black\s*&\s*decker/g, 'black decker'],
  [/air\s+frier/g, 'air fryer'],
  [/a?ir\s*frye?r/g, 'air fryer'],
  [/expresso/g, 'espresso'],
  [/nespreso/g, 'nespresso'],
  [/\bspare\s+parts?\b/g, 'spare parts'],
  [/personal\s+care/g, 'personal care'],
  [/coffee\s+machines?/g, 'coffee machine'],
];

/** Single-token → canonical token (after phrase pass). */
export const SEARCH_SYNONYMS: Record<string, string> = {
  philip: 'philips',
  phillips: 'philips',
  phlips: 'philips',
  delongi: 'delonghi',
  delongh: 'delonghi',
  delongy: 'delonghi',
  blackdecker: 'blackdecker',
  kenwod: 'kenwood',
  broun: 'braun',
  lavaza: 'lavazza',
  illyy: 'illy',
  breva: 'briva',
  brivia: 'briva',
  brawn: 'braun',
  bruan: 'braun',
  braunn: 'braun',
  philipps: 'philips',
  philps: 'philips',
  filips: 'philips',
  delonghy: 'delonghi',
  dlonghi: 'delonghi',
  kenwoood: 'kenwood',
  kenwud: 'kenwood',
  babylis: 'babyliss',
  babiliss: 'babyliss',
  shavers: 'shaver',
  trimmers: 'trimmer',
  epilators: 'epilator',
  blenders: 'blender',
  kettles: 'kettle',
  irons: 'iron',
  juicers: 'juicer',
  grinders: 'grinder',
  fryers: 'fryer',
  dryers: 'dryer',
  straighteners: 'straightener',
  machines: 'machine',
  processors: 'processor',
  qahwa: 'coffee',
  kahwa: 'coffee',
  ahwa: 'coffee',
  cofee: 'coffee',
  coffe: 'coffee',
  kofi: 'coffee',
  makana: 'machine',
  makina: 'machine',
  kapsolat: 'capsules',
  capsule: 'capsules',
  alat: 'accessories',
  adawat: 'accessories',
  ghalaya: 'kettle',
  katl: 'kettle',
  katel: 'kettle',
  nespreso: 'nespresso',
  dolcegusto: 'dolcegusto',
  karcher: 'karcher',
};

/** Compounds that expand to multiple tokens (post synonym map). */
const COMPOUND_TO_TOKENS: Record<string, string[]> = {
  blackdecker: ['black', 'decker'],
  airfryer: ['air', 'fryer'],
  dolcegusto: ['dolce', 'gusto'],
};

export type ExpandedSearchQuery = {
  rawTrim: string;
  /** normalizeSearchText(raw) */
  normalized: string;
  /** After phrase + token synonym + compound expansion */
  synonymExpanded: string;
  tokens: string[];
  /** True when pipeline changed beyond simple normalize */
  didExpand: boolean;
};

export function expandSearchQuery(raw: string): ExpandedSearchQuery {
  const rawTrim = collapseSearchWhitespace(raw);
  const normalized = normalizeSearchText(rawTrim);
  let working = normalized;
  for (const [re, rep] of PHRASE_SYNONYMS) {
    working = working.replace(re, rep);
  }
  let parts = working.split(/\s+/).filter(Boolean).map((t) => SEARCH_SYNONYMS[t] ?? t);
  const flat: string[] = [];
  for (const t of parts) {
    const exp = COMPOUND_TO_TOKENS[t];
    if (exp) flat.push(...exp);
    else flat.push(t);
  }
  const synonymExpanded = flat.join(' ');
  const didExpand = synonymExpanded !== normalized;
  return {
    rawTrim,
    normalized,
    synonymExpanded,
    tokens: flat,
    didExpand,
  };
}

export function collapseBrandSynonymsForSearch(blob: string): string {
  return normalizeSearchText(
    normalizeArabic(blob)
      .replace(/black\s*([+＋]|and|&)\s*decker/gi, 'black decker')
      .replace(/k[aä]rcher/gi, 'karcher')
      .replace(/de\s*[`'’]?\s*longhi/gi, 'delonghi'),
  );
}

function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  if (!left) return right.length;
  if (!right) return left.length;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = Array.from({ length: right.length + 1 }, () => 0);
  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    for (let j = 0; j <= right.length; j += 1) previous[j] = current[j];
  }
  return previous[right.length];
}

/** Canonical brand roots for fuzzy matching (normalized). */
const BRAND_ROOTS = [
  'philips',
  'delonghi',
  'kenwood',
  'braun',
  'black',
  'decker',
  'nespresso',
  'lavazza',
  'illy',
  'karcher',
  'tefal',
  'moulinex',
  'bosch',
  'panasonic',
  'samsung',
  'lg',
  'fresh',
  'tornado',
  'mienta',
  'dolce',
  'gusto',
  'briva',
];

const PRETTY_LABEL: Record<string, string> = {
  philips: 'Philips',
  delonghi: 'De’Longhi',
  kenwood: 'Kenwood',
  braun: 'Braun',
  bosch: 'Bosch',
  tornado: 'Tornado',
  fresh: 'Fresh',
  black: 'Black+Decker',
  decker: 'Black+Decker',
  'black decker': 'Black+Decker',
  nespresso: 'Nespresso',
  lavazza: 'Lavazza',
  illy: 'illy',
  karcher: 'Kärcher',
  espresso: 'Espresso',
  coffee: 'Coffee',
  'coffee machine': 'Coffee Machines',
  microwave: 'Microwave Oven',
  oven: 'Oven',
  vacuum: 'Vacuum Cleaner',
  'air fryer': 'Air Fryers',
  'spare parts': 'Spare Parts',
  accessories: 'Accessories',
  'personal care': 'Personal Care',
  briva: 'Briva',
  blender: 'Blender',
  'hand blender': 'Hand Blender',
  kettle: 'Kettle',
  air: 'Air Fryers',
  dolce: 'Dolce Gusto',
  toaster: 'Toaster',
  grill: 'Grill',
  iron: 'Iron',
  capsules: 'Capsules',
  'coffee beans': 'Coffee Beans',
  'hair dryer': 'Hair Dryer',
  'hair straightener': 'Hair Straightener',
  trimmer: 'Shaver / Trimmer',
  'food processor': 'Food Processor',
  'stand mixer': 'Stand Mixer',
};

function prettyCorrectionDisplay(expanded: string): string {
  const key = expanded.trim().toLowerCase();
  if (PRETTY_LABEL[key]) return PRETTY_LABEL[key]!;
  if (key === 'black decker' || (key.startsWith('black ') && key.includes('decker'))) return 'Black+Decker';
  if (key.includes('dolce') && key.includes('gusto')) return 'Dolce Gusto';
  return key
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => PRETTY_LABEL[w] ?? (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/**
 * Hint line above grid — non-blocking.
 */
export function getSearchQueryCorrection(raw: string): {
  labelEn: string;
  labelAr: string;
  mode: 'showing' | 'did_you_mean';
} | null {
  const q = String(raw ?? '').trim();
  if (!q) return null;

  /* Arabic typed query → show English-equivalent headline only (never raw-Arabic “correction”). */
  if (HAS_ARABIC.test(q)) {
    const layer = synonymKeyArabicNormalize(q);
    const englishMerged = extractEnglishWithRemainder(layer).englishHits.join(' ').trim();
    if (englishMerged.length) {
      const exFromEn = expandSearchQuery(englishMerged);
      const display = prettyCorrectionDisplay(exFromEn.synonymExpanded || exFromEn.normalized);
      return {
        labelEn: `Showing results for ${display}`,
        labelAr: `عرض النتائج لـ ${display}`,
        mode: 'showing',
      };
    }
  }

  const ex = expandSearchQuery(q);
  if (!ex.tokens.length) return null;
  const nq = ex.normalized;
  const sq = ex.synonymExpanded;
  const rawSuggestsExpansion =
    /expresso|phill|philip|phlip|delongi|nespreso|lavaza|kenwod|broun|airfyr|air\s+frier|cofee|coffe|illyy|dolcegusto|blackdecker|black\s+and\s+decker|microwave\s+oven/i.test(q);

  /** Arabic with no glossary hit: suppress hints that would echo Arabic tokens. */
  if (HAS_ARABIC.test(q) && (/[\u0600-\u06FF]/.test(sq) || /[\u0600-\u06FF]/.test(nq))) {
    if (nq === sq && !rawSuggestsExpansion && !ex.didExpand) return null;
  }

  if (nq === sq && !rawSuggestsExpansion && !ex.didExpand) return null;
  const display = prettyCorrectionDisplay(sq);
  const useShowing = ex.didExpand || rawSuggestsExpansion || nq !== sq;
  return {
    labelEn: useShowing ? `Showing results for ${display}` : `Did you mean ${display}?`,
    labelAr: useShowing ? `عرض النتائج لـ ${display}` : `هل تقصد ${display}؟`,
    mode: useShowing ? 'showing' : 'did_you_mean',
  };
}

function nameBlob(product: Product): string {
  return [
    product.name,
    product.nameAr,
    product.name_en,
    product.name_ar,
    product.shortDescription,
    product.shortDescriptionAr,
    product.compatibility,
  ]
    .filter(Boolean)
    .join(' ');
}

function categoryBlob(product: Product): string {
  return [
    product.category,
    product.categoryAr,
    product.categoryParent,
    product.subcategory,
    product.categorySlug?.replace(/-/g, ' '),
  ]
    .filter(Boolean)
    .join(' ');
}

function skuBlob(product: Product): string {
  return [product.sku, product.model, product.id].filter(Boolean).join(' ');
}

function wantsBeansIntent(tokens: string[], raw: string): boolean {
  const blob = `${raw} ${tokens.join(' ')}`.toLowerCase();
  return /\bbeans?\b|\bحبوب\b|ground\s+coffee|coffee\s+beans/i.test(blob);
}

function wantsEspressoGearIntent(tokens: string[], raw: string): boolean {
  const blob = `${raw} ${tokens.join(' ')}`.toLowerCase();
  return /\bespresso\b/.test(blob) && !/\bbeans?\b/i.test(blob);
}

function isVeryShortTokens(tokens: string[]): boolean {
  if (!tokens.length) return true;
  return tokens.every((t) => t.length <= 2);
}

/**
 * Score product for expanded query (+ raw for intent regexes).
 */
/** Max score over original Arabic query + glossary English expansion (+ Latin remainder). */
export function computeSmartSearchScoreWithVariants(rawQuery: string, product: Product): number {
  const variants = getSearchScoringVariants(rawQuery);
  if (!variants.length) return 0;
  const modelKey = normalizeSearchText(String(product.model ?? '')).replace(/\s+/g, '');
  let best = 0;
  let modelHit = false;
  for (const v of variants) {
    const s = computeSmartSearchScore(v, product);
    if (s > best) best = s;
    if (variants.length > 1 && modelKey.length >= 3) {
      const compact = normalizeSearchText(v).replace(/\s+/g, '');
      if (compact === modelKey || (compact.length >= 4 && /\d/.test(compact) && modelKey.includes(compact))) modelHit = true;
    }
  }
  // Mixed Arabic + model queries ("عصارة كينوود JE280"): the model-number variant must beat generic brand/category variants.
  return modelHit ? best + 400 : best;
}

export function computeSmartSearchScore(rawQuery: string, product: Product): number {
  const ex = expandSearchQuery(rawQuery);
  const tokens = ex.tokens;
  if (!tokens.length) return 0;

  const nameRaw = collapseBrandSynonymsForSearch(nameBlob(product));
  const catRaw = normalizeSearchText(categoryBlob(product));
  const skuNorm = normalizeSearchText(skuBlob(product)).replace(/\s+/g, '');
  const brandLabel = publicBrandLabel(product.brand) || '';
  const brandNorm = collapseBrandSynonymsForSearch(brandLabel).replace(/\s+/g, ' ').trim();
  const brandTokens = brandNorm.split(/\s+/).filter(Boolean);

  const nameJoined = nameRaw.replace(/\s+/g, '');
  const phrase = ex.synonymExpanded;
  const phraseCompact = phrase.replace(/\s+/g, '');

  let score = 0;

  const qComparable = normalizeSearchText(rawQuery);
  const nameComparable = normalizeSearchText(nameBlob(product));
  // A query equal to any single display name (English or Arabic) is an exact title match.
  const singleNames = [product.name, product.nameAr, product.name_en, product.name_ar].map((n) => normalizeSearchText(String(n ?? '')));
  if (qComparable.length >= 3 && (qComparable === nameComparable || singleNames.includes(qComparable))) score += 520;
  else if (qComparable.length >= 4 && (nameComparable.startsWith(`${qComparable} `) || singleNames.some((n) => n.startsWith(`${qComparable} `)))) score += 360;

  const modComparable = normalizeSearchText(String(product.model ?? '')).replace(/\s+/g, '');
  const queryModelComparable = normalizeSearchText(rawQuery).replace(/\s+/g, '');
  if (modComparable.length >= 2 && queryModelComparable.length >= 2 && modComparable === queryModelComparable) {
    score += 420;
  } else if (modComparable.length >= 4) {
    for (const qt of tokens) {
      const qtc = qt.replace(/\s+/g, '');
      if (qtc.length >= 4 && (modComparable === qtc || modComparable.includes(qtc) || qtc.includes(modComparable))) {
        score += 300;
        break;
      }
    }
  }

  /* +100 exact phrase in name */
  if (phrase.length >= 2 && (nameRaw.includes(phrase) || nameJoined.includes(phraseCompact))) {
    score += 100;
  }

  /* Brand exact / tokens contained +80 */
  let brandExact = false;
  if (brandNorm.length >= 2) {
    const brandCompact = brandNorm.replace(/\s+/g, '');
    if (phrase.includes(brandNorm) || phraseCompact.includes(brandCompact)) brandExact = true;
    else if (tokens.length && tokens.every((t) => brandNorm.includes(t) || brandCompact.includes(t))) brandExact = true;
    else if (
      tokens.length === 2
      && tokens[0] === 'black'
      && tokens[1] === 'decker'
      && brandNorm.includes('black')
      && brandNorm.includes('decker')
    ) {
      brandExact = true;
    }
    if (brandExact) score += 80;
  }

  /* Brand fuzzy ≤2 — once, only if no exact brand hit above */
  if (!brandExact && brandNorm.length >= 2) {
    let fuzzyHit = false;
    for (const qt of tokens) {
      if (qt.length < 4) continue;
      const needles = brandTokens.length ? brandTokens : [brandNorm.replace(/\s+/g, ' ')];
      for (const bt of needles) {
        if (bt.length < 2) continue;
        const d = levenshtein(qt, bt.replace(/\s+/g, ''));
        if (d <= 2) {
          fuzzyHit = true;
          break;
        }
      }
      if (!fuzzyHit) {
        for (const root of BRAND_ROOTS) {
          if (Math.abs(qt.length - root.length) > 3) continue;
          if (levenshtein(qt, root) <= 2 && (brandNorm.includes(root) || nameRaw.includes(root))) {
            fuzzyHit = true;
            break;
          }
        }
      }
      if (fuzzyHit) break;
    }
    if (fuzzyHit) score += 70;
  }

  /* Category / subcategory +60 once */
  if (tokens.some((qt) => qt.length >= 2 && catRaw.includes(qt))) score += 60;
  else if (phrase.length >= 3 && catRaw.includes(phrase)) score += 60;

  /* All tokens in name +50 */
  const nameTokens = nameRaw.split(/\s+/).filter(Boolean);
  if (tokens.length && tokens.every((qt) => nameRaw.includes(qt) || nameTokens.some((nt) => nt.includes(qt) || (nt.length >= 3 && qt.includes(nt))))) {
    score += 50;
  }

  /* SKU / model +45 */
  for (const qt of tokens) {
    if (qt.length >= 2 && skuNorm.includes(qt.replace(/\s+/g, ''))) score += 45;
  }

  const strictShort = isVeryShortTokens(tokens);
  for (const qt of tokens) {
    if (!qt.length) continue;
    for (const nt of nameTokens) {
      if (!nt.length) continue;
      if (strictShort && qt.length <= 2) {
        if (nt === qt || nt.startsWith(qt)) score += 15;
        continue;
      }
      if (qt.length <= 2 && !strictShort) continue; // stray 1-2 char words ("no", "v") in a longer query are noise
      if (nt === qt) score += 15;
      else if (nt.startsWith(qt) && qt.length >= 3) score += 15;
      else if (qt.length >= 3 && nt.length >= 3) {
        const d = levenshtein(qt, nt);
        if (d === 1 && qt.length >= 4) score += 12;
        else if (d === 2 && qt.length >= 6) score += 6;
      }
    }
  }

  /* Intent */
  if (wantsBeansIntent(tokens, rawQuery)) {
    if ((product.categoryParent ?? '') === 'Coffee') score += 55;
    if ((product.categoryParent ?? '') === 'Coffee Machines') score -= 45;
    if (/bean|ground|capsule|حبوب|مطحون/i.test(nameBlob(product))) score += 25;
  }
  if (wantsEspressoGearIntent(tokens, rawQuery)) {
    const leaf = normalizeSearchText(`${product.subcategory ?? ''} ${product.category ?? ''}`);
    if (/espresso|coffee\s*mach|machine/i.test(leaf)) score += 45;
    if ((product.categoryParent ?? '') === 'Coffee') score -= 15;
  }
  if (tokens.some((t) => t.includes('vacuum') || t === 'karcher') || /\bvacuum|مكنسة/i.test(rawQuery)) {
    if (/vacuum|cleaner|karcher|مكنسة/i.test(nameRaw + catRaw)) score += 40;
  }
  if (tokens.includes('air') && tokens.includes('fryer')) {
    if (/air\s*fry|fryer/i.test(catRaw + nameRaw)) score += 50;
  }

  /* Very short query: only prefix (2-char) / exact matches */
  if (isVeryShortTokens(tokens)) {
    const sensible = tokens.every((qt) => {
      if (qt.length <= 1) return nameTokens.some((nt) => nt === qt);
      if (qt.length === 2) {
        return nameTokens.some((nt) => nt === qt || nt.startsWith(qt)) || brandNorm.replace(/\s+/g, '').startsWith(qt);
      }
      return true;
    });
    // An exact model-number hit (e.g. "V-71") is trusted even though its tokens are short.
    if ((!sensible && score < 300) || score <= 0) return 0;
  }

  return score;
}

function compareByTieBreakers(a: Product, b: Product): number {
  const stockBoost = (p: Product) => (p.inStock || (p.stockCount ?? 0) > 0 ? 1 : 0);
  if (stockBoost(b) !== stockBoost(a)) return stockBoost(b) - stockBoost(a);

  const imgBoost = (p: Product) => (!(p.imagePlaceholderType ?? '').includes('missing') && !!(p.imageUrl ?? '').trim() ? 1 : 0);
  if (imgBoost(b) !== imgBoost(a)) return imgBoost(b) - imgBoost(a);

  const dealBoost = (p: Product) => (p.discountPercent > 0 ? 1 : 0);
  if (dealBoost(b) !== dealBoost(a)) return dealBoost(b) - dealBoost(a);

  const brandBoost = (p: Product) => (!!publicBrandLabel(p.brand)?.trim() ? 1 : 0);
  if (brandBoost(b) !== brandBoost(a)) return brandBoost(b) - brandBoost(a);

  return normalizeSearchText(a.name).localeCompare(normalizeSearchText(b.name));
}

export function compareSmartSearchProducts(query: string, a: Product, b: Product): number {
  const sa = computeSmartSearchScoreWithVariants(query, a);
  const sb = computeSmartSearchScoreWithVariants(query, b);
  if (sb !== sa) return sb - sa;
  return compareByTieBreakers(a, b);
}

function brandKey(label: string): string {
  return collapseBrandSynonymsForSearch(label).replace(/\s+/g, '');
}

/**
 * Catalogue brands the query names explicitly (exact, alias, or a small typo of a whole token).
 * "black" alone never means Black+Decker: multi-word brands need every word.
 */
export function detectQueryBrands(query: string, products: Product[]): Set<string> {
  const brands = new Set<string>();
  for (const p of products) {
    const label = publicBrandLabel(p.brand);
    if (label) brands.add(brandKey(label));
  }
  const hits = new Set<string>();
  for (const v of getSearchScoringVariants(query)) {
    const tokens = expandSearchQuery(collapseBrandSynonymsForSearch(v)).tokens;
    const compact = tokens.join('');
    Array.from(brands).forEach((key) => {
      if (key.length < 2 || hits.has(key)) return;
      if (tokens.includes(key) || (key.length >= 6 && compact.includes(key))) {
        hits.add(key);
        return;
      }
      for (const t of tokens) {
        if (t.length < 4 || /\d/.test(t) || Math.abs(t.length - key.length) > 1) continue;
        if (levenshtein(t, key) <= (key.length >= 7 ? 2 : 1)) {
          hits.add(key);
          return;
        }
      }
    });
  }
  return hits;
}

/**
 * Scores each product once; the sort only reads the cached score (re-scoring inside the comparator made large catalogues slow).
 * Ranking: exact model/SKU > exact name > brand + terms > partial > controlled typo matches. When the query names a
 * catalogue brand, only that brand's products are returned (unless none match). Weak fuzzy tails far below a strong
 * top hit are dropped so typo matches never crowd out real results.
 */
export function smartSearchProducts(products: Product[], query: string): Product[] {
  const trimmed = query.trim();
  if (!trimmed) return [...products];
  let scored = products
    .map((p) => ({ p, s: computeSmartSearchScoreWithVariants(trimmed, p) }))
    .filter((x) => x.s > 0);
  const brands = detectQueryBrands(trimmed, products);
  if (brands.size) {
    const inBrand = scored.filter((x) => brands.has(brandKey(publicBrandLabel(x.p.brand) || '')));
    if (inBrand.length) scored = inBrand;
  }
  const top = scored.reduce((m, x) => Math.max(m, x.s), 0);
  if (top >= 100) scored = scored.filter((x) => x.s >= 30 || x.s >= top * 0.25);
  return scored
    .sort((x, y) => (y.s !== x.s ? y.s - x.s : compareByTieBreakers(x.p, y.p)))
    .map((x) => x.p);
}
