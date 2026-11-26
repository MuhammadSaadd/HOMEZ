import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { rateLimitAllow, ipFromHeaders } from '@/lib/server/rateLimit';
import { attemptEnvironment, handleCallbackReference } from '@/lib/server/geidea';
import { credentialsFor, extractCallbackFields, verifyCallbackSignature } from '@/lib/server/geideaCore';

export const dynamic = 'force-dynamic';

/**
 * Geidea server-to-server callback (public HTTPS). The body only identifies the attempt: its signature is
 * checked and recorded, and the payment state is then re-read from Geidea's authenticated order API before
 * anything changes. A forged, replayed or modified callback therefore cannot mark an order paid, and
 * duplicates are no-ops (apply_card_payment_result is idempotent).
 */
export async function POST(request: NextRequest) {
  if (!rateLimitAllow('geidea-callback', ipFromHeaders(request.headers), 120, 60_000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const len = Number(request.headers.get('content-length') ?? '0');
  if (len > 64 * 1024) return NextResponse.json({ ok: false }, { status: 413 });
  const text = await request.text().catch(() => '');
  if (text.length > 64 * 1024) return NextResponse.json({ ok: false }, { status: 413 });
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const fields = extractCallbackFields(body);
  if (!fields || fields.merchantReferenceId.length > 80) {
    return NextResponse.json({ ok: false, error: 'Invalid callback.' }, { status: 400 });
  }

  try {
    const env = await attemptEnvironment(fields.merchantReferenceId);
    if (!env) return NextResponse.json({ ok: true, ignored: true });
    const cfg = credentialsFor(env);
    const signatureValid = !fields.signature ? null : cfg ? verifyCallbackSignature(cfg, fields) : false;
    const r = await handleCallbackReference(fields.merchantReferenceId, signatureValid);
    return NextResponse.json({ ok: true, processed: r.found });
  } catch {
    // 5xx lets Geidea retry; state is only ever changed after a verified lookup.
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
