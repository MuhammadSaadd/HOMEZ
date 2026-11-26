import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { reconcileOrder, reconcileStaleCardOrders } from '@/lib/server/geidea';
import { parseJsonBody } from '@/lib/server/httpJson';

export const dynamic = 'force-dynamic';

/** Owner (middleware: non-GET is owner-only): verify card payments with Geidea and release stale reservations. */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const parsed = await parseJsonBody(request, 2 * 1024);
  if (!parsed.ok) return parsed.response;
  const raw = (parsed.data ?? {}) as { orderId?: unknown };
  const orderId = typeof raw.orderId === 'string' ? raw.orderId.trim() : '';
  try {
    if (orderId) {
      const state = await reconcileOrder(orderId, { release: true, force: true });
      return NextResponse.json({ ok: true, state });
    }
    const checked = await reconcileStaleCardOrders(10);
    return NextResponse.json({ ok: true, checked });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not reach the payment gateway.' }, { status: 503 });
  }
}
