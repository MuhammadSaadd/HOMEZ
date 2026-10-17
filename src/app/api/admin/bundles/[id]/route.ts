import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';

type Ctx = { params: Promise<{ id: string }> | { id: string } };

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
  if (!id) return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });

  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.data as {
    is_active?: boolean;
    title?: string | null;
    description?: string | null;
    sort_order?: number;
    discount_type?: string | null;
    discount_value?: number | null;
    bundle_price_egp?: number | null;
  } | null;
  if (!raw || typeof raw !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof raw.is_active === 'boolean') patch.is_active = raw.is_active;
  if ('title' in raw) patch.title = raw.title ?? null;
  if ('description' in raw) patch.description = raw.description ?? null;
  if (typeof raw.sort_order === 'number' && Number.isFinite(raw.sort_order)) patch.sort_order = Math.floor(raw.sort_order);
  if ('discount_type' in raw) patch.discount_type = raw.discount_type ?? null;
  if (typeof raw.discount_value === 'number' && Number.isFinite(raw.discount_value)) patch.discount_value = raw.discount_value;
  if ('bundle_price_egp' in raw) {
    const v = raw.bundle_price_egp;
    patch.bundle_price_egp = v == null ? null : (Number.isFinite(v) ? v : null);
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, error: 'No fields to update.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const attempt = await admin.from('bundles').update(patch).eq('id', id);
  if (attempt.error && attempt.error.message?.includes('bundle_price_egp')) {
    const { bundle_price_egp: _drop, ...rest } = patch;
    if (Object.keys(rest).length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Column bundle_price_egp not installed. Run sql/migration-bundle-price-egp.sql' },
        { status: 400 },
      );
    }
    const retry = await admin.from('bundles').update(rest).eq('id', id);
    if (retry.error) {
      if (process.env.NODE_ENV !== 'production') console.warn(retry.error);
      return NextResponse.json({ ok: false, error: 'Could not update bundle.' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, warn: 'bundle_price_egp column missing; other fields saved.' });
  }
  if (attempt.error) {
    if (process.env.NODE_ENV !== 'production') console.warn(attempt.error);
    return NextResponse.json({ ok: false, error: 'Could not update bundle.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
