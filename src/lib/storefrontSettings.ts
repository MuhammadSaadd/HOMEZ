/** Owner-managed storefront settings (homepage sections, announcement strip, intro). Stored in store_settings key "homepage". */

export const HOMEPAGE_SECTION_KEYS = ['hero', 'brands', 'featured', 'trust'] as const;
export type HomepageSectionKey = (typeof HOMEPAGE_SECTION_KEYS)[number];

export type AnnouncementSettings = {
  enabled: boolean;
  text_en: string;
  text_ar: string;
  href: string;
  speed: 'slow' | 'normal' | 'fast';
};

export type HomepageSettings = {
  sections: Record<HomepageSectionKey, boolean>;
  order: HomepageSectionKey[];
  announcement: AnnouncementSettings;
  intro_enabled: boolean;
  featured_ids: string[];
  featured_title_en: string;
  featured_title_ar: string;
};

export const MAX_FEATURED = 8;
export const SETTINGS_KEY = 'homepage';

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  sections: { hero: true, brands: true, featured: true, trust: true },
  order: ['hero', 'brands', 'featured', 'trust'],
  announcement: {
    enabled: true,
    text_en: 'homeX — A smarter way home • Cash on delivery • Explore our collection',
    text_ar: 'homeX — طريقة أذكى لبيتك • الدفع عند الاستلام • اكتشف منتجاتنا',
    href: '/products',
    speed: 'normal',
  },
  intro_enabled: true,
  featured_ids: [],
  featured_title_en: 'Featured products',
  featured_title_ar: 'منتجات مختارة',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');

/** Same-site relative paths only (no protocol-relative, javascript:, or external hosts). */
export function safeInternalHref(v: unknown): string {
  const s = clean(v, 300);
  if (!s) return '';
  return s.startsWith('/') && !s.startsWith('//') && !/[\s"'`\\]/.test(s) ? s : '';
}

/** Merge stored JSON over the defaults, keeping only known, valid values. Never throws. */
export function normalizeHomepageSettings(raw: unknown): HomepageSettings {
  const d = DEFAULT_HOMEPAGE_SETTINGS;
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const sec = r.sections && typeof r.sections === 'object' ? (r.sections as Record<string, unknown>) : {};
  const sections = Object.fromEntries(
    HOMEPAGE_SECTION_KEYS.map((k) => [k, typeof sec[k] === 'boolean' ? (sec[k] as boolean) : d.sections[k]]),
  ) as Record<HomepageSectionKey, boolean>;
  const orderIn = Array.isArray(r.order) ? r.order.filter((k): k is HomepageSectionKey => HOMEPAGE_SECTION_KEYS.includes(k as HomepageSectionKey)) : [];
  const order = [...orderIn, ...d.order].filter((k, i, all) => all.indexOf(k) === i);
  const a = r.announcement && typeof r.announcement === 'object' ? (r.announcement as Record<string, unknown>) : {};
  const speed = a.speed === 'slow' || a.speed === 'fast' || a.speed === 'normal' ? a.speed : d.announcement.speed;
  const announcement: AnnouncementSettings = {
    enabled: typeof a.enabled === 'boolean' ? a.enabled : d.announcement.enabled,
    text_en: 'text_en' in a ? clean(a.text_en, 240) : d.announcement.text_en,
    text_ar: 'text_ar' in a ? clean(a.text_ar, 240) : d.announcement.text_ar,
    href: 'href' in a ? safeInternalHref(a.href) : d.announcement.href,
    speed,
  };
  const ids = Array.isArray(r.featured_ids) ? r.featured_ids.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : [];
  return {
    sections,
    order,
    announcement,
    intro_enabled: typeof r.intro_enabled === 'boolean' ? r.intro_enabled : d.intro_enabled,
    featured_ids: ids.filter((x, i) => ids.indexOf(x) === i).slice(0, MAX_FEATURED),
    featured_title_en: clean(r.featured_title_en, 80) || d.featured_title_en,
    featured_title_ar: clean(r.featured_title_ar, 80) || d.featured_title_ar,
  };
}

/** Strict validation for admin writes: returns errors instead of silently dropping bad input. */
export function validateHomepageSettings(raw: unknown): { ok: true; value: HomepageSettings } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r) return { ok: false, errors: ['Invalid settings.'] };
  const a = (r.announcement ?? {}) as Record<string, unknown>;
  if (typeof a.href === 'string' && a.href.trim() && !safeInternalHref(a.href)) errors.push('Announcement link must be a path on this site, e.g. /products.');
  if (Array.isArray(r.featured_ids) && r.featured_ids.length > MAX_FEATURED) errors.push(`Up to ${MAX_FEATURED} featured products.`);
  if (Array.isArray(r.featured_ids) && r.featured_ids.some((x) => typeof x !== 'string' || !UUID.test(x))) errors.push('Invalid featured product id.');
  const v = normalizeHomepageSettings(r);
  if (v.announcement.enabled && !v.announcement.text_en && !v.announcement.text_ar) errors.push('Announcement text is empty.');
  return errors.length ? { ok: false, errors } : { ok: true, value: v };
}

export const TICKER_SECONDS: Record<AnnouncementSettings['speed'], number> = { slow: 40, normal: 28, fast: 18 };
