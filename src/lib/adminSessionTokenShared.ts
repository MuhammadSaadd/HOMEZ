/** HMAC token v2 prefix (must match Node signing in `adminAuth.ts`). */
export const ADMIN_TOKEN_PREFIX_V2 = 'imz2';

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
