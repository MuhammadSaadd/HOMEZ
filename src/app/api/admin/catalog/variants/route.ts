import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';

export const dynamic = 'force-dynamic';

/** Active colors of all live products, for the Inventory tab (stock per color). Read-only. */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = getAdminServiceSupabase();
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin
        .from('product_variants')
        .select('id,product_id,sku,color,color_ar,variant_name,variant_name_ar,price,stock,image,sort_order,products!product_variants_product_id_fkey!inner(deleted_at)')
        .eq('is_active', true)
        .is('products.deleted_at', null)
        .order('product_id')
        .order('sort_order')
        .range(from, from + 999);
      if (error) return NextResponse.json({ ok: false, error: 'Could not load colors.' }, { status: 400 });
      rows.push(...(data ?? []).map(({ products: _p, ...v }) => v));
      if (!data || data.length < 1000) break;
    }
    return NextResponse.json({ ok: true, variants: rows });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
