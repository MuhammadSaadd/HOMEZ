import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

/** Stock quantity change with audit trail (movement row + audit log). Middleware enforces inventory.adjust. */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const actor = request.headers.get('x-hx-staff-id');
  if (!actor || !UUID_RE.test(actor)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const b = parsed.data as { product_id?: unknown; variant_id?: unknown; new_stock?: unknown; reason?: unknown } | null;
  const productId = typeof b?.product_id === 'string' ? b.product_id.trim() : '';
  const variantId = typeof b?.variant_id === 'string' && b.variant_id.trim() ? b.variant_id.trim() : null;
  const newStock = typeof b?.new_stock === 'number' ? b.new_stock : NaN;
  const reason = typeof b?.reason === 'string' && b.reason.trim() ? b.reason.trim().slice(0, 300) : 'manual adjustment';
  if (!UUID_RE.test(productId) || (variantId && !UUID_RE.test(variantId))
      || !Number.isInteger(newStock) || newStock < 0 || newStock > 100000) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  try {
    const admin = getAdminServiceSupabase();
    const { data, error } = await admin.rpc('adjust_stock', {
      p_product_id: productId, p_variant_id: variantId, p_new_stock: newStock, p_actor: actor, p_reason: reason,
    });
    if (error) {
      const code = String(error.message ?? '');
      if (code === 'NOT_FOUND') return NextResponse.json({ ok: false, error: 'Product not found.' }, { status: 404 });
      if (code === 'VARIANT_REQUIRED') {
        return NextResponse.json({ ok: false, error: 'This product has colors: adjust the stock of each color instead.' }, { status: 409 });
      }
      return NextResponse.json({ ok: false, error: 'Could not update stock.' }, { status: 400 });
    }
    revalidateStorefrontCatalog();
    const { data: product } = await admin.from('products').select('*').eq('id', productId).maybeSingle();
    return NextResponse.json({ ok: true, adjustment: data, product });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
