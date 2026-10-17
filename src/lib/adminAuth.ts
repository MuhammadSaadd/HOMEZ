import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { ADMIN_TOKEN_PREFIX_V2, timingSafeEqualHex as timingSafeEqualHexShared } from '@/lib/adminSessionTokenShared';

export { ADMIN_SESSION_COOKIE };
const TOKEN_PREFIX = ADMIN_TOKEN_PREFIX_V2;

function requireSigningSecret(): string {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!s || s.length < 24) {
      throw new Error('ADMIN_SESSION_SECRET is required in production (min ~24 chars).');
    }
  }
  if (s && s.length >= 16) return s;
  const fallbackUser = process.env.ADMIN_USERNAME ?? '';
  const fallbackPass = process.env.ADMIN_PASSWORD ?? '';
  /* Dev-only insecure fallback — production throws above */
  return `dev:${fallbackUser}:${fallbackPass}`;
}

/** Derive persistent signing key (32 bytes via SHA-256 semantics in HMAC is fine with raw secret bytes) */
function signingSecretBytes(): Buffer {
  return Buffer.from(requireSigningSecret(), 'utf8');
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  try {
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/** Re-export for API routes / tests */
export const timingSafeEqualHex = timingSafeEqualHexShared;

function signSession(expiresAt: number, nonceHex: string): string {
  const h = createHmac('sha256', signingSecretBytes());
  h.update(`${TOKEN_PREFIX}.${expiresAt}.${nonceHex}`);
  return h.digest('hex');
}

export function getExpectedAdminCredentials() {
  return {
    username: process.env.ADMIN_USERNAME ?? '',
    password: process.env.ADMIN_PASSWORD ?? '',
  };
}

function safeEqualConstTime(left: string, right: string) {
  const leftDigest = createHash('sha256').update(left, 'utf8').digest();
  const rightDigest = createHash('sha256').update(right, 'utf8').digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

export function areAdminCredentialsValid(username: string, password: string) {
  const expected = getExpectedAdminCredentials();
  if (!expected.username || !expected.password) return false;
  return safeEqualConstTime(username, expected.username) && safeEqualConstTime(password, expected.password);
}

export function getAdminSessionToken(maxAgeSeconds: number) {
  /* Ensure production env throws early at login route if secret missing */
  requireSigningSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + Math.max(60, maxAgeSeconds);
  const nonceHex = randomBytes(32).toString('hex');
  const signature = signSession(expiresAt, nonceHex);
  return `${TOKEN_PREFIX}.${expiresAt}.${nonceHex}.${signature}`;
}

export function isValidAdminSessionToken(token: string | undefined) {
  if (!token) return false;

  /* Reject deprecated weak hash tokens outright */
  if (token.startsWith('imzone.')) return false;

  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [prefix, expiresRaw, nonceHex, signature] = parts;
  if (prefix !== TOKEN_PREFIX || !expiresRaw || !nonceHex || !signature) return false;
  if (!/^[a-f0-9]{64}$/i.test(nonceHex)) return false;

  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt)) return false;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return false;

  let expected: string;
  try {
    expected = signSession(expiresAt, nonceHex);
  } catch {
    return false;
  }

  return timingSafeEqualHex(signature, expected);
}
