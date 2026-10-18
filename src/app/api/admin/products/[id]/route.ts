import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { pickWhitelistedProductRow } from '@/lib/server/adminProductPayload';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { adminImportSourceFieldsEnabled } from '@/lib/server/adminFeatureFlags';
import { adminProductSelectList } from '@/lib/server/adminSnapshotSelect';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

function safeError(lastErr?: unknown) {
  const code = (lastErr as { code?: string } | undefined)?.code;
  const extra = code === '42703' ? { code: '42703' as const } : {};
  return NextResponse.json({ ok: false, error: 'Could not update product.', ...extra }, { status: 400 });
}

type Ctx = { params: Promise<{ id: string }> | { id: string } };

export async function GET(request: NextRequest, context: Ctx) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim();
  if (!id) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const selectCols = adminProductSelectList(adminImportSourceFieldsEnabled());
  const { data, error } = await admin.from('products').select(selectCols).eq('id', id).maybeSingle();
  if (error) {
    if (process.env.NODE_ENV !== 'production') console.warn('[admin-products GET]', id, error);
    return NextResponse.json({ ok: false, error: 'Could not load product.' }, { status: 400 });
  }
  if (!data) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, product: data });
}

export async function PATCH(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim();
  if (!id) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;

  const raw = parsed.data as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });

  const row = pickWhitelistedProductRow(raw);
  if (!Object.keys(row).length) return NextResponse.json({ ok: false, error: 'No valid fields.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const attempts: Record<string, unknown>[] = [row];
  attempts.push({
    ...(typeof row.name === 'string' ? { name: row.name } : {}),
    ...(typeof row.price === 'number' ? { price: row.price } : {}),
    ...(row.market_price != null ? { market_price: row.market_price } : {}),
    ...(row.competitor_name != null ? { competitor_name: row.competitor_name } : {}),
    ...(row.competitor_url != null ? { competitor_url: row.competitor_url } : {}),
    ...(row.category != null ? { category: row.category } : {}),
    ...(row.stock != null ? { stock: row.stock } : {}),
    ...(row.image != null ? { image: row.image } : {}),
    ...(row.description != null ? { description: row.description } : {}),
    ...(row.is_active != null ? { is_active: row.is_active } : {}),
    ...(row.is_cheapest != null ? { is_cheapest: row.is_cheapest } : {}),
    ...(typeof row.specs === 'object' && row.specs ? { specs: row.specs } : {}),
  });

  const responseCols = adminProductSelectList(adminImportSourceFieldsEnabled());

  let lastErr: unknown;
  for (const body of attempts) {
    const keys = Object.keys(body).filter((k) => body[k as keyof typeof body] !== undefined);
    if (!keys.length) continue;
    const { data, error } = await admin.from('products').update(body).eq('id', id).select(responseCols).maybeSingle();
    if (!error && data) {
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, product: data });
    }
    lastErr = error;
    const code = (error as { code?: string })?.code;
    if (code && code !== '42703') break;
  }
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[admin-products PATCH]', id, lastErr);
  }
  return safeError(lastErr);
}

export async function DELETE(request: NextRequest, context: Ctx) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
  const resolved = await Promise.resolve(context.params);
  const id = resolved.id?.trim();
  if (!id) return NextResponse.json({ ok: false, error: 'Missing id.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const { error } = await admin.from('products').delete().eq('id', id);
  if (error) {
    if (process.env.NODE_ENV !== 'production') console.warn('[admin-products DELETE]', error);
    return NextResponse.json({ ok: false, error: 'Could not delete product.' }, { status: 400 });
  }
  revalidateStorefrontCatalog();
  return NextResponse.json({ ok: true });
}
