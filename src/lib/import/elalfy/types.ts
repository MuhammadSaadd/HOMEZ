export type ElalfyCategorySlug = 'grinders' | 'kitchen-appliances' | 'espresso-machines';

export const ELALFY_CATEGORY_URLS: Record<ElalfyCategorySlug, string> = {
  grinders: 'https://elalfyeg.com/shop/?product_cat=grinders',
  'kitchen-appliances': 'https://elalfyeg.com/shop/?product_cat=kitchen-appliances',
  'espresso-machines': 'https://elalfyeg.com/shop/?product_cat=espresso-machines',
};

/** Raw row from HTML listing before classification */
export interface ElalfyListingRow {
  title: string;
  productUrl: string;
  imageUrl: string | null;
  priceText: string | null;
  priceEgp: number | null;
}

export type ElalfySkipReason =
  | 'ok'
  | 'missing_title'
  | 'missing_price'
  | 'missing_image'
  | 'accessory_or_spam'
  | 'not_coffee_grinder'
  | 'not_main_product'
  | 'uncategorized';

export interface ElalfyClassifiedProduct extends ElalfyListingRow {
  canonicalUrl: string;
  inferredBrand: string | null;
  categoryParent: string;
  subcategory: string;
  /** Full English category line used as `category` column (usually same as subcategory) */
  categoryDisplay: string;
  categorySlug: string;
  skip: boolean;
  skipReason: ElalfySkipReason;
  /** Human note for audit */
  decisionNote: string;
}

export interface ElalfyAuditSummary {
  source: 'elalfy';
  category: ElalfyCategorySlug;
  found: number;
  importable: number;
  skipped: number;
  sampleImportable: ElalfyClassifiedProduct[];
  sampleSkipped: ElalfyClassifiedProduct[];
  missingFields: { missingTitle: number; missingPrice: number; missingImage: number };
}
