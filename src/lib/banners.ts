/** Homepage promotional banners: shared types and validation (admin API + storefront). */

export type PublicBanner = {
  id: string;
  title_en: string;
  title_ar: string;
  subtitle_en: string;
  subtitle_ar: string;
  cta_label_en: string;
  cta_label_ar: string;
  cta_href: string;
  desktop_image: string;
  mobile_image: string | null;
};

export type AdminBanner = PublicBanner & {
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  updated_at?: string;
};

export const PUBLIC_BANNER_SELECT =
  'id,title_en,title_ar,subtitle_en,subtitle_ar,cta_label_en,cta_label_ar,cta_href,desktop_image,mobile_image,sort_order';

export const MAX_ACTIVE_BANNERS = 5;
export const MAX_BANNERS = 12;

const SITE_HOSTS = new Set(['imzoneonline.com', 'www.imzoneonline.com']);

/**
 * CTA destinations: same-site paths ("/products?q=braun") or https links to this store's own domain.
 * Everything else (other domains, protocol-relative, javascript:, data:) is rejected.
 */
export function normalizeBannerHref(raw: string): string | null {
  const v = raw.trim();
  if (!v) return '';
  if (v.length > 500 || /[\s<>"'`\\]/.test(v)) return null;
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' && SITE_HOSTS.has(u.hostname)) return `${u.pathname}${u.search}${u.hash}` || '/';
  } catch {
    /* invalid */
  }
  return null;
}

export function isStorageImageUrl(u: string, supabaseUrl: string): boolean {
  const base = supabaseUrl.trim().replace(/\/+$/, '');
  if (!base || !u.startsWith(`${base}/storage/v1/object/public/product-media/banners/`)) return false;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && !url.search && !url.hash && !url.pathname.includes('..') && /\.(webp|jpe?g|png)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

type Input = Record<string, unknown>;

function text(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return t.length > max ? null : t;
}

function date(v: unknown): string | null | undefined {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Validates a create/update body. Returns the DB row fields or a list of errors. */
export function validateBannerInput(body: Input, supabaseUrl: string): { ok: true; row: Record<string, unknown> } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const row: Record<string, unknown> = {};
  const fields: [string, number][] = [
    ['title_en', 120], ['title_ar', 120], ['subtitle_en', 240], ['subtitle_ar', 240], ['cta_label_en', 40], ['cta_label_ar', 40],
  ];
  for (const [k, max] of fields) {
    if (!(k in body)) continue;
    const t = text(body[k], max);
    if (t === null) errors.push(`${k} must be text up to ${max} characters.`);
    else row[k] = t;
  }
  if ('cta_href' in body) {
    const h = normalizeBannerHref(typeof body.cta_href === 'string' ? body.cta_href : '');
    if (h === null) errors.push('Link must be a page on this store, e.g. /products?q=braun or /offers.');
    else row.cta_href = h;
  }
  if ('desktop_image' in body) {
    const u = typeof body.desktop_image === 'string' ? body.desktop_image.trim() : '';
    if (!isStorageImageUrl(u, supabaseUrl)) errors.push('Upload a desktop banner image.');
    else row.desktop_image = u;
  }
  if ('mobile_image' in body) {
    const u = typeof body.mobile_image === 'string' ? body.mobile_image.trim() : '';
    if (!u) row.mobile_image = null;
    else if (!isStorageImageUrl(u, supabaseUrl)) errors.push('Mobile image must be an uploaded banner image.');
    else row.mobile_image = u;
  }
  if ('is_active' in body) {
    if (typeof body.is_active !== 'boolean') errors.push('is_active must be true or false.');
    else row.is_active = body.is_active;
  }
  if ('sort_order' in body) {
    const n = Number(body.sort_order);
    if (!Number.isInteger(n) || n < 0 || n > 1000) errors.push('sort_order must be a whole number.');
    else row.sort_order = n;
  }
  for (const k of ['starts_at', 'ends_at'] as const) {
    if (!(k in body)) continue;
    const d = date(body[k]);
    if (d === undefined) errors.push(`${k} must be a valid date.`);
    else row[k] = d;
  }
  if (typeof row.starts_at === 'string' && typeof row.ends_at === 'string' && row.ends_at <= row.starts_at) {
    errors.push('End date must be after the start date.');
  }
  const ctaLabel = String(row.cta_label_en ?? '') || String(row.cta_label_ar ?? '');
  if (ctaLabel && 'cta_href' in row && !row.cta_href) errors.push('Add a link for the button, or remove the button label.');
  return errors.length ? { ok: false, errors } : { ok: true, row };
}
