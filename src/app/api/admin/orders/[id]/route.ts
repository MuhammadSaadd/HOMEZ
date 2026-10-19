import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';

type Ctx = { params: Promise<{ id: string }> | { id: string } };

const STATUSES = new Set(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']);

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
  const raw = parsed.data as { status?: string } | null;
  const status = typeof raw?.status === 'string' ? raw.status.trim().toLowerCase() : '';
  if (!STATUSES.has(status)) {
    return NextResponse.json({ ok: false, error: 'Invalid status.' }, { status: 400 });
  }

  const admin = getAdminServiceSupabase();
  // State machine, stock restore on cancel and status history live in the database function.
  const { error } = await admin.rpc('transition_order_status', {
    p_order_id: id,
    p_to: status,
    p_actor: request.headers.get('x-hx-staff-id'),
    p_reason: null,
  });
  if (error) {
    const code = String(error.message ?? '');
    if (code === 'TRANSITION_NOT_ALLOWED') {
      return NextResponse.json({ ok: false, error: 'That status change is not allowed.' }, { status: 409 });
    }
    if (code === 'ORDER_NOT_FOUND') {
      return NextResponse.json({ ok: false, error: 'Order not found.' }, { status: 404 });
    }
    if (process.env.NODE_ENV !== 'production') console.warn(error);
    return NextResponse.json({ ok: false, error: 'Could not update order.' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
