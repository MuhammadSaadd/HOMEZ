/**
 * Admin catalog search normalization (English + Arabic) for server-side filtering.
 */

const AR_DIACRITIC = /[\u064B-\u065F\u0670]/g;
const HAS_ARABIC = /[\u0600-\u06FF]/;

/** Escape `%` and `_` for PostgREST `ilike` patterns. Backslashes doubled. */
export function escapeIlikePattern(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/** Repair common UTF-8 mojibake in queries and legacy DB text (Deâ€™Longhi → De'Longhi). */
export function repairSearchMojibake(input: string): string {
  return input
    .replace(/â€™|â€˜|â€|\u201a\u00c2|\u00e2\u20ac\u2122/gi, "'")
    .replace(/â€œ|â€/g, '"')
    .replace(/\uFFFD/g, '');
}

/** Decode numeric/basic HTML entities in search phrases (helps match dirty DB imports). */
function decodeHtmlEntitiesSearch(s: string): string {
  return s
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

export function normalizeEnglishSearch(input: string): string {
  let t = decodeHtmlEntitiesSearch(repairSearchMojibake(String(input ?? '')));
  t = t
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
  /** Strip punctuation glue tokens for ilike stems (keep apostrophe-friendly brand words). */
  t = t.replace(/[^\sa-z0-9\u0600-\u06ff+.]+/gi, ' ').replace(/\s+/g, ' ').trim();
  return t;
}

/** Arabic-friendly normalization for search matching. */
export function normalizeArabicSearch(input: string): string {
  let t = input.replace(/\u0640/g, '');
  t = t.replace(/[\u0622\u0623\u0625]/g, '\u0627');
  t = t.replace(/\u0629/g, '\u0647');
  t = t.replace(/\u0649/g, '\u064A');
  t = t.replace(/\u06CC/g, '\u064A');
  t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(AR_DIACRITIC, '');
  return normalizeEnglishSearch(t);
}

/** Arabic \u2192 English synonym lookup for DB search (ensures Arabic queries hit English-stored columns). */
const AR_TO_EN_DB: Record<string, string> = {
  '\u0642\u0647\u0648\u0647': 'coffee',
  '\u0642\u0647\u0648\u0629': 'coffee',
  '\u0643\u0648\u0641\u064a': 'coffee',
  '\u0643\u0648\u0641\u0649': 'coffee',
  '\u0643\u0628\u0633\u0648\u0644\u0627\u062A': 'capsules',
  '\u0643\u0628\u0633\u0648\u0644\u0647': 'capsules',
  '\u0627\u0633\u0628\u0631\u064A\u0633\u0648': 'espresso',
  '\u0627\u0633\u0628\u0631\u0633\u0648': 'espresso',
  '\u0645\u0627\u0643\u064A\u0646\u0629 \u0642\u0647\u0648\u0629': 'coffee machine',
  '\u0645\u0627\u0643\u064A\u0646\u0647 \u0642\u0647\u0648\u0647': 'coffee machine',
  '\u0642\u0644\u0627\u064A\u0647': 'air fryer',
  '\u0642\u0644\u0627\u064A\u0629': 'air fryer',
  '\u0642\u0644\u0627\u064A\u0647 \u0647\u0648\u0627\u0626\u064A\u0647': 'air fryer',
  '\u0642\u0644\u0627\u064A\u0629 \u0647\u0648\u0627\u0626\u064A\u0629': 'air fryer',
  '\u0627\u064A\u0631 \u0641\u0631\u0627\u064A\u0631': 'air fryer',
  '\u0641\u0631\u0646': 'oven',
  '\u0645\u064A\u0643\u0631\u0648\u064A\u0641': 'microwave',
  '\u0645\u0627\u064A\u0643\u0631\u0648\u064A\u0641': 'microwave',
  '\u063A\u0644\u0627\u064A\u0647': 'kettle',
  '\u063A\u0644\u0627\u064A\u0629': 'kettle',
  '\u062E\u0644\u0627\u0637': 'blender',
  '\u0645\u0643\u0646\u0633\u0647': 'vacuum',
  '\u0645\u0643\u0646\u0633\u0629': 'vacuum',
  '\u0645\u0643\u0648\u0627\u0647': 'iron',
  '\u0645\u0643\u0648\u0627\u0629': 'iron',
  '\u0642\u0637\u0639 \u063A\u064A\u0627\u0631': 'spare parts',
  '\u0642\u0637\u0639 \u0627\u0644\u063A\u064A\u0627\u0631': 'spare parts',
  '\u0639\u0646\u0627\u064A\u0629 \u0634\u062E\u0635\u064A\u0629': 'personal care',
  '\u0639\u0646\u0627\u064A\u0647 \u0634\u062E\u0635\u064A\u0647': 'personal care',
  '\u0633\u064A\u0634\u0648\u0627\u0631': 'hair dryer',
  '\u0645\u062C\u0641\u0641 \u0634\u0639\u0631': 'hair dryer',
  '\u0628\u0646': 'coffee beans',
  '\u062D\u0628\u0648\u0628 \u0642\u0647\u0648\u0629': 'coffee beans',
  '\u0641\u064A\u0644\u064A\u0628\u0633': 'philips',
  '\u0641\u064A\u0644\u0628\u0633': 'philips',
  '\u062F\u064A\u0644\u0648\u0646\u062C\u064A': 'delonghi',
  '\u062F\u0644\u0648\u0646\u062C\u064A': 'delonghi',
  '\u0625\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062A': 'accessories',
  '\u0627\u0643\u0633\u0633\u0648\u0627\u0631\u0627\u062A': 'accessories',
  '\u0643\u0627\u0628\u0633\u0648\u0644': 'capsules',
  '\u0627\u0643\u0633\u0628\u0631\u064A\u0633\u0648': 'espresso',
  '\u0643\u064A\u0646\u0648\u0648\u062F': 'kenwood',
  '\u0628\u0631\u0627\u0648\u0646': 'braun',
  '\u0628\u0648\u0634': 'bosch',
  '\u062A\u0648\u0631\u0646\u064A\u062F\u0648': 'tornado',
};

function arabicToEnglishExpansion(norm: string): string | null {
  for (const [arKey, enVal] of Object.entries(AR_TO_EN_DB)) {
    const normKey = normalizeArabicSearch(arKey);
    if (norm.includes(normKey)) return enVal;
  }
  return null;
}

/** Unique search variants (Latin + Arabic-shaped) for OR ilike matching. */
export function collapseAdjacentDupLetters(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

export function adminSearchQueryVariants(raw: string): string[] {
  const t = repairSearchMojibake(raw).trim();
  if (!t) return [];
  const en = normalizeEnglishSearch(t);
  const ar = normalizeArabicSearch(t);
  const out = new Set<string>();
  if (en) out.add(en);
  if (en.length >= 5) out.add(collapseAdjacentDupLetters(en));
  if (ar && ar !== en) out.add(ar);
  if (ar.length >= 5) out.add(collapseAdjacentDupLetters(ar));
  // When query is Arabic, also add English equivalent so English-stored columns get hit
  if (HAS_ARABIC.test(t)) {
    const enExpansion = arabicToEnglishExpansion(ar || en);
    if (enExpansion) {
      out.add(enExpansion);
      if (enExpansion === 'delonghi') {
        out.add('longhi');
        out.add('de longhi');
      }
    }
  }
  // Brand/name normalizations
  const brandNorm = en
    .replace(/de\s*'?\s*longhi/gi, 'delonghi')
    .replace(/deâ€™?\s*longhi/gi, 'delonghi')
    .replace(/\bdelongh(?:i)?\b/gi, 'delonghi')
    .replace(/de\s*longhi/gi, 'delonghi')
    .replace(/black\s*(?:&|\+|and)\s*decker/gi, 'black decker')
    .replace(/k[a\u00E4]rcher/gi, 'karcher');
  if (brandNorm !== en) out.add(brandNorm);
  if (brandNorm === 'delonghi' || brandNorm.includes('delonghi')) {
    out.add('longhi');
    out.add('de longhi');
  }
  const francoNorm = en
    .replace(/\b(?:qahwa|kahwa|ahwa|kofi)\b/gi, 'coffee')
    .replace(/\b(?:makana|makina)\b/gi, 'machine')
    .replace(/\bkapsolat\b/gi, 'capsules')
    .replace(/\b(?:alat|adawat)\b/gi, 'accessories')
    .replace(/\b(?:ghalaya|katl|katel)\b/gi, 'kettle');
  if (francoNorm !== en) out.add(francoNorm);
  if (/\bexpresso\b/i.test(en)) out.add(en.replace(/\bexpresso\b/gi, 'espresso'));
  if (/\bacs{1,2}essories\b/i.test(en)) out.add(en.replace(/\bacs{1,2}essories\b/gi, 'accessories'));
  return Array.from(out);
}

/** Safe columns for storefront / anon search (no import or reference metadata). */
export const STOREFRONT_SEARCH_COLUMNS = [
  'name',
  'name_en',
  'name_ar',
  'brand',
  'category',
  'category_ar',
  'category_parent',
  'subcategory',
  'model',
  'sku',
  'compatibility',
] as const;

/** Admin-only text fields (never used in public search OR clauses). */
export const ADMIN_ONLY_SEARCH_COLUMNS = [
  'reference_url',
  'source_original_name',
] as const;

export const ADMIN_SEARCH_COLUMNS = [...STOREFRONT_SEARCH_COLUMNS, ...ADMIN_ONLY_SEARCH_COLUMNS] as const;

/** Columns searched with per-token fragments when query has multiple words (most relevant for recall). */
const TOKEN_SEARCH_COLUMNS: readonly string[] = ['name', 'name_ar', 'name_en', 'brand', 'model', 'compatibility'];

/** PostgREST `.or()` clause fragments: `col.ilike.%pat%`
 *  For multi-word patterns also generates per-token fragments on priority columns to improve recall.
 */
export function buildProductSearchOrFragments(
  patterns: string[],
  columns: readonly string[] = STOREFRONT_SEARCH_COLUMNS,
): string[] {
  const fragments: string[] = [];
  const seen = new Set<string>();

  function push(frag: string) {
    if (!seen.has(frag)) {
      seen.add(frag);
      fragments.push(frag);
    }
  }

  for (const p of patterns) {
    if (!p) continue;
    const esc = escapeIlikePattern(p);
    if (!esc) continue;
    // Full-phrase fragment on all columns
    for (const col of columns) {
      push(`${col}.ilike.%${esc}%`);
    }
    // Per-token fragments on priority columns for multi-word queries
    const tokens = p.split(/\s+/).filter((t) => t.length >= 3);
    if (tokens.length >= 2) {
      for (const tok of tokens) {
        const tokEsc = escapeIlikePattern(tok);
        if (!tokEsc) continue;
        for (const col of TOKEN_SEARCH_COLUMNS) {
          if (!columns.includes(col)) continue;
          push(`${col}.ilike.%${tokEsc}%`);
        }
      }
    }
  }
  return fragments;
}

export function isUuidLike(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s.trim());
}

export type AdminCatalogStatus =
  | 'all'
  | 'public_live'
  | 'needs_approval'
  | 'missing_image'
  | 'missing_price'
  | 'archived_hidden';
