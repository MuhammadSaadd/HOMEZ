import { unstable_cache } from 'next/cache';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { STOREFRONT_CATALOG_TAG } from '@/lib/server/storefrontCacheInvalidation';
import type { PublicProductColor } from '@/lib/productColors';

/** Active colors of live products sold in colors, keyed by product id, in product-page order. Public fields only. */
async function readColors(): Promise<Record<string, PublicProductColor[]>> {
  const admin = getAdminServiceSupabase();
  const out: Record<string, PublicProductColor[]> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('product_variants')
      .select('id,product_id,color,variant_name,color_ar,variant_name_ar,price,old_price_egp,stock,sort_order,products!product_variants_product_id_fkey!inner(is_active,client_approved,deleted_at)')
      .eq('is_active', true)
      .eq('products.is_active', true)
      .eq('products.client_approved', true)
      .is('products.deleted_at', null)
      .order('product_id')
      .order('sort_order')
      .order('created_at')
      .range(from, from + 999);
    if (error) throw new Error('Could not load product colors.');
    for (const v of data ?? []) {
      const price = Number(v.price) > 0 ? Number(v.price) : null;
      const was = Number(v.old_price_egp) > 0 ? Number(v.old_price_egp) : null;
      (out[v.product_id] ??= []).push({
        id: v.id,
        color: v.color || v.variant_name || '',
        colorAr: v.color_ar || v.variant_name_ar || null,
        price,
        oldPrice: was,
        inStock: Number(v.stock) > 0,
      });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

const cached = unstable_cache(readColors, ['storefront-product-colors-v1'], { revalidate: 300, tags: [STOREFRONT_CATALOG_TAG] });

/** Empty on any failure: cards then show the "From" price without color dots. */
export async function getPublicProductColors(): Promise<Record<string, PublicProductColor[]>> {
  try {
    return await cached();
  } catch {
    return {};
  }
}
