/** Owner-managed storefront settings (homepage sections, announcement strip, intro). Stored in store_settings key "homepage". */

export const MERCH_KEYS = ['coffee', 'picks', 'offers', 'kitchen', 'personal', 'justadded'] as const;
export type MerchKey = (typeof MERCH_KEYS)[number];
export const HOMEPAGE_SECTION_KEYS = ['hero', 'brands', 'coffee', 'picks', 'offers', 'kitchen', 'personal', 'justadded', 'featured', 'trust'] as const;
export type HomepageSectionKey = (typeof HOMEPAGE_SECTION_KEYS)[number];

/** Bump when the default section order changes: stored settings from an older layout adopt the new order. */
export const LAYOUT_VERSION = 4;

export type AnnouncementSettings = {
  enabled: boolean;
  text_en: string;
  text_ar: string;
  href: string;
  speed: 'slow' | 'normal' | 'fast';
};

export type MerchSection = {
  title_en: string;
  title_ar: string;
  subtitle_en: string;
  subtitle_ar: string;
  cta_href: string;
  /** Owner-picked products in display order; empty = automatic selection from the section's department. */
  product_ids: string[];
  /** Optional editorial image (this store's Supabase storage only). */
  image_url: string;
  /** Visual layout where a section supports both. */
  layout: 'grid' | 'rail';
};

export type HomepageSettings = {
  layout_version: number;
  sections: Record<HomepageSectionKey, boolean>;
  order: HomepageSectionKey[];
  announcement: AnnouncementSettings;
  intro_enabled: boolean;
  /** November Picks countdown (hidden automatically after the campaign end in src/lib/campaign.ts). */
  countdown_enabled: boolean;
  featured_ids: string[];
  featured_title_en: string;
  featured_title_ar: string;
  merch: Record<MerchKey, MerchSection>;
};

export const MAX_FEATURED = 8;
export const MAX_SECTION_PRODUCTS = 8;
/** Per-section product limits (November Picks shows up to 15). */
export const SECTION_MAX: Record<MerchKey, number> = { coffee: 7, picks: 15, offers: 8, kitchen: 8, personal: 8, justadded: 8 };
export const SETTINGS_KEY = 'homepage';

const merch = (title_en: string, title_ar: string, subtitle_en: string, subtitle_ar: string, cta_href: string, layout: 'grid' | 'rail' = 'grid'): MerchSection => ({
  title_en, title_ar, subtitle_en, subtitle_ar, cta_href, product_ids: [], image_url: '', layout,
});

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  layout_version: LAYOUT_VERSION,
  sections: { hero: true, brands: true, coffee: true, picks: true, offers: true, kitchen: true, personal: true, justadded: true, featured: false, trust: true },
  // Client decision 2026-11-11: Offers / market savings first after the hero, November Picks immediately after.
  order: ['hero', 'offers', 'picks', 'brands', 'coffee', 'kitchen', 'personal', 'justadded', 'featured', 'trust'],
  announcement: {
    enabled: true,
    text_en: 'homeX — A smarter way home • Cash on delivery • Explore our collection',
    text_ar: 'homeX — طريقة أذكى لبيتك • الدفع عند الاستلام • اكتشف منتجاتنا',
    href: '/products',
    speed: 'normal',
  },
  intro_enabled: true,
  countdown_enabled: true,
  featured_ids: [],
  featured_title_en: 'Featured products',
  featured_title_ar: 'منتجات مختارة',
  merch: {
    coffee: merch('Build your coffee corner', 'جهّز ركن القهوة', 'Espresso, Turkish coffee and grinders for every morning.', 'إسبريسو وقهوة تركي ومطاحن لكل صباح.', '/products?category=coffee-machines'),
    picks: merch('November Picks', 'اختيارات نوفمبر', 'Coffee machines and kitchen appliances we would put in our own home.', 'ماكينات قهوة وأجهزة مطبخ نحب نشوفها في كل بيت.', '/products'),
    offers: merch('Offers & market savings', 'العروض والتوفير', 'homeX prices below a verified market reference, plus genuine homeX discounts.', 'أسعار homeX أقل من سعر مرجعي في السوق، بالإضافة لخصومات homeX الحقيقية.', '/offers', 'rail'),
    kitchen: merch('Kitchen essentials', 'أساسيات المطبخ', 'Air fryers, blenders, kettles and more.', 'قلايات هوائية وخلاطات وغلايات وأكتر.', '/products?category=kitchen-appliances'),
    personal: merch('Personal care picks', 'اختيارات العناية الشخصية', 'Hair dryers, trimmers and epilators.', 'مجففات شعر وماكينات تشذيب وإزالة شعر.', '/products?category=personal-care', 'rail'),
    justadded: merch('Just added', 'وصل جديد', 'Recently added to the store.', 'منتجات اتضافت للمتجر مؤخرًا.', '/products'),
  },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');
const uuids = (v: unknown, max: number) => {
  const ids = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : [];
  return ids.filter((x, i) => ids.indexOf(x) === i).slice(0, max);
};

/** Same-site relative paths only (no protocol-relative, javascript:, or external hosts). */
export function safeInternalHref(v: unknown): string {
  const s = clean(v, 300);
  if (!s) return '';
  return s.startsWith('/') && !s.startsWith('//') && !/[\s"'`\\]/.test(s) ? s : '';
}

/** Editorial images must be public objects in this project's product-media bucket. */
export function safeStorageImage(v: unknown): string {
  const s = clean(v, 500);
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname.endsWith('.supabase.co') && u.pathname.startsWith('/storage/v1/object/public/product-media/')
      && !u.pathname.includes('..') && /\.(webp|jpe?g|png)$/i.test(u.pathname) ? s : '';
  } catch {
    return '';
  }
}

function normalizeMerch(raw: unknown, d: MerchSection, max: number): MerchSection {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    title_en: clean(r.title_en, 80) || d.title_en,
    title_ar: clean(r.title_ar, 80) || d.title_ar,
    subtitle_en: 'subtitle_en' in r ? clean(r.subtitle_en, 160) : d.subtitle_en,
    subtitle_ar: 'subtitle_ar' in r ? clean(r.subtitle_ar, 160) : d.subtitle_ar,
    cta_href: ('cta_href' in r ? safeInternalHref(r.cta_href) : '') || d.cta_href,
    product_ids: uuids(r.product_ids, max),
    image_url: safeStorageImage(r.image_url),
    layout: r.layout === 'rail' || r.layout === 'grid' ? r.layout : d.layout,
  };
}

/** Merge stored JSON over the defaults, keeping only known, valid values. Never throws. */
export function normalizeHomepageSettings(raw: unknown): HomepageSettings {
  const d = DEFAULT_HOMEPAGE_SETTINGS;
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const current = r.layout_version === LAYOUT_VERSION;
  // Section on/off toggles survive a layout bump (v3+); only the order adopts the new default.
  const togglesKept = typeof r.layout_version === 'number' && r.layout_version >= 3;
  const sec = togglesKept && r.sections && typeof r.sections === 'object' ? (r.sections as Record<string, unknown>) : {};
  const sections = Object.fromEntries(
    HOMEPAGE_SECTION_KEYS.map((k) => [k, typeof sec[k] === 'boolean' ? (sec[k] as boolean) : d.sections[k]]),
  ) as Record<HomepageSectionKey, boolean>;
  const orderIn = current && Array.isArray(r.order) ? r.order.filter((k): k is HomepageSectionKey => HOMEPAGE_SECTION_KEYS.includes(k as HomepageSectionKey)) : [];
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
  const m = r.merch && typeof r.merch === 'object' ? (r.merch as Record<string, unknown>) : {};
  return {
    layout_version: LAYOUT_VERSION,
    sections,
    order,
    announcement,
    intro_enabled: typeof r.intro_enabled === 'boolean' ? r.intro_enabled : d.intro_enabled,
    countdown_enabled: typeof r.countdown_enabled === 'boolean' ? r.countdown_enabled : d.countdown_enabled,
    featured_ids: uuids(r.featured_ids, MAX_FEATURED),
    featured_title_en: clean(r.featured_title_en, 80) || d.featured_title_en,
    featured_title_ar: clean(r.featured_title_ar, 80) || d.featured_title_ar,
    merch: Object.fromEntries(MERCH_KEYS.map((k) => [k, normalizeMerch(m[k], d.merch[k], SECTION_MAX[k])])) as Record<MerchKey, MerchSection>,
  };
}

/** Strict validation for admin writes: returns errors instead of silently dropping bad input. */
export function validateHomepageSettings(raw: unknown): { ok: true; value: HomepageSettings } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r) return { ok: false, errors: ['Invalid settings.'] };
  const a = (r.announcement ?? {}) as Record<string, unknown>;
  if (typeof a.href === 'string' && a.href.trim() && !safeInternalHref(a.href)) errors.push('Announcement link must be a path on this site, e.g. /products.');
  const checkIds = (v: unknown, max: number, label: string) => {
    if (!Array.isArray(v)) return;
    if (v.length > max) errors.push(`${label}: up to ${max} products.`);
    if (v.some((x) => typeof x !== 'string' || !UUID.test(x))) errors.push(`${label}: invalid product id.`);
  };
  checkIds(r.featured_ids, MAX_FEATURED, 'Featured products');
  const m = (r.merch ?? {}) as Record<string, Record<string, unknown> | undefined>;
  for (const k of MERCH_KEYS) {
    const s = m[k];
    if (!s) continue;
    checkIds(s.product_ids, SECTION_MAX[k], k);
    if (typeof s.cta_href === 'string' && s.cta_href.trim() && !safeInternalHref(s.cta_href)) errors.push(`${k}: link must be a path on this site.`);
    if (typeof s.image_url === 'string' && s.image_url.trim() && !safeStorageImage(s.image_url)) errors.push(`${k}: image must be uploaded to this store's media storage.`);
    const en = clean(s.title_en, 80), arT = clean(s.title_ar, 80);
    if ((en && !arT) || (!en && arT)) errors.push(`${k}: give the title in both English and Arabic.`);
  }
  const seen = new Set<string>();
  for (const k of MERCH_KEYS) {
    const ids = Array.isArray(m[k]?.product_ids) ? (m[k]?.product_ids as unknown[]) : [];
    for (const id of ids) {
      if (typeof id !== 'string') continue;
      if (seen.has(id)) { errors.push('The same product is picked in two homepage sections.'); break; }
      seen.add(id);
    }
  }
  const v = normalizeHomepageSettings({ ...r, layout_version: LAYOUT_VERSION });
  if (v.announcement.enabled && !v.announcement.text_en && !v.announcement.text_ar) errors.push('Announcement text is empty.');
  if (v.announcement.enabled && (!v.announcement.text_en || !v.announcement.text_ar)) errors.push('Give the announcement in both English and Arabic.');
  return errors.length ? { ok: false, errors } : { ok: true, value: v };
}

/** All product ids referenced by the settings (for server-side existence checks). */
export function referencedProductIds(s: HomepageSettings): string[] {
  const all = [...s.featured_ids, ...MERCH_KEYS.flatMap((k) => s.merch[k].product_ids)];
  return all.filter((x, i) => all.indexOf(x) === i);
}

export const TICKER_SECONDS: Record<AnnouncementSettings['speed'], number> = { slow: 40, normal: 28, fast: 18 };
