import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/lib/server/httpJson';
import { rateLimitAllow, ipFromHeaders } from '@/lib/server/rateLimit';
import { isValidPaymentToken, reconcileOrder } from '@/lib/server/geidea';

export const dynamic = 'force-dynamic';
const PRIVATE = { 'Cache-Control': 'private, no-store' };

/**
 * Payment status for the customer's own order (order id + server-issued token). Re-checks Geidea
 * server-to-server before answering; the browser's popup result is never trusted.
 */
export async function POST(request: NextRequest) {
  if (!rateLimitAllow('geidea-status', ipFromHeaders(request.headers), 60, 10 * 60_000)) {
    return NextResponse.json({ ok: false, error: 'Too many requests.' }, { status: 429, headers: PRIVATE });
  }
  const parsed = await parseJsonBody(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  if (!orderId || orderId.length > 64 || !isValidPaymentToken(orderId, body.token)) {
    return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404, headers: PRIVATE });
  }
  try {
    const state = await reconcileOrder(orderId, { release: false });
    if (!state) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404, headers: PRIVATE });
    return NextResponse.json({
      ok: true,
      paymentStatus: state.paymentStatus,
      lastAttemptStatus: state.lastAttemptStatus,
      orderStatus: state.orderStatus,
      reference: state.reference,
      environment: state.environment,
      isTest: state.isTest,
      total: state.totalPiastres / 100,
      canRetry: state.canRetry,
    }, { headers: PRIVATE });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not check payment right now.' }, { status: 503, headers: PRIVATE });
  }
}
