import { NextResponse } from 'next/server';

const INTERNAL_ERROR_JSON = NextResponse.json(
  { ok: false, error: 'Something went wrong.' },
  { status: 500 },
);

/**
 * Rejects when Content-Length is known and exceeds limit (before reading the body).
 */
export function assertJsonBodySize(request: Request, maxBytes: number): NextResponse | null {
  const raw = request.headers.get('content-length');
  if (raw == null || raw === '') return null;
  const len = Number(raw);
  if (!Number.isFinite(len) || len < 0) return null;
  if (len > maxBytes) {
    return NextResponse.json({ ok: false, error: 'Request too large.' }, { status: 413 });
  }
  return null;
}

/** Multipart / raw body hint — same Content-Length check before parse. */
export function assertMultipartBodySize(request: Request, maxBytes: number): NextResponse | null {
  return assertJsonBodySize(request, maxBytes);
}

export async function parseJsonBody(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const pre = assertJsonBodySize(request, maxBytes);
  if (pre) return { ok: false, response: pre };

  const len = Number(request.headers.get('content-length') ?? '-1');
  if (len > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'Request too large.' }, { status: 413 }),
    };
  }

  try {
    const text = await request.text();
    if (text.length > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json({ ok: false, error: 'Request too large.' }, { status: 413 }),
      };
    }
    if (!text.trim()) {
      return { ok: true, data: null };
    }
    const data = JSON.parse(text) as unknown;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 }),
    };
  }
}

export function sanitizeApiError(handlerName: string, err: unknown): NextResponse {
  if (process.env.NODE_ENV !== 'production') {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[${handlerName}]`, msg);
  }
  return INTERNAL_ERROR_JSON;
}

export function cookieSecureProduction(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}
