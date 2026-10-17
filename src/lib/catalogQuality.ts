/**
 * Demo detection and heuristic image/catalog-audit signals (rule-based URL + metadata).
 * Not pixel analysis — admin reviews suggested flags before bulk actions.
 */

import type { Product } from '@/types';
import { normalizeDedupeName } from '@/lib/catalogCsv';

/** Lower = likely demo / storefront placeholder styling */
const PLACEHOLDER_IMAGE_URL_PATTERNS = [
  /placeholder/i,
  /via\.placeholder/i,
  /dummyimage/i,
  /picsum/i,
  /unsplash/i,
  /(?:^|\/)blob:/i,
  /grid(?:-|_)image/i,
  /sprite/i,
  /logo[-_]banner/i,
  /sale[-_]banner/i,
  /banner[-_]promo/i,
  /\.svg(\?|$)/i,
  /_\d+x\d+(?:@\d+x)?(?:\.webp|\.png|\.jpg)/i,
  /(?:w|width)=\d{1,2}(?:\D|$)/i,
];

/** IM ZONE storefront grid / marketing art used as catalogue images */
const IMZONE_PLACEHOLDER_STYLE = [/im.?zone[^\n]{0,40}(?:hero|landing|backdrop|pattern|splash|marketing)/i, /^\/(?:public\/)?_next/i];

/** Stock / watermark / promo sources */
const THIRD_PARTY_WATERMARK_HINTS = [/shutterstock|gettyimages|depositphotos|123rf/i, /watermark|\bwm\b/i];

const LIFESTYLE_HINTS = [/\blifestyle\b/i, /living[-_]room|\bhands?\b|\bholding\b|\bpeople\b|\bmodel\b(?![\w-])/i];

const WARRANTY_BADGE_URL_HINT = [/\bwarranty\b.*\.(png|webp|jpg)/i, /\bbadge\b.*\.(png|webp)/i];

const PROMO_COPY_URL_HINT = [/%[\d-]+(?:\s|%20)?off|black[-_]friday|flash[-_]sale|\bsale\b.*banner/i];

const LOW_RES_DIMENSION_HINT = [/[_-](?:16|24|32|40|48|60|80|96|100)x(?:16|24|32|48|60)\b/i, /\bthumb(?:nail)?\b/i];

const PLACEHOLDER_DESCRIPTION_SNIPPETS = [
  /\blorem\b/i,
  /\bproduct\s+description\s+here\b/i,
  /\bdescription\s+goes\s+here\b/i,
  /\bاضف\s+الوصف/i,
  /\bنص\s+تجريبي\b/i,
  /^short\s+copy\s*:?$/i,
];

// --- Image weighted audit (tier points; heuristic only)

const WEIGHT_MISSING_IMAGE = 100;
const WEIGHT_PLACEHOLDER_DOMAIN_PATH = 90;
const WEIGHT_WATERMARK_PROMO_BADGE_TERMS = 70;
const WEIGHT_LIFESTYLE_SCENE_TERMS = 50;
const WEIGHT_THUMB_LOWRES_TERMS = 40;
const WEIGHT_MARKETPLACE_CDN_SUSPICIOUS = 20;
const BONUS_CLEAN_PRODUCT_CDN = -20;

/** Single placeholder / fake-image hosts or obvious non-product URIs (+90 once) */
const PLACEHOLDER_OR_FAKE_MEDIA = new RegExp(
  [
    'via\\.placeholder',
    'dummyimage\\.com',
    'picsum\\.photos',
    'placehold\\.co',
    'placekitten\\.com',
    '^data:image/',
    '^blob:',
    '\\bunsplash\\.com',
    '\\bplaceholder\\b',
  ].join('|'),
  'i',
);

/** Warranty / marketing / overlay keywords in path or query (+70 once) */
const BADGE_WATERMARK_PROMO_RE = new RegExp(
  [
    'watermark',
    '[\\/_-]logo[\\/_-]',
    '\\blogo[_-]overlay',
    '[\\/_-]badge[\\/_-]',
    '\\bwarranty(?:[-_]badge)?',
    '[\\/_-]banner[\\/_-]',
    '\\bpromo[-_]',
    '\\boverlay\\b',
    'flash[-_]sale',
    '%\\s?off\\b',
  ].join('|'),
  'i',
);

/** Lifestyle / stock-photo style (+50 once; avoid firing on benign product names alone) */
const LIFESTYLE_SCENE_RE = new RegExp(
  [
    '\\blifestyle\\b',
    '\\bhuman\\b',
    '\\bhands?\\b',
    '\\bholding\\b',
    '\\bperson\\b',
    '\\bpeople\\b',
    '\\bin[-_]?kitchen\\b',
    '\\bkitchen\\sscene',
    'living[-_]room',
    '\\bstudio\\s+shot',
    '\\b(?:stock|banner)[-_]photo',
    '\\bec\\d+p',
    'model[-_]release',
    '\\bwearing\\b',
  ].join('|'),
  'i',
);

/** Thumbnail / tiny asset hints (+40 once) */
const THUMB_LOWRES_RE = new RegExp(
  [
    'thumb(?:nail|s)?[-_\\/]',
    '[-_]mini(?:ature)?[-_\\/]',
    '[-_]tiny[-_\\/]',
    '[-_]xs[-_\\/]',
    '[_\\-](?:\\d{1,3})x(?:\\d{1,3})(?:-\\d+)?\\.\\w{2,4}(?:\\?|$)',
    '[?&]w=(?:16|24|32|40|48|56|64|72|80|96|100)(?:&|$)',
    '[?&]h=(?:16|24|32|40|48|56|64|72|80)(?:&|$)',
    '\\bq=(?:65|75)\\b',
    'low[_-]?res',
  ].join('|'),
  'i',
);

/** Large CDNs often used by marketplaces — suspicious when combined with tiny dimensions / commerce tokens (+20 once) */
const MARKETPLACE_CDN_RE = /\b(?:cloudfront\.net|amazonaws\.com|akamai|imgix\.net)\b/i;
const MARKETPLACE_SUSPICIOUS_SUFFIX_RE = /(?:_ac_sx|_sy|offering|offering_id|merchant|listing)[^?&]{0,40}$|[?&]w=\d{1,2}(?:[^\d]|$)/i;

/** Clean storefront / catalogue product imagery (-20 once) */
const CLEAN_PRODUCT_IMAGE_RE = new RegExp(
  [
    '/product-images/',
    '/catalogs/',
    'imzone',
    '\\b(?:cdn\\.shop|img\\.|^https?:\\/\\/[^\\/]*product[^\\/]*)',
    '\\bclean[_-]?source',
    '\\bstudio[_-]?product',
    'white[_-]?background',
  ].join('|'),
  'i',
);

/** Optional DB column `image_flags` on raw rows — not declared on Product; read safely */
function readStoredImageFlags(product: Product): string[] {
  const row = product as unknown as Record<string, unknown>;
  const raw = row.image_flags ?? row.imageFlags;
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x).trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

export type ImageAuditStatus = 'rejected' | 'needs_review' | 'clean';

export interface AuditProductImageResult {
  image_status: ImageAuditStatus;
  /** Human-readable audit line for `image_quality` column */
  image_quality: string;
  needs_review: boolean;
  /** Machine-friendly flags (also suitable for `image_flags` JSON column when present) */
  image_flags: string[];
  image_score: number;
}

function pushOnce(flags: string[], seen: Set<string>, code: string, label: string) {
  if (seen.has(code)) return;
  seen.add(code);
  flags.push(label);
}

/**
 * Weighted image audit (URL + optional `imageQuality` text). No vision/OCR.
 * score >= 90 → rejected, score >= 50 → needs_review, else clean.
 */
export function auditProductImage(product: Product): AuditProductImageResult {
  const url = (product.imageUrl || '').trim();
  const iq = (product.imageQuality || '').toLowerCase();
  const hayUrl = url.toLowerCase();
  const hayAll = `${url}\n${iq}`;

  const image_flags: string[] = [];
  const seen = new Set<string>();
  let score = 0;

  if (!url) {
    score += WEIGHT_MISSING_IMAGE;
    pushOnce(image_flags, seen, 'missing_image', 'missing_image');
  } else {
    if (PLACEHOLDER_OR_FAKE_MEDIA.test(url) || PLACEHOLDER_OR_FAKE_MEDIA.test(iq)) {
      score += WEIGHT_PLACEHOLDER_DOMAIN_PATH;
      pushOnce(image_flags, seen, 'placeholder_domain', 'placeholder_domain_path');
    } else {
      let placeholderHit = false;
      for (const re of PLACEHOLDER_IMAGE_URL_PATTERNS) {
        if (re.test(hayUrl)) {
          placeholderHit = true;
          break;
        }
      }
      if (!placeholderHit) {
        for (const re of IMZONE_PLACEHOLDER_STYLE) {
          if (re.test(url)) {
            placeholderHit = true;
            break;
          }
        }
      }
      if (placeholderHit) {
        score += WEIGHT_PLACEHOLDER_DOMAIN_PATH;
        pushOnce(image_flags, seen, 'placeholder_domain', 'placeholder_domain_path');
      }
    }

    const marketingOverlay =
      BADGE_WATERMARK_PROMO_RE.test(hayAll)
      || THIRD_PARTY_WATERMARK_HINTS.some((re) => re.test(hayAll))
      || WARRANTY_BADGE_URL_HINT.some((re) => re.test(hayAll))
      || PROMO_COPY_URL_HINT.some((re) => re.test(hayAll));
    if (marketingOverlay) {
      score += WEIGHT_WATERMARK_PROMO_BADGE_TERMS;
      pushOnce(image_flags, seen, 'wm_promo', 'watermark_or_promo_or_badge_terms');
    }

    if (LIFESTYLE_SCENE_RE.test(hayAll) || LIFESTYLE_HINTS.some((re) => re.test(hayAll))) {
      score += WEIGHT_LIFESTYLE_SCENE_TERMS;
      pushOnce(image_flags, seen, 'lifestyle', 'lifestyle_or_human_scene_terms');
    }

    if (THUMB_LOWRES_RE.test(hayAll) || LOW_RES_DIMENSION_HINT.some((re) => re.test(hayAll))) {
      score += WEIGHT_THUMB_LOWRES_TERMS;
      pushOnce(image_flags, seen, 'thumb', 'thumbnail_or_lowres_terms');
    }

    if (MARKETPLACE_CDN_RE.test(url) && MARKETPLACE_SUSPICIOUS_SUFFIX_RE.test(url)) {
      score += WEIGHT_MARKETPLACE_CDN_SUSPICIOUS;
      pushOnce(image_flags, seen, 'cdn_sus', 'marketplace_cdn_suspicious_suffix');
    }

    if (CLEAN_PRODUCT_IMAGE_RE.test(url)) {
      score += BONUS_CLEAN_PRODUCT_CDN;
      pushOnce(image_flags, seen, 'clean_cdn', 'clean_product_cdn_bonus');
    }
  }

  score = Math.max(0, Math.round(score));

  let image_status: ImageAuditStatus = 'clean';
  if (score >= 90) image_status = 'rejected';
  else if (score >= 50) image_status = 'needs_review';

  const needs_review = score >= 50;

  const stored = readStoredImageFlags(product);
  const mergedFlags = Array.from(new Set([...image_flags, ...stored]));

  const image_quality = [
    `score=${score}`,
    `status=${image_status}`,
    mergedFlags.length ? `flags=${mergedFlags.join('|')}` : '',
  ]
    .filter(Boolean)
    .join('; ');

  return {
    image_status,
    image_quality,
    needs_review,
    image_flags: mergedFlags,
    image_score: score,
  };
}

export type DemoSkipReason =
  | 'im_zone_generic_brand'
  | 'placeholder_image_url'
  | 'placeholder_or_grid_style'
  | 'duplicate_demo_name'
  | 'generic_demo_title'
  | 'placeholder_description';

export interface DemoAssessment {
  reasons: DemoSkipReason[];
  detail: string[];
}

/** Flag names that look like the classic Kettle demo SKU */
export const DEMO_NAME_EXACT_PATTERNS = [/^tefal\s+kettle$/i, /^electric\s+kettle\s*$/i, /^coffee\s+maker\s*$/i];

function classifyImageUrl(url: string): { tags: string[] } {
  const lower = url.toLowerCase().trim();
  const tags: string[] = [];

  PLACEHOLDER_IMAGE_URL_PATTERNS.forEach((re, i) => {
    if (re.test(lower)) tags.push(`placeholder_url_pat_${i}`);
  });
  IMZONE_PLACEHOLDER_STYLE.forEach((re, i) => {
    if (re.test(lower)) tags.push(`imzone_art_${i}`);
  });
  THIRD_PARTY_WATERMARK_HINTS.forEach((re, i) => {
    if (re.test(lower)) tags.push(`watermark_${i}`);
  });
  WARRANTY_BADGE_URL_HINT.forEach((re, i) => {
    if (re.test(lower)) tags.push(`warranty_art_${i}`);
  });
  PROMO_COPY_URL_HINT.forEach((re, i) => {
    if (re.test(lower)) tags.push(`promo_${i}`);
  });
  LIFESTYLE_HINTS.forEach((re, i) => {
    if (re.test(lower)) tags.push(`lifestyle_${i}`);
  });
  LOW_RES_DIMENSION_HINT.forEach((re, i) => {
    if (re.test(lower)) tags.push(`low_res_${i}`);
  });

  return { tags };
}

function isGenericDemoTitle(name: string): boolean {
  return DEMO_NAME_EXACT_PATTERNS.some((re) => re.test(name.trim()));
}

function hasPlaceholderDescription(desc: string): boolean {
  const d = desc.trim().toLowerCase();
  if (!d) return false;
  return PLACEHOLDER_DESCRIPTION_SNIPPETS.some((re) => re.test(desc));
}

/**
 * Assess whether a catalog row looks like seeded demo content.
 */
export function assessDemoProduct(
  product: Product,
  nameCounts: Record<string, number>,
): DemoAssessment {
  const reasons: DemoSkipReason[] = [];
  const detail: string[] = [];

  const name = product.name_en || product.name || '';
  const nm = normalizeDedupeName(name);
  const img = (product.imageUrl || '').trim();
  const desc = [product.description, product.shortDescription].filter(Boolean).join(' ');

  if (nm && nameCounts[nm] > 1) {
    const dupLooksLikeSeed =
      /(^|\s)(tefal\s+kettle|electric\s+kettle|coffee\s+maker)(\s|$)/i.test(name.trim())
      || product.brand === 'IM ZONE'
      || isGenericDemoTitle(name);
    if (dupLooksLikeSeed) {
      reasons.push('duplicate_demo_name');
      detail.push(`Duplicate normalized name (${nameCounts[nm]} matches): "${nm}"`);
    }
  }

  if (product.brand === 'IM ZONE') {
    reasons.push('im_zone_generic_brand');
    detail.push('Brand is generic IM ZONE (placeholder catalog brand).');
  }

  if (img) {
    const { tags } = classifyImageUrl(img);
    if (tags.some((t) => t.startsWith('placeholder_url') || t.startsWith('imzone_art'))) {
      reasons.push('placeholder_or_grid_style');
      detail.push(...tags.slice(0, 4).map((t) => `Image URL signal: ${t}`));
    } else if (tags.length > 0) {
      detail.push(...tags.slice(0, 3).map((t) => `Image URL heuristic: ${t}`));
      if (tags.length >= 2) reasons.push('placeholder_image_url');
    }
  }

  if (isGenericDemoTitle(name)) {
    reasons.push('generic_demo_title');
    detail.push('Title reads as generic demo SKU.');
  }

  if (hasPlaceholderDescription(desc)) {
    reasons.push('placeholder_description');
    detail.push('Description empty or reads as placeholder filler.');
  }

  return { reasons, detail };
}

export interface ImageAuditSignals {
  issues: string[];
  /** Human-readable condensed quality note */
  imageQualitySuggested: string;
  /** Apply needs_review workflow */
  proposeNeedsReview: boolean;
}

/**
 * Backwards-compatible wrapper: delegates to weighted {@link auditProductImage}.
 * `issues` omits the clean-CDN bonus label (negative signal, not an issue row).
 */
export function auditCatalogImageSignals(product: Product): ImageAuditSignals {
  const a = auditProductImage(product);
  const issues = a.image_flags.filter((f) => f !== 'clean_product_cdn_bonus');
  const mergedQuality =
    product.imageQuality?.trim()
    && !String(product.imageQuality).includes('score=')
      ? `${product.imageQuality.trim()} | ${a.image_quality}`
      : a.image_quality;

  return {
    issues,
    imageQualitySuggested: mergedQuality,
    proposeNeedsReview: a.needs_review,
  };
}

export function aggregateNameCounts(products: Product[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of products) {
    const k = normalizeDedupeName(p.name_en || p.name || '');
    if (!k) continue;
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

export interface DemoCandidateRow extends DemoAssessment {
  product: Product;
}

/** Preview list sorted by suspicion (more reasons first). */
export function listDemoCandidates(products: Product[]): DemoCandidateRow[] {
  const counts = aggregateNameCounts(products);
  return products
    .map((product) => {
      const assessment = assessDemoProduct(product, counts);
      return { product, ...assessment };
    })
    .filter((row) => row.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length || a.product.name.localeCompare(b.product.name));
}
