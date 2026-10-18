import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_BULK_JSON_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { adminImportSourceFieldsEnabled } from '@/lib/server/adminFeatureFlags';
import { adminProductSelectList } from '@/lib/server/adminSnapshotSelect';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

export async function POST(request: NextRequest) {
  const rejected = rejectAdminMutationIfInvalid(request);
  if (rejected) return rejected;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const parsed = await parseJsonBody(request, ADMIN_BULK_JSON_MAX_BYTES);
  if (!parsed.ok) return parsed.response;

  const raw = parsed.data as {
    operation?: string;
    ids?: unknown;
    payload?: Record<string, unknown>;
  } | null;

  if (!raw?.operation || !Array.isArray(raw.ids)) {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const ids = (raw.ids as unknown[])
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
  if (!ids.length) return NextResponse.json({ ok: false, error: 'No ids.' }, { status: 400 });
  if (ids.length > 400) {
    return NextResponse.json({ ok: false, error: 'Too many ids.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const operation = raw.operation;

  const responseCols = adminProductSelectList(adminImportSourceFieldsEnabled());

  const tryUpdateChain = async (bodies: Record<string, unknown>[]) => {
    let lastErr: unknown;
    for (const body of bodies) {
      if (!Object.keys(body).length) continue;
      const { data, error } = await admin.from('products').update(body).in('id', ids).select(responseCols);
      if (!error) return data;
      lastErr = error;
      const code = (error as { code?: string })?.code;
      if (code && code !== '42703') break;
    }
    return Promise.reject(lastErr);
  };

  try {
    if (operation === 'bulk_set_active') {
      const active = Boolean(raw.payload?.active ?? raw.payload?.is_active);
      const primary = active
        ? { is_active: true, needs_review: false, activation_status: 'ready' }
        : { is_active: false, needs_review: true, activation_status: 'do_not_activate' };
      const fallback = active ? { is_active: true, needs_review: false } : { is_active: false, needs_review: true };
      const minimal = { is_active: active };
      const rows = await tryUpdateChain([primary, fallback, minimal]);
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, products: rows ?? [] });
    }

    if (operation === 'bulk_deactivate_fallback') {
      const primary = { is_active: false, needs_review: true, activation_status: 'do_not_activate' };
      const fallback = { is_active: false, needs_review: true };
      const minimal = { is_active: false };
      const rows = await tryUpdateChain([primary, fallback, minimal]);
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true, products: rows ?? [] });
    }

    if (operation === 'bulk_delete') {
      const del = await admin.from('products').delete().in('id', ids);
      if (!del.error) {
        revalidateStorefrontCatalog();
        return NextResponse.json({ ok: true });
      }
      const dc = String((del.error as { code?: string }).code ?? '');
      if (dc === '23503') {
        return NextResponse.json(
          { ok: false, error: 'Delete blocked by linked records.', code: '23503' },
          { status: 400 },
        );
      }
      throw del.error;
    }

    if (operation === 'mark_cheapest' && ids.length === 1) {
      const v = Boolean(raw.payload?.is_cheapest);
      await admin.from('products').update({ is_cheapest: v }).eq('id', ids[0]).select(responseCols).maybeSingle();
      revalidateStorefrontCatalog();
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported operation.' }, { status: 400 });
  } catch (e) {
    if (process.env.NODE_ENV !== 'production') console.warn('[admin batch]', operation, e);
    return NextResponse.json({ ok: false, error: 'Batch operation failed.' }, { status: 400 });
  }
}
