import { adminImportSourceFieldsEnabled } from '@/lib/server/adminFeatureFlags';

const PRODUCT_SOURCE_COLUMNS = [
  'reference_source',
  'reference_url',
  'image_source_url',
  'source_original_name',
  'source_confidence',
  'source_notes',
  'market_reference_source',
  'market_reference_url',
  'product_page_url',
  'expected_local_filename',
  'correction_notes',
  'deleted_at',
] as const;

const PRODUCT_ADMIN_CORE = [
  'id',
  'name',
  'name_en',
  'name_ar',
  'brand',
  'model',
  'sku',
  'price',
  'price_egp',
  'market_price',
  'old_price',
  'old_price_egp',
  'discount_percent',
  'category',
  'category_ar',
  'category_slug',
  'category_parent',
  'subcategory',
  'stock',
  'stock_count',
  'in_stock',
  'image',
  'image_url',
  'images',
  'description',
  'description_en',
  'description_ar',
  'short_description_en',
  'short_description_ar',
  'specs',
  'specifications',
  'key_features',
  'warranty_note',
  'compatibility',
  'warranty_text',
  'delivery_text',
  'rating',
  'reviews_count',
  'is_active',
  'visible',
  'is_featured',
  'is_on_sale',
  'is_best_seller',
  'is_cheapest',
  'show_urgency_badge',
  'offer_end_date',
  'featured_homepage',
  'has_variants',
  'gradient',
  'icon',
  'image_placeholder_type',
  'image_status',
  'image_quality',
  'manual_upload_required',
  'needs_image',
  'needs_review',
  'needs_price',
  'needs_client_approval',
  'activation_status',
  'client_approved',
  'image_flags',
  'image_score',
  'is_offer',
  'price_strategy',
  'pricing_warning',
  'competitor_name',
  'competitor_url',
  'created_at',
  'updated_at',
] as const;

export function adminProductSelectList(includeSources: boolean): string {
  const cols: string[] = [...PRODUCT_ADMIN_CORE];
  if (includeSources) cols.push(...PRODUCT_SOURCE_COLUMNS);
  return cols.join(',');
}

const CATEGORY_ADMIN = [
  'id',
  'name_en',
  'name_ar',
  'name',
  'slug',
  'parent_slug',
  'is_active',
  'description_en',
  'description_ar',
  'icon',
  'gradient',
  'product_count',
  'products_count',
  'created_at',
  'updated_at',
].join(',');

export { CATEGORY_ADMIN };

const ORDER_ADMIN_SAFE = [
  'id',
  'customer_name',
  'first_name',
  'last_name',
  'phone',
  'email',
  'city',
  'governorate',
  'address',
  'area',
  'notes',
  'product_summary',
  'product',
  'subtotal',
  'shipping_fee',
  'total',
  'grand_total',
  'status',
  'payment_method',
  'item_count',
  'created_at',
  'archived_at',
  'reference',
  'is_test',
  'payment_provider',
  'payment_status',
  'payment_environment',
  'payment_reference',
  'gateway_order_id',
  'paid_at',
].join(',');

/** Notes/address minimized in UI — still needed for dashboard intel; no source columns exist on orders table. */
export { ORDER_ADMIN_SAFE };

const ORDER_ITEM_ADMIN = [
  'id',
  'order_id',
  'product_id',
  'product_name',
  'product_name_ar',
  'quantity',
  'unit_price',
  'line_total',
  'image_url',
].join(',');

export { ORDER_ITEM_ADMIN };

const REVIEW_ADMIN = [
  'id',
  'product_id',
  'customer_name',
  'rating',
  'comment',
  'is_approved',
  'created_at',
].join(',');

export { REVIEW_ADMIN };

const HOMEPAGE_ADMIN_BASE = [
  'id',
  'section_key',
  'key',
  'section_type',
  'type',
  'title',
  'title_ar',
  'subtitle',
  'subtitle_ar',
  'badge',
  'badge_ar',
  'desktop_image',
  'image_url',
  'image',
  'mobile_image',
  'mobile_image_url',
  'image_mobile',
  'button_label',
  'button_label_ar',
  'link_url',
  'button_url',
  'secondary_button_label',
  'secondary_button_label_ar',
  'secondary_button_url',
  'is_active',
  'active',
  'sort_order',
  'limit_count',
  'metadata',
].join(',');

const HOMEPAGE_ADMIN_SOURCE = 'source_type,source_value';

export function homepageSectionSelectForAdmin(): string {
  return adminImportSourceFieldsEnabled()
    ? `${HOMEPAGE_ADMIN_BASE},${HOMEPAGE_ADMIN_SOURCE}`
    : HOMEPAGE_ADMIN_BASE;
}

const CONTACT_ADMIN = [
  'id',
  'name',
  'phone',
  'email',
  'subject',
  'message',
  'status',
  'created_at',
].join(',');

export { CONTACT_ADMIN };
