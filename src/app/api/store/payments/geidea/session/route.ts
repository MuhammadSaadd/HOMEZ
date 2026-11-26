import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { parseJsonBody } from '@/lib/server/httpJson';
import { rateLimitAllow, ipFromHeaders } from '@/lib/server/rateLimit';
import { cardAvailabilityFor, GEIDEA_SCRIPT_URL, isValidPaymentToken, startCardPayment } from '@/lib/server/geidea';
import { resolveGeideaConfig } from '@/lib/server/geideaCore';

export const dynamic = 'force-dynamic';
const PRIVATE = { 'Cache-Control': 'private, no-store' };

/** Retry: a new Geidea session for the same unpaid order (same server-side amount). Same gate as checkout. */
export async function POST(request: NextRequest) {
  if (!rateLimitAllow('geidea-session', ipFromHeaders(request.headers), 15, 30 * 60_000)) {
    return NextResponse.json({ ok: false, error: 'Too many payment attempts. Try again later.' }, { status: 429, headers: PRIVATE });
  }
  const availability = await cardAvailabilityFor(request);
  const { config } = resolveGeideaConfig();
  if (!availability.available || !config) {
    return NextResponse.json({ ok: false, code: 'CARD_UNAVAILABLE', error: 'Card payment is not available.' }, { status: 403, headers: PRIVATE });
  }
  const parsed = await parseJsonBody(request, 4 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  if (!orderId || orderId.length > 64 || !isValidPaymentToken(orderId, body.token)) {
    return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404, headers: PRIVATE });
  }
  try {
    const started = await startCardPayment(orderId, config, { language: body.language === 'ar' ? 'ar' : 'en', forceNew: true });
    if (started.kind === 'already_paid') return NextResponse.json({ ok: true, status: 'paid' }, { headers: PRIVATE });
    if (started.kind === 'error') {
      return NextResponse.json(
        { ok: false, code: started.code, error: 'Could not start payment.' },
        { status: started.code === 'NOT_PAYABLE' ? 409 : 502, headers: PRIVATE },
      );
    }
    return NextResponse.json(
      { ok: true, status: 'session', sessionId: started.sessionId, environment: started.environment, scriptUrl: GEIDEA_SCRIPT_URL },
      { headers: PRIVATE },
    );
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not start payment.' }, { status: 503, headers: PRIVATE });
  }
}
