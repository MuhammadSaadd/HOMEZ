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
 * NEXT_PUBLIC_SITE_URL overrides it; the default is the live homeX domain.
 */
const DEFAULT_SITE_URL = 'https://www.homex-eg.com';

/** Hosts that belong to this store (current domain plus the legacy IM ZONE domain kept for redirects). */
export const SITE_HOSTS: ReadonlySet<string> = new Set([
  'www.homex-eg.com', 'homex-eg.com', 'imzoneonline.com', 'www.imzoneonline.com',
]);

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (raw && /^https:\/\/[^\s/]+$/i.test(raw.replace(/\/+$/, ''))) return raw.replace(/\/+$/, '');
  return DEFAULT_SITE_URL;
}

export const SITE_URL = resolveSiteUrl();

/** Interim social preview, cropped from the supplied raster wordmark (not a vector master). */
export const BRAND_SOCIAL_IMAGE = { url: '/brand/homex-og.jpg', width: 1200, height: 630, alt: 'homeX' } as const;
