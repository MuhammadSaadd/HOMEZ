type UnknownRow = Record<string, unknown>;

export interface HomepageSection {
  id: string;
  sectionKey: string;
  sectionType: string;
  type: string;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  badge: string;
  badgeAr: string;
  imageUrl: string;
  mobileImageUrl: string;
  buttonLabel: string;
  buttonLabelAr: string;
  buttonUrl: string;
  secondaryButtonLabel: string;
  secondaryButtonLabelAr: string;
  secondaryButtonUrl: string;
  isActive: boolean;
  sortOrder: number;
  metadata: Record<string, unknown> | null;
  sourceType: string;
  sourceValue: string;
  limitCount: number | null;
  raw: UnknownRow;
}

function readString(row: UnknownRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function readNumber(row: UnknownRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function readNullableNumber(row: UnknownRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function readBoolean(row: UnknownRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value > 0;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['true', '1', 'yes'].includes(normalized)) return true;
      if (['false', '0', 'no'].includes(normalized)) return false;
    }
  }
  return true;
}

/** Public storefront: keep installment badge list only (no opaque metadata blobs). */
export function whitelistPublicHomepageMetadata(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const raw = o.badges;
  if (!Array.isArray(raw)) return null;
  const badges = raw.filter((b): b is string => typeof b === 'string').map((b) => b.trim()).filter(Boolean).slice(0, 24);
  return badges.length ? { badges } : null;
}

function readMetadata(row: UnknownRow) {
  const value = row.metadata;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function normalizeHomepageSection(row: UnknownRow): HomepageSection {
  const sectionType = readString(row, 'section_type', 'type', 'section_key', 'key') || 'unknown';
  return {
    id: readString(row, 'id') || String(readNumber(row, 'sort_order')),
    sectionKey: readString(row, 'section_key', 'key') || 'unknown',
    sectionType,
    type: sectionType,
    title: readString(row, 'title'),
    titleAr: readString(row, 'title_ar'),
    subtitle: readString(row, 'subtitle'),
    subtitleAr: readString(row, 'subtitle_ar'),
    badge: readString(row, 'badge'),
    badgeAr: readString(row, 'badge_ar'),
    imageUrl: readString(row, 'desktop_image', 'image_url', 'image'),
    mobileImageUrl: readString(row, 'mobile_image', 'mobile_image_url', 'image_mobile'),
    buttonLabel: readString(row, 'button_label'),
    buttonLabelAr: readString(row, 'button_label_ar'),
    buttonUrl: readString(row, 'link_url', 'button_url'),
    secondaryButtonLabel: readString(row, 'secondary_button_label'),
    secondaryButtonLabelAr: readString(row, 'secondary_button_label_ar'),
    secondaryButtonUrl: readString(row, 'secondary_button_url'),
    isActive: readBoolean(row, 'is_active', 'active'),
    sortOrder: readNumber(row, 'sort_order'),
    metadata: readMetadata(row),
    sourceType: readString(row, 'source_type'),
    sourceValue: readString(row, 'source_value'),
    limitCount: readNullableNumber(row, 'limit_count'),
    raw: row,
  };
}

export function normalizeHomepageSections(rows: UnknownRow[]) {
  return rows.map(normalizeHomepageSection);
}

export function sortHomepageSections(sections: HomepageSection[]) {
  return [...sections].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Drops spare-parts / aftercare–only narratives from CMS hero carousel.
 * Prefer matching section_key / metadata.hero_key for general storefront.
 */
export function isExcludedNarrowHeroSection(section: HomepageSection): boolean {
  const meta = section.metadata ?? {};
  const heroKey =
    `${typeof meta.hero_key === 'string' ? meta.hero_key : typeof meta.heroKey === 'string' ? meta.heroKey : typeof meta.slide_key === 'string' ? meta.slide_key : ''}`
      .toLowerCase();

  const blob = [
    section.sectionKey,
    heroKey,
    section.title,
    section.titleAr,
    section.subtitle,
    section.subtitleAr,
    section.badge,
    section.badgeAr,
    section.buttonUrl,
    section.secondaryButtonUrl,
  ]
    .join(' ')
    .toLowerCase();

  const excludes = [
    'spare part',
    'spare-parts',
    'spare_parts',
    'قطع غيار',
    'قطع الغيار',
    'aftercare',
    'keep your appliances',
    'appliances running',
    'repair-only',
    'parts only',
    'parts-only',
  ];
  if (excludes.some((x) => blob.includes(x))) return true;

  const key = `${section.sectionKey}`.toLowerCase();
  if (key.includes('spare')) return true;
  if (key.includes('aftercare')) return true;

  try {
    const raw = section.buttonUrl?.trim();
    if (raw && /^https?:/i.test(raw)) {
      if (/\bspare/i.test(raw)) return true;
    } else if (raw) {
      if (raw.toLowerCase().includes('spare')) return true;
    }
  } catch {
    /* ignore */
  }

  return false;
}

function preferredHeroScore(section: HomepageSection): number {
  const meta = section.metadata ?? {};
  const heroKeyRaw =
    `${typeof meta.hero_key === 'string' ? meta.hero_key : typeof meta.heroKey === 'string' ? meta.heroKey : ''}`.toLowerCase();
  const slug = `${section.sectionKey} ${heroKeyRaw}`.toLowerCase().replace(/_/g, '-');

  const boosted = ['main-store', 'main-storefront', 'storefront', 'general', 'deals'];
  const good = ['coffee-machines', 'kitchen-appliances', 'personal-care'];

  let score = Number(section.sortOrder) || 0;
  if (boosted.some((k) => slug.includes(k))) score -= 2000;
  if (good.some((k) => slug.includes(k))) score -= 1000;
  return score;
}

export function filterHeroSectionsForStorefront(sections: HomepageSection[]): HomepageSection[] {
  const kept = sections.filter((s) => !isExcludedNarrowHeroSection(s));
  return [...kept].sort((a, b) => {
    const d = preferredHeroScore(a) - preferredHeroScore(b);
    if (d !== 0) return d;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });
}

export function isSectionActive(section: HomepageSection) {
  return section.isActive;
}
