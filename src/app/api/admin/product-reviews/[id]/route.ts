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
  const raw = parsed.data as { is_approved?: boolean } | null;
  if (!raw || typeof raw.is_approved !== 'boolean') {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  const { error } = await admin.from('product_reviews').update({ is_approved: raw.is_approved }).eq('id', id);
  if (error) {
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not update review.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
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
  if (!id) return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 });

  const admin = getAdminServiceSupabase();
  const { error } = await admin.from('product_reviews').delete().eq('id', id);
  if (error) {
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not delete review.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
