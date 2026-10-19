import { createHmac, randomBytes } from 'crypto';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { parseTokenParts, timingSafeEqualHex, tokenSigningPayload } from '@/lib/adminSessionTokenShared';

export { ADMIN_SESSION_COOKIE };

function requireSigningSecret(): string {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  const min = process.env.NODE_ENV === 'production' ? 24 : 16;
  if (!s || s.length < min) throw new Error(`ADMIN_SESSION_SECRET is required (min ${min} chars).`);
  return s;
}

function sign(payload: string): string {
  return createHmac('sha256', Buffer.from(requireSigningSecret(), 'utf8')).update(payload).digest('hex');
}

/** Re-export for API routes / tests */
export { timingSafeEqualHex };

/** Session cookie value for a verified staff user. Authorization is re-checked against the DB per request. */
export function getAdminSessionToken(uid: string, maxAgeSeconds: number) {
  const expiresAt = Math.floor(Date.now() / 1000) + Math.max(60, maxAgeSeconds);
  const nonceHex = randomBytes(32).toString('hex');
  return `${tokenSigningPayload(expiresAt, uid, nonceHex)}.${sign(tokenSigningPayload(expiresAt, uid, nonceHex))}`;
}

/** Staff user id for a valid token, else null. (HMAC only; role/active state is checked in middleware.) */
export function readAdminSessionUid(token: string | undefined): string | null {
  const t = parseTokenParts(token);
  if (!t) return null;
  try {
    return timingSafeEqualHex(t.signature, sign(tokenSigningPayload(t.expiresAt, t.uid, t.nonceHex))) ? t.uid : null;
  } catch {
    return null;
  }
}

export function isValidAdminSessionToken(token: string | undefined) {
  return readAdminSessionUid(token) !== null;
}
