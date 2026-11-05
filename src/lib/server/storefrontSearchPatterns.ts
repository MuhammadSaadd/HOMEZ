/**
 * Expanded search variants for storefront product-search API (server-only).
 */
import { expandSearchQuery, getSearchScoringVariants } from '@/lib/catalog/smartSearch';
import {
  adminSearchQueryVariants,
  collapseAdjacentDupLetters,
  normalizeArabicSearch,
  normalizeEnglishSearch,
} from '@/lib/server/adminCatalogSearchNormalize';

const HAS_ARABIC = /[\u0600-\u06FF]/;
const MODEL_LIKE_QUERY = /^[a-z0-9][a-z0-9._+\/-]{1,31}$/i;

/** Fix UTF-8 mojibake often seen in queries / legacy imports (Deâ€™Longhi). */
export function unwrapMojibakeApostropheArtifacts(s: string): string {
  return s
    .replace(/â€™|â€˜|â€|\u201a\u00c2|\u00e2\u20ac\u2122/gi, "'")
    .replace(/â€œ|â€/g, '"')
    .replace(/\uFFFD/g, '');
}

/** Unique DB stems for ilike OR — merges smart expansion + admin variants + typos. */
export function storefrontSearchQueryVariants(raw: string): string[] {
  const t = unwrapMojibakeApostropheArtifacts(raw).trim();
  if (!t) return [];
  const out = new Set<string>();
  // Preserve exact model punctuation for PostgREST. General text normalization turns
  // `V-102` into `v 102`, which cannot match a model stored with its hyphen.
  if (MODEL_LIKE_QUERY.test(t) && /\d/.test(t)) out.add(t.toLowerCase());
  const ex = expandSearchQuery(t);
  if (ex.rawTrim) out.add(normalizeEnglishSearch(ex.rawTrim));
  if (ex.normalized) out.add(ex.normalized);
  if (ex.synonymExpanded) out.add(ex.synonymExpanded);
  adminSearchQueryVariants(t).forEach((v) => out.add(v));
  const en = normalizeEnglishSearch(t);
  const ar = normalizeArabicSearch(t);
  if (en && en.length >= 5) out.add(collapseAdjacentDupLetters(en));
  if (ar && ar.length >= 5) out.add(collapseAdjacentDupLetters(ar));
  const compact = normalizeEnglishSearch(t.replace(/[^a-zA-Z0-9\s'’`/\-]/g, ' ')).replace(/\s+/g, '');
  if (compact.length >= 5 && /^[a-z]/i.test(compact)) out.add(compact.slice(0, Math.min(compact.length, 12)));
  if (HAS_ARABIC.test(t) && ar.length >= 4) {
    const trim1 = ar.slice(0, -1);
    if (trim1.length >= 3) out.add(trim1);
  }
  if (HAS_ARABIC.test(t) && ar) {
    // The database prefilter is a plain substring match, so send the common spelling forms that the ranking
    // step treats as equal: word-initial alef with hamza (أ/إ) and final ة/ى written as ه/ي (or the reverse).
    arabicSpellingForms(ar).forEach((v) => out.add(v));
  }
  out.delete('');
  // Spelling forms go first so they survive callers that keep only the first few variants.
  const forms = HAS_ARABIC.test(t) && ar ? arabicSpellingForms(ar) : [];
  // English equivalents of Arabic phrases (e.g. "إزالة الشعر" -> epilator) are what the ranking step scores, so the
  // prefilter must fetch them too; otherwise names written without the article ("إزالة شعر") are never candidates.
  const english = HAS_ARABIC.test(t)
    ? getSearchScoringVariants(t).slice(1).map((v) => normalizeEnglishSearch(v)).filter((v) => v.length >= 3)
    : [];
  return Array.from(new Set([...forms.slice(0, 3), ...english, ...Array.from(out)])).filter(Boolean);
}

/** Alternative Arabic spellings of a normalized query (bare alef, ه, ي) as commonly written in product names. */
export function arabicSpellingForms(normalized: string): string[] {
  const words = normalized.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hamza = words.map((w) => (w.startsWith('ا') && w.length > 2 && !w.startsWith('ال') ? `أ${w.slice(1)}` : w)).join(' ');
  const kasra = words.map((w) => (w.startsWith('ا') && w.length > 2 && !w.startsWith('ال') ? `إ${w.slice(1)}` : w)).join(' ');
  const taMarbuta = words.map((w) => (w.length > 2 && w.endsWith('ه') ? `${w.slice(0, -1)}ة` : w)).join(' ');
  const yaa = words.map((w) => (w.length > 2 && w.endsWith('ي') ? `${w.slice(0, -1)}ى` : w)).join(' ');
  const both = words.map((w) => {
    let x = w;
    if (x.startsWith('ا') && x.length > 2 && !x.startsWith('ال')) x = `أ${x.slice(1)}`;
    if (x.length > 2 && x.endsWith('ه')) x = `${x.slice(0, -1)}ة`;
    return x;
  }).join(' ');
  return Array.from(new Set([normalized, hamza, taMarbuta, both, kasra, yaa])).filter((v) => v !== normalized);
}
