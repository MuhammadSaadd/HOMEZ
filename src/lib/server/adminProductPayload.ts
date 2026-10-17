/**
 * Whitelisted product columns for admin write APIs — unknown keys are dropped.
 */

import { adminImportSourceFieldsEnabled } from '@/lib/server/adminFeatureFlags';

/** Blocked from normal admin PATCH/POST bodies unless import tooling is enabled server-side */
const IMPORT_ONLY_WRITE_KEYS = new Set([
  'reference_source',
  'reference_url',
  'image_source_url',
  'source_original_name',
  'source_confidence',
  'source_notes',
  'market_reference_source',
  'market_reference_url',
  'product_page_url',
]);

export const ADMIN_PRODUCT_WRITE_KEYS = new Set<string>([
  'name',
  'name_en',
  'name_ar',
  'brand',
  'price',
  'market_price',
  'offer_end_date',
  'competitor_name',
  'competitor_url',
  'category',
  'category_ar',
  'category_slug',
  'category_parent',
  'subcategory',
  'stock',
  'stock_count',
  'image',
  'image_url',
  'images',
  'description',
  'description_ar',
  'specifications',
  'specs',
  'key_features',
  'warranty_note',
  'compatibility',
  'image_status',
  'image_quality',
  'manual_upload_required',
  'needs_image',
  'needs_review',
  'needs_price',
  'is_active',
  'visible',
  'is_featured',
  'is_on_sale',
  'is_cheapest',
  'show_urgency_badge',
  'activation_status',
  'sku',
  'model',
  'client_approved',
  'featured_homepage',
  'has_variants',
  'old_price',
  'old_price_egp',
  'discount_percent',
  'image_flags',
  'image_score',
  'is_offer',
  'price_strategy',
  'pricing_warning',
]);

const MAX_STRING = 32000;

function clampPrimitive(key: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    if (['price', 'market_price'].includes(key) && value < 0) return undefined;
    return value;
  }
  if (typeof value === 'string') {
    return value.trim().slice(0, MAX_STRING) || null;
  }
  if (typeof value === 'object') {
    if (value instanceof Array) {
      if (key === 'image_flags') {
        return value
          .map((x) => String(x ?? '').trim())
          .filter(Boolean)
          .slice(0, 80);
      }
      return value;
    }
    if (value.constructor === Object) return value as Record<string, unknown>;
  }
  return undefined;
}

export function pickWhitelistedProductRow(body: Record<string, unknown>): Record<string, unknown> {
  const allowImportSources = adminImportSourceFieldsEnabled();
  const out: Record<string, unknown> = {};
  for (const [rawKey, rawVal] of Object.entries(body)) {
    const importKey = IMPORT_ONLY_WRITE_KEYS.has(rawKey);
    if (importKey) {
      if (!allowImportSources) continue;
    } else if (!ADMIN_PRODUCT_WRITE_KEYS.has(rawKey)) {
      continue;
    }
    const v = clampPrimitive(rawKey, rawVal);
    if (v !== undefined) out[rawKey] = v;
  }
  return out;
}
