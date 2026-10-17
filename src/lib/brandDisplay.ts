/** Brands never shown as manufacturer on storefront or public filters */

const NORMALIZE = (s: string) => s.trim().toLowerCase();

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

const DENYLIST = new Set(
  [
    'im zone',
    'raya',
    'cafelax',
    'arion',
    'arshia',
    'black & white',
    'elalfy',
    'الالفي',
    'el alfy',
    'el-alfy',
    '2b',
    '2 b',
    'banque misr',
    'valu',
    'aman',
    'contact',
    'installment',
    'payment',
    'nbe',
    'unknown',
    'home',
    'store',
    'original',
    'international warranty',
    // Noisy supplier/import entries
    'touch el-zenouki',
    'touch elzenoky',
    'touch elzenouki',
    'touch el zenouki',
    'toshibah',
    'toshiba h',
    'zenouki',
    'el-zenouki',
    'elzenoky',
  ].map((x) => NORMALIZE(x)),
);

export function isDeniedPublicBrand(brand: string | null | undefined): boolean {
  if (!brand?.trim()) return false;
  const decoded = decodeHtmlEntities(brand.trim());
  const norm = NORMALIZE(decoded);
  if (DENYLIST.has(norm)) return true;
  // Also check with hyphens/punctuation collapsed to spaces
  const collapsed = norm.replace(/[-_./\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (collapsed !== norm && DENYLIST.has(collapsed)) return true;
  return false;
}

/** Collapse importer mojibake + duplicate punctuation around apostrophe brands. */
function normalizeBrandPresentation(label: string): string {
  return label
    .replace(/â€™|â€˜|\uFFFD/g, "'")
    .replace(/^de\s*'?\s*longhi$/i, 'De’Longhi')
    .replace(/^de\s*â€™?\s*longhi$/i, 'De’Longhi');
}

/** Safe label for PDP / cards / JSON-LD — empty when suppressed */
export function publicBrandLabel(brand: string | null | undefined): string {
  if (!brand?.trim()) return '';
  const decoded = decodeHtmlEntities(brand.trim());
  const pretty = normalizeBrandPresentation(decoded);
  if (isDeniedPublicBrand(pretty)) return '';
  return pretty;
}

/**
 * Match key for filters & URL `brand=` (trim, lowercase, collapse spaces, decode entities, normalize ampersand forms).
 */
export function normalizeBrandFilterKey(label: string | null | undefined): string {
  if (!label?.trim()) return '';
  let t = decodeHtmlEntities(label.trim());
  t = t.replace(/\s+/g, ' ').trim().toLowerCase();
  t = t.replace(/\s*\+\s*/g, ' and ');
  t = t.replace(/\s*&\s*/g, ' and ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

/** Normalize DB string for persistence scripts */
export function sanitizeBrandForStore(raw: string | null | undefined): string {
  let t = (raw ?? '').trim().replace(/â€™|â€˜|\uFFFD/g, "'");
  if (!t) return '';
  if (isDeniedPublicBrand(t)) return '';
  if (/^im\s*zone$/i.test(t)) return '';
  if (/^(home|store|original|international warranty)$/i.test(t)) return '';
  if (/^black\s*(?:&|\+|and)\s*decker$/i.test(t)) return 'Black+Decker';
  if (/^delonghi$/i.test(t) || /^de['’]?longhi$/i.test(t) || /^de\s*â€™?\s*longhi$/i.test(t)) return 'De’Longhi';
  if (/^brivia$/i.test(t) || /^breva$/i.test(t)) return 'Briva';
  if (/^tornado$/i.test(t)) return 'Tornado';
  if (/^babyliss$/i.test(t)) return 'BaByliss';
  return t;
}
