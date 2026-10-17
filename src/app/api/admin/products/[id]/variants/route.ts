import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';

type Ctx = { params: Promise<{ id: string }> | { id: string } };

function forbidden() {
  return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
}

type VariantIn = {
  variantName?: string;
  variant_name?: string;
  color?: string;
  size?: string;
  capacity?: string;
  price?: number | string | null;
  stock?: number | string;
  image?: string | null;
};

const VARIANT_LIST_SELECT = 'id,product_id,variant_name,color,size,capacity,price,stock,image,is_active,created_at';

export async function GET(request: NextRequest, context: Ctx) {
  if (!isAdminRequestAuthorized(request)) return forbidden();
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const productId = resolved.id?.trim();
  if (!productId) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const { data, error } = await admin
    .from('product_variants')
    .select(VARIANT_LIST_SELECT)
    .eq('product_id', productId)
    .order('created_at', { ascending: true });
  if (error) {
    return NextResponse.json({ ok: false, error: 'Could not load variants.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, variants: data ?? [] });
}

export async function PUT(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const productId = resolved.id?.trim();
  if (!productId) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.data as { variants?: VariantIn[] } | null;
  const list = raw?.variants;
  if (!Array.isArray(list)) return NextResponse.json({ ok: false, error: 'variants[] required.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  await admin.from('product_variants').delete().eq('product_id', productId);

  const active = list.filter((v) => (
    String(v.variantName ?? v.variant_name ?? '').trim()
    || String(v.color ?? '').trim()
    || String(v.size ?? '').trim()
    || String(v.capacity ?? '').trim()
    || (v.price != null && String(v.price).trim() !== '')
    || String(v.stock ?? '').trim() !== ''
    || String(v.image ?? '').trim()
  ));

  if (active.length > 0) {
    const rows = active.map((variant) => {
      const vn = String(variant.variantName ?? variant.variant_name ?? '').trim()
        || [variant.color, variant.size, variant.capacity].filter(Boolean).join(' / ') || 'Variant';
      const stock = Math.max(0, Math.floor(Number(variant.stock) || 0));
      let priceNum: number | null = null;
      if (variant.price !== undefined && variant.price !== null && String(variant.price).trim() !== '') {
        const p = Number(variant.price);
        if (Number.isFinite(p)) priceNum = p;
      }
      return {
        product_id: productId,
        variant_name: vn.slice(0, 480),
        color: String(variant.color ?? '').trim().slice(0, 120) || null,
        size: String(variant.size ?? '').trim().slice(0, 120) || null,
        capacity: String(variant.capacity ?? '').trim().slice(0, 120) || null,
        price: priceNum,
        stock,
        image: String(variant.image ?? '').trim().slice(0, 2048) || null,
        is_active: true,
      };
    });

    const { error: insertError } = await admin.from('product_variants').insert(rows);
    if (insertError) {
      if (process.env.NODE_ENV !== 'production') console.warn(insertError);
      return NextResponse.json({ ok: false, error: 'Could not save variants.' }, { status: 400 });
    }
  }

  const hasVariants = active.length > 0;
  const { error: flagError } = await admin.from('products').update({ has_variants: hasVariants }).eq('id', productId);
  if (flagError && process.env.NODE_ENV !== 'production') console.warn(flagError);

  return NextResponse.json({ ok: true });
}
