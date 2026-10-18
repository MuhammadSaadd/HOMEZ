import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveStorefrontPrimaryImageUrl } from '@/lib/storefrontNormalize';
import { isDeniedPublicBrand } from '@/lib/brandDisplay';

/**
 * Slim columns for storefront listing / filters / search ranking (no heavy text fields).
 */
export const STOREFRONT_CATALOG_SLIM_SELECT = [
  'id',
  'name',
  'name_en',
  'name_ar',
  'price',
  'price_egp',
  'category',
  'category_ar',
  'category_slug',
  'category_parent',
  'subcategory',
  'model',
  'sku',
  'compatibility',
  'brand',
  'image',
  'image_url',
  'images',
  'gallery_images',
  'is_active',
  'client_approved',
  'hidden',
  'archived',
  'deleted_at',
  'is_on_sale',
  'market_price',
  'old_price_egp',
  'stock_count',
  'stock',
  'in_stock',
  'created_at',
  'updated_at',
  'is_featured',
  'featured_homepage',
  'needs_price',
  'price_strategy',
].join(',');

/**
 * PostgREST OR for rows that might have display art (narrows DB work before JS image resolution).
 * If optional columns are missing, callers may retry with a narrower fragment.
 */
export const STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY = [
  'and(image.not.is.null,image.neq.)',
  'and(image_url.not.is.null,image_url.neq.)',
  'and(images.not.is.null,images.neq.[])',
].join(',');

export const STOREFRONT_DB_HAS_IMAGE_OR_EXTENDED = [
  STOREFRONT_DB_HAS_IMAGE_OR_PRIMARY,
  'and(gallery_images.not.is.null,gallery_images.neq.[])',
].join(',');

const BATCH_SIZE = 1000;
const MAX_BATCHES = 40;

/**
 * Public-safe visibility aligned with product rules: active, approved, priced, art, not hidden/archived/deleted.
 */
export function rowIsStorefrontPublicVisible(row: Record<string, unknown>): boolean {
  if (row.is_active !== true) return false;
  if (row.client_approved !== true) return false;
  const price = Number(row.price ?? row.price_egp ?? 0);
  if (!Number.isFinite(price) || price <= 0) return false;
  if (row.hidden === true) return false;
  if (row.archived === true) return false;
  const del = row.deleted_at;
  if (del != null && String(del).trim() !== '') return false;
  const img = resolveStorefrontPrimaryImageUrl(row).trim();
  if (!img) return false;
  const brand = typeof row.brand === 'string' ? row.brand : '';
  if (isDeniedPublicBrand(brand)) return false;
  return true;
}

/**
 * Pull all storefront-eligible slim rows in batches (server-side only, anon or service per route).
 */
export async function fetchAllStorefrontSlimCatalogRows(
  client: SupabaseClient,
  imageOrFragment: string,
): Promise<{ rows: Record<string, unknown>[]; error: string | null }> {
  const out: Record<string, unknown>[] = [];
  for (let b = 0; b < MAX_BATCHES; b += 1) {
    const from = b * BATCH_SIZE;
    const to = from + BATCH_SIZE - 1;
    const q = client
      .from('products')
      .select(STOREFRONT_CATALOG_SLIM_SELECT)
      .eq('is_active', true)
      .eq('client_approved', true)
      .or('price.gt.0,price_egp.gt.0')
      .or(imageOrFragment)
      .order('id', { ascending: true })
      .range(from, to);
    const { data, error } = await q;
    if (error) {
      return { rows: [], error: error.message ?? 'catalog query failed' };
    }
    const chunk = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
    for (const row of chunk) {
      if (rowIsStorefrontPublicVisible(row)) out.push(row);
    }
    if (chunk.length < BATCH_SIZE) break;
  }
  return { rows: out, error: null };
}
