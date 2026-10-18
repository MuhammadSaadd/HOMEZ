/**
 * Expanded search variants for storefront product-search API (server-only).
 */
import { expandSearchQuery } from '@/lib/catalog/smartSearch';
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
  out.delete('');
  return Array.from(out);
}
