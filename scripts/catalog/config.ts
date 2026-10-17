import path from "node:path";

export type CatalogInput = {
  url: string;
  category: string;
  subcategory: string;
  maxProducts: number;
  source?: string;
  imagePolicy?: "reject_source_images";
  crawlSubcategories?: boolean;
};

export type ExtractedProduct = {
  name: string;
  brand?: string;
  model?: string;
  price?: string;
  description?: string;
  reference_url: string;
  image_source_url?: string;
  category: string;
  subcategory: string;
  name_audit_reason?: string;
  source?: string;
  image_policy?: "reject_source_images";
  canonical_slug?: string;
};

export type NormalizedProduct = {
  name: string;
  brand: string;
  model: string;
  category: string;
  subcategory: string;
  price: string;
  market_price: string;
  price_strategy: string;
  pricing_warning: boolean;
  stock: number;
  image: string;
  image_status: "ready" | "missing" | "rejected" | "needs_review";
  image_quality: string;
  image_rejection_reason: string;
  description: string;
  is_active: boolean;
  is_featured: boolean;
  is_offer: boolean;
  needs_review: boolean;
  reference_url: string;
  reference_source: string;
  image_source_url: string;
  original_ehab_image_url?: string;
  original_modyhan_image_url?: string;
  final_image_source?: string;
  image_replacement_needed?: boolean;
  price_warning?: string;
  name_audit_reason?: string;
  price_references?: PriceReference[];
  all_reference_urls?: string[];
};

export type PriceReference = {
  source: string;
  price: string;
  url: string;
};

export type AuditRecord = {
  url: string;
  name?: string;
  status: "accepted" | "rejected" | "failed";
  reason?: string;
  imageSourceUrl?: string;
  imagePath?: string;
  source?: string;
  priceReferences?: PriceReference[];
  originalEhabImageUrl?: string;
  originalModyhanImageUrl?: string;
  finalImageSource?: string;
  imageReplacementNeeded?: boolean;
};

export type CategoryCoverage = {
  source: string;
  category: string;
  subcategory: string;
  url: string;
  products_found: number;
  products_exported: number;
  duplicates_removed: number;
  images_downloaded: number;
  images_rejected: number;
  bad_name_count: number;
  missing_image_count: number;
  status: "ok" | "weak" | "failed";
  failure_reason?: string;
};

export const ROOT_DIR = process.cwd();
export const IMPORT_DIR = path.join(ROOT_DIR, "data", "import");
export const RAW_DIR = path.join(IMPORT_DIR, "raw");
export const AUDIT_DIR = path.join(IMPORT_DIR, "audit");
export const BATCHES_DIR = path.join(IMPORT_DIR, "batches");
export const FAILED_PAGES_DIR = path.join(AUDIT_DIR, "failed_pages");
export const IMAGES_DIR = path.join(ROOT_DIR, "public", "product-images");
export const INPUT_FILE = path.join(IMPORT_DIR, "input.json");
export const OUTPUT_CSV = path.join(IMPORT_DIR, "products_import.csv");

export const CSV_COLUMNS = [
  "name",
  "brand",
  "model",
  "category",
  "subcategory",
  "price",
  "market_price",
  "price_strategy",
  "pricing_warning",
  "stock",
  "image",
  "image_status",
  "image_quality",
  "description",
  "is_active",
  "is_featured",
  "is_offer",
  "needs_review",
  "reference_source",
  "reference_url",
  "image_source_url",
] as const;

export const FULL_CATALOG_MODE = true;
export const REQUEST_DELAY_MS = 900;
export const IMAGE_DELAY_MS = 120;
export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export const BAD_IMAGE_TERMS = [
  "banner",
  "logo",
  "brand-logo",
  "ads",
  "advert",
  "campaign",
  "promo",
  "promotion",
  "offer",
  "sale",
  "installment",
  "cashback",
  "hero",
  "placeholder",
  "default",
  "icon",
  "sprite",
  "watermark",
  "person",
  "people",
  "hand",
  "holding",
];

export const ALLOWED_CATEGORIES: Record<string, string[]> = {
  "Small Appliances": [
    "Fryers",
    "Air Fryers",
    "Blenders & Mixers",
    "Hand Blenders",
    "Hand Mixers",
    "Juicers",
    "Food Processors",
    "Food Processors & Grinders",
    "Grinders",
    "Meat Grinders",
    "Kitchen Machines",
    "Kettles",
    "Toasters",
    "Sandwich Makers",
    "Microwaves & Ovens",
    "Vacuum Cleaners",
    "Irons",
    "Water Coolers & Filters",
    "Specialty Appliances & Tools",
    "Home & Kitchen Tools",
    "Small Appliance Parts & Accessories",
    "Small Appliances",
  ],
  Coffee: ["Coffee Capsules", "Espresso Coffee", "Coffee Accessories", "Beverages", "Coffee"],
  "Coffee Machines": ["Coffee Machines", "Kettles & Coffee Makers", "Kettles"],
  "Personal Care": [
    "Personal Care",
    "Grooming",
    "Hair Care",
    "Oral Care",
    "Trimmers",
    "Shavers",
    "Hair Dryers",
    "Hair Straighteners",
    "Epilators",
  ],
  "Spare Parts": [
    "Small Appliance Parts & Accessories",
    "Spare Parts",
    "Filters",
    "Replacement Parts",
    "Accessories",
    "Cartridges",
    "Attachments",
    "Cleaning Tools",
  ],
};

export const PRODUCT_CARD_SELECTORS = [
  "[data-testid*='product']",
  "[class*='product']",
  "[class*='Product']",
  "article",
  "li",
];

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
