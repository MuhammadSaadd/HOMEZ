export type Category =
  | 'Coffee'
  | 'Coffee Machines'
  | 'Small Appliances'
  | 'Personal Care'
  | 'Health Care'
  | 'Spare Parts';

export type PricingStatus = 'valid' | 'review' | 'reject';
export type ImageStatus = 'clean' | 'review' | 'reject';
export type ActivationStatus = 'ready' | 'review';
export type ImageBackgroundMode = 'transparent_like' | 'white_packshot' | 'needs_cleanup' | 'reject';
export type SpecsStatus = 'complete' | 'partial' | 'missing';

export interface ProductRow {
  name: string;
  brand: string;
  model: string;
  category: Category;
  subcategory: string;
  price: number | '';
  market_price: number | '';
  image: string;
  images: string;               // JSON array string
  image_background_mode: ImageBackgroundMode;
  description: string;
  specifications: string;       // JSON object string
  key_features: string;         // JSON array string
  warranty_note: string;
  compatibility: string;
  stock: number;
  is_active: boolean;
  is_featured: boolean;
  is_offer: boolean;
  needs_review: boolean;
  activation_status: ActivationStatus;
  specs_status: SpecsStatus;
  pricing_status: PricingStatus;
  image_status: ImageStatus;
  image_quality: 'high' | 'medium' | 'low' | '';
  image_flags: string;          // JSON array string
  image_score: number | '';
  reference_source: string;
  reference_url: string;
  image_source_url: string;
  product_page_url: string;
  missing_image_url: boolean;
  has_product_page_url: boolean;
  missing_price: boolean;
  needs_manual_image_extraction: boolean;
  needs_price: boolean;
  needs_image: boolean;
  needs_client_approval: boolean;
  client_approved: boolean;
  source_confidence: 'high' | 'medium' | 'low';
  source_notes: string;
  expected_local_filename: string;
  manual_upload_required: boolean;
  manual_image_status: 'missing' | 'local_pending' | 'ready';
}

export interface ProductInput {
  name: string;
  brand: string;
  model: string;
  category: Category;
  subcategory: string;
  price_egp: number | null;     // null = no price from PDF, must go to review
  specs: Record<string, string>;
  key_features: string[];
  description: string;
  compatibility?: string;
  warranty_note?: string;       // per-product note; overridden by WARRANTY_NOTE at build time
  image_url?: string;           // external source URL (btech/raya/amazon only)
  image_source?: string;        // e.g. 'B.TECH', 'Amazon.eg'
  product_page_url?: string;    // exact matched product page URL (official/btech/amazon)
  // Workflow metadata (optional, defaults applied at rebuild time)
  needs_price?: boolean;
  needs_image?: boolean;
  needs_client_approval?: boolean;
  client_approved?: boolean;
  source_confidence?: 'high' | 'medium' | 'low';
  source_notes?: string;
  expected_local_filename?: string;
  manual_upload_required?: boolean;
  manual_image_status?: 'missing' | 'local_pending' | 'ready';
  source_pdf?: 'specialist' | 'small_appliances';
}

export interface CatalogSummary {
  build_date: string;
  total_input_rows: number;
  ready_rows_by_category: Record<string, number>;
  review_rows_by_category: Record<string, number>;
  missing_image_count: number;
  missing_price_count: number;
  specs_complete: number;
  specs_partial: number;
  specs_missing: number;
  top_brands_by_category: Record<string, string[]>;
  contamination_removed: ContaminationReport;
  review_reason_counts: {
    missing_image_url: number;
    has_product_page_url: number;
    missing_price: number;
    needs_manual_image_extraction: number;
    with_product_page_but_missing_image: number;
    missing_product_page_and_image: number;
  };
  coffee_products_with_product_page_url: number;
  coffee_products_still_needing_image_sourcing: number;
  small_appliances_missing_prices: number;
  remaining_risks: string[];
  build_result: 'success' | 'partial' | 'failed';
}

export interface ContaminationReport {
  energy_drinks_removed: number;
  candy_removed: number;
  syrups_removed: number;
  food_items_removed: number;
  non_appliance_machines_removed: number;
  corrupted_prices_fixed: number;
  barcode_models_flagged: number;
  wrong_category_moved: number;
}
