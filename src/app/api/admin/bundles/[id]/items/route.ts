import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';

type Ctx = { params: Promise<{ id: string }> | { id: string } };

type ItemPayload = { product_id: string; role?: string | null; sort_order?: number };

export async function PUT(request: NextRequest, context: Ctx) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const resolved = await Promise.resolve(context.params);
  const bundleId = resolved.id?.trim();
  if (!bundleId) return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.data as { items?: ItemPayload[] } | null;
  const items = Array.isArray(raw?.items) ? raw!.items : null;
  if (!items?.length || items.some((it) => !it.product_id?.trim())) {
    return NextResponse.json({ ok: false, error: 'Invalid payload: items[].product_id required.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const del = await admin.from('bundle_items').delete().eq('bundle_id', bundleId);
  if (del.error) return NextResponse.json({ ok: false, error: 'Could not reset bundle items.' }, { status: 400 });

  const rows = items.map((it, i) => ({
    bundle_id: bundleId,
    product_id: it.product_id.trim(),
    role: typeof it.role === 'string' && it.role.trim() ? it.role.trim() : null,
    sort_order: typeof it.sort_order === 'number' ? Math.floor(it.sort_order) : i,
  }));

  const ins = await admin.from('bundle_items').insert(rows);
  if (ins.error) {
    if (process.env.NODE_ENV !== 'production') console.warn(ins.error);
    return NextResponse.json({ ok: false, error: 'Could not save bundle items.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
