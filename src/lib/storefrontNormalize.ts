import { discountPercentOf, validCompareAt } from '@/lib/pricing';
import type { Category, Product } from '@/types';
import { sanitizeBrandForStore } from '@/lib/brandDisplay';

export type CatalogRow = Record<string, unknown>;

const DEFAULT_ICON = 'small-appliance';
const DEFAULT_GRADIENT = 'from-gray-100 to-gray-200';
/** No default delivery/warranty promise: only product-specific catalogue text is shown. */
const DEFAULT_DELIVERY = '';
const DEFAULT_WARRANTY = '';

function asString(record: CatalogRow, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function asNumber(record: CatalogRow, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

function asBoolean(record: CatalogRow, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value > 0;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['true', '1', 'yes'].includes(normalized)) return true;
      if (['false', '0', 'no'].includes(normalized)) return false;
    }
  }
  return false;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseProductImages(row: CatalogRow, primaryUrl: string): string[] | undefined {
  const raw = row.images ?? row.gallery ?? row.gallery_images ?? row.product_images ?? row.image_urls;
  const urls: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item.trim()) urls.push(item.trim());
    }
  } else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.trim()) urls.push(item.trim());
        }
      }
    } catch {
      /* ignore */
    }
  }
  const dedup = Array.from(new Set(urls));
  const merged = primaryUrl ? [primaryUrl, ...dedup.filter((u) => u !== primaryUrl)] : dedup;
  if (merged.length > 1) return merged;
  return undefined;
}

/** First URL from `product_images` join or raw rows (`{ image_url }` or string). */
function firstProductImagesRelationUrl(raw: unknown): string {
  if (!raw) return '';
  // Gallery order: lowest sort_order first (the Admin "main photo" is sort_order 0).
  const sortOf = (v: unknown) => (v && typeof v === 'object' && Number.isFinite(Number((v as Record<string, unknown>).sort_order)) ? Number((v as Record<string, unknown>).sort_order) : 0);
  const list = Array.isArray(raw) ? [...raw].sort((a, b) => sortOf(a) - sortOf(b)) : [];
  for (const item of list) {
    if (typeof item === 'string' && item.trim()) return item.trim();
    if (item && typeof item === 'object' && item !== null) {
      const o = item as Record<string, unknown>;
      const u = asString(o, 'image_url', 'imageUrl', 'url');
      if (u) return u;
    }
  }
  return '';
}

/** First HTTP(s) URL from gallery JSON arrays / string blobs. */
function firstGalleryStyleUrl(raw: unknown): string {
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item.trim()) return item.trim();
    }
  } else if (typeof raw === 'string') {
    const t = raw.trim();
    if (t.startsWith('[')) {
      try {
        const parsed = JSON.parse(t) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item.trim()) return item.trim();
          }
        }
      } catch {
        /* ignore */
      }
    } else if (t.length >= 12 && /^https?:\/\//i.test(t)) {
      return t;
    }
  }
  return '';
}

/**
 * Display-art priority aligned with PDP + imports:
 * 1) product_images relation (joined rows),
 * 2) gallery_images / gallery / images / image_urls blobs,
 * 3) image_url column,
 * 4) image column,
 */
export function resolveStorefrontPrimaryImageUrl(row: CatalogRow): string {
  const fromPi = firstProductImagesRelationUrl(row.product_images ?? row.productImages);
  if (fromPi) return fromPi;

  const fromGalleries = firstGalleryStyleUrl(
    row.gallery_images ?? row.gallery ?? row.images ?? row.image_urls,
  );
  if (fromGalleries) return fromGalleries;

  const urlCol = asString(row, 'image_url', 'imageUrl');
  if (urlCol) return urlCol;
  return asString(row, 'image');
}

function parseSpecs(value: unknown): Record<string, string> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [key, String(entryValue)]),
    );
  }

  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.fromEntries(
          Object.entries(parsed).map(([key, entryValue]) => [key, String(entryValue)]),
        );
      }
    } catch {
      return { Details: value };
    }
  }

  return {};
}

function parseKeyFeaturesField(row: CatalogRow): string[] {
  const raw = row.key_features ?? row.keyFeatures;
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(/\n|;/)
        .map((line) => line.trim())
        .filter(Boolean);
    }
  }
  return [];
}

export function normalizeCategory(row: CatalogRow): Category {
  const name = asString(row, 'name_en', 'name', 'title_en', 'title');
  const nameAr = asString(row, 'name_ar', 'nameAr', 'title_ar', 'titleAr') || name;
  const description = asString(row, 'description_en', 'description', 'summary_en', 'summary');
  const descriptionAr = asString(row, 'description_ar', 'descriptionAr', 'summary_ar', 'summaryAr') || description;
  const slug = asString(row, 'slug', 'category_slug') || slugify(name || asString(row, 'id'));

  const parentSlug = asString(row, 'parent_slug', 'parentSlug') || undefined;

  return {
    id: asString(row, 'id') || slug,
    name,
    nameAr,
    slug,
    parentSlug,
    description,
    descriptionAr,
    productCount: asNumber(row, 'product_count', 'productCount', 'products_count'),
    gradient: asString(row, 'gradient') || DEFAULT_GRADIENT,
    icon: asString(row, 'icon', 'icon_name') || DEFAULT_ICON,
    isActive: !('is_active' in row) || asBoolean(row, 'is_active', 'isActive'),
  };
}

export function normalizeProduct(row: CatalogRow): Product {
  const id = asString(row, 'id');
  const nameEn = asString(row, 'name_en', 'name', 'title_en', 'title');
  const nameAr = asString(row, 'name_ar', 'nameAr', 'title_ar', 'titleAr') || nameEn;
  const category = asString(row, 'category_en', 'category', 'department_en', 'department');
  const categoryParentRaw = asString(row, 'category_parent', 'categoryParent');
  const categoryAr = asString(row, 'category_ar', 'categoryAr', 'department_ar', 'departmentAr') || category;
  const categorySlug = asString(row, 'category_slug', 'categorySlug', 'slug_category') || slugify(category);
  const price = asNumber(row, 'price_egp', 'priceEGP', 'price');
  // Compare-at price: only a genuine value above the selling price is kept.
  const oldPrice = validCompareAt(price, asNumber(row, 'old_price_egp', 'oldPriceEGP', 'oldPrice', 'old_price')) ?? 0;
  const stockCount = asNumber(row, 'stock_count', 'stockCount', 'stock');
  const reviewsCount = asNumber(row, 'reviews_count', 'reviewsCount', 'reviews', 'reviewCount');
  const rating = asNumber(row, 'rating');
  const specsLegacy = parseSpecs(row.specs);
  const specsFromSpecifications = parseSpecs(row.specifications);
  const specs = { ...specsLegacy, ...specsFromSpecifications };
  const descriptionEn = asString(row, 'description_en', 'description', 'details_en', 'details');
  const descriptionAr = asString(row, 'description_ar', 'descriptionAr', 'details_ar', 'detailsAr') || descriptionEn;
  const warrantyText = asString(row, 'warranty_text', 'warrantyText', 'warranty') || DEFAULT_WARRANTY;
  const deliveryText = asString(row, 'delivery_text', 'deliveryText', 'delivery') || DEFAULT_DELIVERY;
  const brand = sanitizeBrandForStore(asString(row, 'brand'));
  const imageUrl = resolveStorefrontPrimaryImageUrl(row);
  const imagePlaceholderType = asString(row, 'image_placeholder_type', 'imagePlaceholderType', 'icon') || DEFAULT_ICON;
  const createdAt = asString(row, 'created_at', 'createdAt');
  const updatedAt = asString(row, 'updated_at', 'updatedAt');
  const visible = !('is_active' in row) || asBoolean(row, 'is_active', 'visible');
  const explicitInStock = asBoolean(row, 'in_stock', 'inStock');
  const hasStockColumn = ['stock_count', 'stockCount', 'stock'].some((k) => k in row && row[k] !== null && row[k] !== undefined);
  // Authoritative quantity wins; the in_stock flag only matters for rows without a quantity.
  const inStock = hasStockColumn ? stockCount > 0 : explicitInStock;
  const discountPercent = discountPercentOf(price, oldPrice);
  const shortDescription = asString(row, 'short_description_en', 'shortDescription', 'tagline_en', 'tagline')
    || descriptionEn;
  const shortDescriptionAr = asString(row, 'short_description_ar', 'shortDescriptionAr', 'tagline_ar', 'taglineAr')
    || descriptionAr;
  const isBestSeller = 'is_best_seller' in row || 'isBestSeller' in row
    ? asBoolean(row, 'is_best_seller', 'isBestSeller')
    : reviewsCount >= 80 || rating >= 4.6;
  const isFeatured = 'is_featured' in row || 'isFeatured' in row
    ? asBoolean(row, 'is_featured', 'isFeatured')
    : rating >= 4.5 || reviewsCount >= 120;
  const marketPrice = asNumber(row, 'market_price', 'marketPrice');
  const isOnSale = discountPercent > 0;
  const competitorName = asString(row, 'competitor_name', 'competitorName');
  const competitorUrl = asString(row, 'competitor_url', 'competitorUrl');
  const isCheapest = 'is_cheapest' in row
    ? asBoolean(row, 'is_cheapest', 'isCheapest')
    : marketPrice > 0 && price < marketPrice;
  const featuredHomepage = ('is_featured' in row || 'isFeatured' in row || 'featured_homepage' in row || 'featuredHomepage' in row)
    ? asBoolean(row, 'is_featured', 'isFeatured', 'featured_homepage', 'featuredHomepage')
    : false;
  const offerEndDate = asString(row, 'offer_end_date', 'offerEndDate');
  const showUrgencyBadge = ('show_urgency_badge' in row || 'showUrgencyBadge' in row)
    ? asBoolean(row, 'show_urgency_badge', 'showUrgencyBadge')
    : false;
  const sku = asString(row, 'sku', 'product_sku', 'SKU', 'item_code', 'itemCode') || undefined;
  const images = parseProductImages(row, imageUrl ?? '');
  const model = asString(row, 'model');
  const subcategory = asString(row, 'subcategory');
  const categoryParent = categoryParentRaw.trim() || undefined;
  const priceStrategy = asString(row, 'price_strategy', 'priceStrategy');
  const pricingWarning =
    ('pricing_warning' in row || 'pricingWarning' in row)
      ? asBoolean(row, 'pricing_warning', 'pricingWarning')
      : false;
  const imageStatus = asString(row, 'image_status', 'imageStatus');
  const imageQuality = asString(row, 'image_quality', 'imageQuality');
  const needsReview =
    ('needs_review' in row || 'needsReview' in row)
      ? asBoolean(row, 'needs_review', 'needsReview')
      : false;
  const referenceSource = asString(row, 'reference_source', 'referenceSource') || asString(row, 'competitor_name', 'competitorName');
  const referenceUrl = asString(row, 'reference_url', 'referenceUrl') || competitorUrl || undefined;
  const imageSourceUrl = asString(row, 'image_source_url', 'imageSourceUrl');
  const reviewStatus = asString(row, 'review_status', 'reviewStatus');
  const clientApproved =
    ('client_approved' in row || 'clientApproved' in row)
      ? asBoolean(row, 'client_approved', 'clientApproved')
      : false;
  const hidden =
    ('hidden' in row)
      ? asBoolean(row, 'hidden')
      : false;
  const needsImage =
    ('needs_image' in row || 'needsImage' in row)
      ? asBoolean(row, 'needs_image', 'needsImage')
      : !imageUrl;
  const manualUploadRequired =
    ('manual_upload_required' in row || 'manualUploadRequired' in row)
      ? asBoolean(row, 'manual_upload_required', 'manualUploadRequired')
      : !imageUrl;
  const activationStatus = asString(row, 'activation_status', 'activationStatus');
  const expectedLocalFilename = asString(row, 'expected_local_filename', 'expectedLocalFilename');
  const needsPrice =
    ('needs_price' in row || 'needsPrice' in row)
      ? asBoolean(row, 'needs_price', 'needsPrice')
      : false;
  const needsClientApproval =
    ('needs_client_approval' in row || 'needsClientApproval' in row)
      ? asBoolean(row, 'needs_client_approval', 'needsClientApproval')
      : false;
  const sourceConfidence = asString(row, 'source_confidence', 'sourceConfidence');
  const sourceNotes = asString(row, 'source_notes', 'sourceNotes');
  const marketLowestPriceEgp = asNumber(row, 'market_lowest_price_egp', 'marketLowestPriceEgp');
  const marketReferenceSource = asString(row, 'market_reference_source', 'marketReferenceSource');
  const marketReferenceUrl = asString(row, 'market_reference_url', 'marketReferenceUrl');
  const productPageUrl = asString(row, 'product_page_url', 'productPageUrl');
  const deletedAt = asString(row, 'deleted_at', 'deletedAt');
  const correctionNotes = asString(row, 'correction_notes', 'correctionNotes');
  const keyFeatures = parseKeyFeaturesField(row);
  const warrantyNote = asString(row, 'warranty_note', 'warrantyNote');
  const compatibility = asString(row, 'compatibility');

  return {
    id,
    name_en: nameEn,
    name_ar: nameAr,
    description_en: descriptionEn,
    description_ar: descriptionAr,
    priceEGP: price,
    oldPriceEGP: oldPrice,
    discountPercent,
    reviewsCount,
    specs,
    warrantyText,
    deliveryText,
    brand,
    imagePlaceholderType,
    imageUrl: imageUrl || undefined,
    images,
    visible,
    createdAt,
    updatedAt: updatedAt || undefined,
    name: nameEn,
    nameAr,
    price,
    oldPrice: oldPrice > 0 ? oldPrice : undefined,
    gradient: asString(row, 'gradient') || DEFAULT_GRADIENT,
    icon: imagePlaceholderType,
    category,
    categoryAr,
    categoryParent,
    categorySlug,
    shortDescription,
    shortDescriptionAr,
    description: descriptionEn,
    descriptionAr,
    inStock,
    stockCount,
    badge: discountPercent > 0 ? `${discountPercent}% OFF` : undefined,
    rating,
    reviewCount: reviewsCount,
    isBestSeller,
    isFeatured,
    isOnSale,
    marketPrice: marketPrice > 0 ? marketPrice : undefined,
    competitorName: competitorName || referenceSource || undefined,
    competitorUrl: competitorUrl || referenceUrl || undefined,
    isCheapest,
    hasVariants: asBoolean(row, 'has_variants', 'hasVariants'),
    featuredHomepage,
    offerEndDate: offerEndDate || undefined,
    showUrgencyBadge,
    sku,
    model: model || undefined,
    subcategory: subcategory || undefined,
    priceStrategy: priceStrategy || undefined,
    pricingWarning,
    imageStatus: imageStatus || undefined,
    imageQuality: imageQuality || undefined,
    needsReview,
    referenceSource: referenceSource || undefined,
    referenceUrl: referenceUrl ?? undefined,
    imageSourceUrl: imageSourceUrl || undefined,
    reviewStatus: reviewStatus || undefined,
    clientApproved,
    hidden,
    needsImage,
    needsPrice,
    needsClientApproval,
    manualUploadRequired,
    activationStatus: activationStatus || undefined,
    expectedLocalFilename: expectedLocalFilename || undefined,
    sourceConfidence: sourceConfidence || undefined,
    sourceNotes: sourceNotes || undefined,
    marketLowestPriceEgp: marketLowestPriceEgp > 0 ? marketLowestPriceEgp : undefined,
    marketReferenceSource: marketReferenceSource || undefined,
    marketReferenceUrl: marketReferenceUrl || undefined,
    productPageUrl: productPageUrl || undefined,
    deletedAt: deletedAt || undefined,
    correctionNotes: correctionNotes || undefined,
    keyFeatures: keyFeatures.length > 0 ? keyFeatures : undefined,
    warrantyNote: warrantyNote || undefined,
    compatibility: compatibility || undefined,
  };
}
