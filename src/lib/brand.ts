/**
 * Customer-facing brand constants (homeX). Technical identifiers (cookie names, CSRF headers,
 * storage keys, database fields) intentionally keep their legacy names — do not rename them here.
 */
export const BRAND_NAME = 'homeX';

/** Approved English tagline. The Arabic line is a working translation pending brand approval. */
export const BRAND_TAGLINE = {
  en: 'A smarter way home',
  ar: 'طريقة أذكى لبيتك',
} as const;

/**
 * Canonical public origin for metadata, sitemap and structured data.
 * No homeX domain has been approved yet: set NEXT_PUBLIC_SITE_URL once it is. Until then this
 * falls back to the legacy production domain so existing canonical URLs stay valid.
 */
const LEGACY_SITE_URL = 'https://imzoneonline.com';

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw && /^https:\/\/[^\s/]+$/i.test(raw.replace(/\/+$/, ''))) return raw.replace(/\/+$/, '');
  return LEGACY_SITE_URL;
}

export const SITE_URL = resolveSiteUrl();

/** Interim social preview, cropped from the supplied raster wordmark (not a vector master). */
export const BRAND_SOCIAL_IMAGE = { url: '/brand/homex-og.jpg', width: 1200, height: 630, alt: 'homeX' } as const;
