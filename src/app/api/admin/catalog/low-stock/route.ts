import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';

export const dynamic = 'force-dynamic';

const LOW_STOCK_MAX = 2;

type Item = {
  /** Row key: the product id, or "<product id>::<color id>" for one color of a product sold in colors. */
  id: string;
  productId: string;
  variantId: string | null;
  sku: string;
  name: string;
  nameAr: string;
  color: string;
  colorAr: string;
  image: string;
  stock: number;
};

/**
 * Published products with 0-2 units, read live from the database (most urgent first). A product sold in colors
 * is listed per color (its own total is just the sum), so a sold-out color is visible even when others are not.
 */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = getAdminServiceSupabase();
    const [plain, colored] = await Promise.all([
      admin
        .from('products')
        .select('id,sku,name_en,name,name_ar,stock,stock_count,image,has_variants')
        .is('deleted_at', null)
        .eq('is_active', true)
        .eq('client_approved', true)
        .not('has_variants', 'is', true)
        .or(`stock_count.lte.${LOW_STOCK_MAX},and(stock_count.is.null,stock.lte.${LOW_STOCK_MAX}),and(stock_count.is.null,stock.is.null)`)
        .limit(500),
      admin
        .from('product_variants')
        .select('id,product_id,sku,color,color_ar,variant_name,variant_name_ar,stock,image,products!product_variants_product_id_fkey!inner(id,sku,name_en,name,name_ar,image,is_active,client_approved,deleted_at)')
        .eq('is_active', true)
        .or(`stock.lte.${LOW_STOCK_MAX},stock.is.null`)
        .eq('products.is_active', true)
        .eq('products.client_approved', true)
        .is('products.deleted_at', null)
        .limit(500),
    ]);
    if (plain.error || colored.error) return NextResponse.json({ ok: false, error: 'Could not load stock.' }, { status: 400 });

    const items: Item[] = (plain.data ?? []).map((r) => ({
      id: String(r.id),
      productId: String(r.id),
      variantId: null,
      sku: (r.sku as string | null) ?? '',
      name: (r.name_en as string | null) || (r.name as string | null) || '',
      nameAr: (r.name_ar as string | null) ?? '',
      color: '',
      colorAr: '',
      image: (r.image as string | null) ?? '',
      stock: Math.max(0, Number(r.stock_count ?? r.stock ?? 0) || 0),
    }));
    for (const v of colored.data ?? []) {
      const p = (Array.isArray(v.products) ? v.products[0] : v.products) as Record<string, string | null> | undefined;
      if (!p) continue;
      const color = (v.color as string | null) || (v.variant_name as string | null) || '';
      items.push({
        id: `${p.id}::${v.id}`,
        productId: String(p.id),
        variantId: String(v.id),
        // The product SKU (not the color's) so "open product" finds it in the Products list.
        sku: p.sku ?? '',
        name: p.name_en || p.name || '',
        nameAr: p.name_ar ?? '',
        color,
        colorAr: (v.color_ar as string | null) || (v.variant_name_ar as string | null) || color,
        image: (v.image as string | null) || p.image || '',
        stock: Math.max(0, Number(v.stock ?? 0) || 0),
      });
    }
    items.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name) || a.color.localeCompare(b.color));

    const counts = { soldOut: 0, one: 0, two: 0 };
    for (const i of items) {
      if (i.stock <= 0) counts.soldOut += 1;
      else if (i.stock === 1) counts.one += 1;
      else counts.two += 1;
    }
    return NextResponse.json({ ok: true, counts, items, checkedAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
