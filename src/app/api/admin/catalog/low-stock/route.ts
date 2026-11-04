import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';

export const dynamic = 'force-dynamic';

const LOW_STOCK_MAX = 2;

/** Published products with 0-2 units, read live from the database (most urgent first). */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const admin = getAdminServiceSupabase();
    const { data, error } = await admin
      .from('products')
      .select('id,sku,name_en,name,name_ar,stock,stock_count,image')
      .is('deleted_at', null)
      .eq('is_active', true)
      .eq('client_approved', true)
      .or(`stock_count.lte.${LOW_STOCK_MAX},and(stock_count.is.null,stock.lte.${LOW_STOCK_MAX}),and(stock_count.is.null,stock.is.null)`)
      .limit(500);
    if (error) return NextResponse.json({ ok: false, error: 'Could not load stock.' }, { status: 400 });
    const items = (data ?? [])
      .map((r) => ({
        id: r.id as string,
        sku: (r.sku as string | null) ?? '',
        name: (r.name_en as string | null) || (r.name as string | null) || '',
        nameAr: (r.name_ar as string | null) ?? '',
        image: (r.image as string | null) ?? '',
        stock: Math.max(0, Number(r.stock_count ?? r.stock ?? 0) || 0),
      }))
      .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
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
