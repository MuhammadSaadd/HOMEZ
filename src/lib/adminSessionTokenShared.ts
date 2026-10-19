/** HMAC session token prefix (v3 binds the token to a Supabase Auth user id). Must match Node + edge signing. */
export const ADMIN_TOKEN_PREFIX_V3 = 'imz3';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Length-safe timing-safe compare for 64-char hex signatures (no Node Buffer). */
export function timingSafeEqualHex(hexA: string, hexB: string): boolean {
  const aa = hexA.trim().toLowerCase();
  const ab = hexB.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(aa) || !/^[a-f0-9]{64}$/.test(ab)) return false;
  let mismatch = 0;
  for (let i = 0; i < 64; i += 1) {
    mismatch |= aa.charCodeAt(i) ^ ab.charCodeAt(i);
  }
  return mismatch === 0;
}

/** Token layout: imz3.<expiresAt>.<uid>.<nonceHex>.<hmacHex>; signed payload is everything before the last dot. */
export function parseTokenParts(token: string | undefined): { expiresAt: number; uid: string; nonceHex: string; signature: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 5) return null;
  const [prefix, expiresRaw, uid, nonceHex, signature] = parts;
  if (prefix !== ADMIN_TOKEN_PREFIX_V3 || !UUID_RE.test(uid) || !/^[a-f0-9]{64}$/i.test(nonceHex)) return null;
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return null;
  return { expiresAt, uid: uid.toLowerCase(), nonceHex, signature };
}

export function tokenSigningPayload(expiresAt: number, uid: string, nonceHex: string): string {
  return `${ADMIN_TOKEN_PREFIX_V3}.${expiresAt}.${uid.toLowerCase()}.${nonceHex}`;
}
