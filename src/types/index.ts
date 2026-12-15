export interface Product {
  id: string;
  name_en: string;
  name_ar: string;
  description_en: string;
  description_ar: string;
  priceEGP: number;
  oldPriceEGP: number;
  discountPercent: number;
  reviewsCount: number;
  specs: Record<string, string>;
  warrantyText: string;
  deliveryText: string;
  brand: string;
  imagePlaceholderType: string;
  imageUrl?: string;
  /** Extra gallery URLs when provided by API (JSON array or column) */
  images?: string[];
  visible?: boolean;
  createdAt?: string;
  updatedAt?: string;
  name: string;
  nameAr?: string;
  price: number;
  oldPrice?: number;
  gradient: string;
  icon: string;
  category: string;
  categoryAr?: string;
  categorySlug: string;
  shortDescription: string;
  shortDescriptionAr?: string;
  description: string;
  descriptionAr?: string;
  inStock: boolean;
  stockCount: number;
  badge?: string;
  rating: number;
  reviewCount: number;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  isOnSale?: boolean;
  marketPrice?: number;
  competitorName?: string;
  competitorUrl?: string;
  isCheapest?: boolean;
  hasVariants?: boolean;
  featuredHomepage?: boolean;
  offerEndDate?: string;
  showUrgencyBadge?: boolean;
  /** From product row if present — no schema migration required */
  sku?: string;
  model?: string;
  subcategory?: string;
  /** Canonical parent shelf — used with `subcategory` for browsing */
  categoryParent?: string;
  /** Internal catalog enrichment (imports / ops) */
  priceStrategy?: string;
  pricingWarning?: boolean;
  imageStatus?: string;
  imageQuality?: string;
  needsReview?: boolean;
  referenceSource?: string;
  referenceUrl?: string;
  imageSourceUrl?: string;
  reviewStatus?: string;
  clientApproved?: boolean;
  hidden?: boolean;
  needsImage?: boolean;
  needsPrice?: boolean;
  needsClientApproval?: boolean;
  manualUploadRequired?: boolean;
  activationStatus?: string;
  expectedLocalFilename?: string;
  sourceConfidence?: string;
  sourceNotes?: string;
  marketLowestPriceEgp?: number;
  marketReferenceSource?: string;
  marketReferenceUrl?: string;
  productPageUrl?: string;
  deletedAt?: string;
  correctionNotes?: string;
  /** Highlights list from `key_features` JSON (PDP bullets) */
  keyFeatures?: string[];
  /** Product-specific warranty disclaimer (not a duration claim unless sourced) */
  warrantyNote?: string;
  /** Fit / model compatibility guidance */
  compatibility?: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  variantName: string;
  variantNameAr?: string;
  color?: string;
  colorAr?: string;
  sku?: string;
  /** This color's own gallery (public URLs); empty = use the product gallery. */
  images?: string[];
  sortOrder?: number;
  size?: string;
  capacity?: string;
  price?: number;
  /** This color's own documented previous homeX price ("was" price); shown only when above its price. */
  oldPrice?: number;
  stock: number;
  image?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  parentSlug?: string;
  description: string;
  descriptionAr: string;
  productCount: number;
  gradient: string;
  icon: string;
  isActive?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
  cartKey?: string;
  variantId?: string;
  variantLabel?: string;
}

export type CartAction =
  | { type: 'ADD_ITEM'; product: Product; quantity?: number; cartKey?: string; variantId?: string; variantLabel?: string }
  | { type: 'REMOVE_ITEM'; productId: string; cartKey?: string }
  | { type: 'UPDATE_QUANTITY'; productId: string; quantity: number; cartKey?: string }
  | { type: 'CLEAR_CART' }
  | { type: 'LOAD_CART'; items: CartItem[] }
  | { type: 'SYNC_LIVE'; rows: unknown };
