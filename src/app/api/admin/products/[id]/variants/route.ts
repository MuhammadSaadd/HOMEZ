import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';
import { buildVariantRow, variantInputHasData, type VariantIn } from '@/lib/variantInput';

type Ctx = { params: Promise<{ id: string }> };

const MAX_VARIANTS = 50;
const VARIANT_LIST_SELECT =
  'id,product_id,variant_name,variant_name_ar,color,color_ar,size,capacity,sku,price,old_price_egp,stock,image,images,is_active,sort_order,created_at';

function forbidden() {
  return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
}

async function productIdFrom(context: Ctx) {
  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim() ?? '';
  return UUID_RE.test(id) ? id : '';
}

export async function GET(request: NextRequest, context: Ctx) {
  if (!isAdminRequestAuthorized(request)) return forbidden();
  const productId = await productIdFrom(context);
  if (!productId) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });
  try {
    const admin = getAdminServiceSupabase();
    // Removed colors are deactivated (kept for order history), so the editor lists active ones only.
    const { data, error } = await admin
      .from('product_variants')
      .select(VARIANT_LIST_SELECT)
      .eq('product_id', productId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ ok: false, error: 'Could not load variants.' }, { status: 400 });
    return NextResponse.json({ ok: true, variants: data ?? [] });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}

/**
 * The display name (variant_name) labels order lines. When it was just the color and only the color changed, it
 * follows the new color; a display name the owner typed separately is kept.
 */
function followColorRename(input: VariantIn, before: { color?: string | null; variant_name?: string | null } | undefined): VariantIn {
  if (!before) return input;
  const oldColor = (before.color ?? '').trim();
  const oldName = (before.variant_name ?? '').trim();
  const newColor = String(input.color ?? '').trim();
  const sentName = String(input.variantName ?? input.variant_name ?? '').trim();
  if (oldColor && oldName === oldColor && newColor !== oldColor && (!sentName || sentName === oldName)) {
    return { ...input, variantName: undefined, variant_name: undefined };
  }
  return input;
}

/**
 * Saves the product's full color list. Existing colors are updated in place (their ids stay stable for carts
 * and order history), new ones are inserted, and colors missing from the list are deactivated. Every stock
 * change goes through adjust_stock so it is audited; the product's own stock/price follow by database trigger.
 */
export async function PUT(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const actor = request.headers.get('x-hx-staff-id');
  if (!actor || !UUID_RE.test(actor)) return forbidden();
  const productId = await productIdFrom(context);
  if (!productId) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const list = (parsed.data as { variants?: VariantIn[] } | null)?.variants;
  if (!Array.isArray(list) || list.length > MAX_VARIANTS) {
    return NextResponse.json({ ok: false, error: `variants[] required (at most ${MAX_VARIANTS}).` }, { status: 400 });
  }
  const wanted = list.filter(variantInputHasData);
  for (const v of wanted) {
    const stock = Number(v.stock ?? 0);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
      return NextResponse.json({ ok: false, error: 'Each color needs a whole-number stock between 0 and 100000.' }, { status: 400 });
    }
    if (v.id && !UUID_RE.test(String(v.id))) return NextResponse.json({ ok: false, error: 'Invalid variant id.' }, { status: 400 });
  }

  try {
    const admin = getAdminServiceSupabase();
    const { data: product } = await admin.from('products').select('id,deleted_at').eq('id', productId).maybeSingle();
    if (!product || product.deleted_at) return NextResponse.json({ ok: false, error: 'Product not found.' }, { status: 404 });

    const { data: existingRows, error: loadError } = await admin
      .from('product_variants').select('id,stock,is_active,color,variant_name').eq('product_id', productId);
    if (loadError) return NextResponse.json({ ok: false, error: 'Could not load variants.' }, { status: 400 });
    const existing = new Map((existingRows ?? []).map((r) => [String(r.id), r]));

    const keptIds = new Set<string>();
    for (let index = 0; index < wanted.length; index += 1) {
      const id = wanted[index].id ? String(wanted[index].id) : '';
      const input = followColorRename(wanted[index], existing.get(id));
      const row = buildVariantRow(input, index);
      const stock = Number(input.stock ?? 0);
      let variantId = id;
      if (id && existing.has(id)) {
        const { error } = await admin.from('product_variants').update({ ...row, is_active: true }).eq('id', id).eq('product_id', productId);
        if (error) return NextResponse.json({ ok: false, error: 'Could not save a color.' }, { status: 400 });
      } else {
        const { data: inserted, error } = await admin
          .from('product_variants').insert({ ...row, product_id: productId, stock: 0, is_active: true }).select('id').single();
        if (error || !inserted) return NextResponse.json({ ok: false, error: 'Could not add a color.' }, { status: 400 });
        variantId = String(inserted.id);
      }
      keptIds.add(variantId);
      const before = existing.get(variantId);
      if (!before || Number(before.stock ?? 0) !== stock) {
        const { error } = await admin.rpc('adjust_stock', {
          p_product_id: productId, p_variant_id: variantId, p_new_stock: stock, p_actor: actor, p_reason: 'Product editor (color)',
        });
        if (error) return NextResponse.json({ ok: false, error: 'Could not update a color stock.' }, { status: 400 });
      }
    }

    const removed = Array.from(existing.values()).filter((r) => r.is_active && !keptIds.has(String(r.id))).map((r) => String(r.id));
    if (removed.length) {
      const { error } = await admin.from('product_variants').update({ is_active: false }).in('id', removed);
      if (error) return NextResponse.json({ ok: false, error: 'Could not remove a color.' }, { status: 400 });
    }

    revalidateStorefrontCatalog();
    const [{ data: variants }, { data: refreshed }] = await Promise.all([
      admin.from('product_variants').select(VARIANT_LIST_SELECT).eq('product_id', productId).eq('is_active', true)
        .order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      admin.from('products').select('*').eq('id', productId).maybeSingle(),
    ]);
    return NextResponse.json({ ok: true, variants: variants ?? [], product: refreshed });
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
}
