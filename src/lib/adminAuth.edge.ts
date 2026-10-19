/**
 * Edge / middleware session verification (Web Crypto). Keeps `middleware.ts` free of Node `crypto`.
 */
import { parseTokenParts, timingSafeEqualHex, tokenSigningPayload } from '@/lib/adminSessionTokenShared';

function signingSecretUtf8(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  const min = process.env.NODE_ENV === 'production' ? 24 : 16;
  return s && s.length >= min ? s : null;
}

async function signHex(payload: string): Promise<string | null> {
  const secret = signingSecretUtf8();
  if (!secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

/** Returns the staff user id carried by a valid, unexpired, correctly signed token. */
export async function verifyAdminSessionTokenEdge(token: string | undefined): Promise<string | null> {
  const t = parseTokenParts(token);
  if (!t) return null;
  const expected = await signHex(tokenSigningPayload(t.expiresAt, t.uid, t.nonceHex));
  if (!expected || !timingSafeEqualHex(t.signature, expected)) return null;
  return t.uid;
}
