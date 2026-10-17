import { createHmac } from 'crypto';
import type { NextRequest } from 'next/server';
import { readAdminCookieToken } from '@/lib/server/adminGuard';
import { IMZONE_ADMIN_CSRF_HEADER } from '@/lib/adminCsrfShared';

export const ADMIN_CSRF_HEADER = IMZONE_ADMIN_CSRF_HEADER;

function csrfSigningSecret(): string {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  if (s && s.length >= 24) return s;
  if (process.env.NODE_ENV !== 'production') {
    const u = process.env.ADMIN_USERNAME ?? '';
    const p = process.env.ADMIN_PASSWORD ?? '';
    return `dev-csrf:${u}:${p}`;
  }
  console.error('[imzone-admin] adminCsrf: ADMIN_SESSION_SECRET missing or too short (min 24 chars required in production)');
  return '';
}

export function mintAdminCsrfFromSessionCookie(sessionCookie: string): string | null {
  const secret = csrfSigningSecret();
  if (!secret || !sessionCookie) return null;
  const h = createHmac('sha256', Buffer.from(secret, 'utf8'));
  /*
   * Session cookies include a 32-byte random nonce, so this CSRF token is
   * deterministic for one session but unpredictable across sessions.
   */
  h.update(`imzone|admincsrf|v2|${sessionCookie}`);
  return h.digest('hex');
}

export function verifyAdminCsrf(request: NextRequest | Request): boolean {
  const session = readAdminCookieToken(request);
  if (!session) return false;
  const token = typeof request.headers.get === 'function' ? request.headers.get(ADMIN_CSRF_HEADER)?.trim() : '';
  if (!token || token.length < 16) return false;
  const expected = mintAdminCsrfFromSessionCookie(session);
  if (!expected) return false;
  if (token.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

export function unsafeHttpMethods(): Set<string> {
  return new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
}
