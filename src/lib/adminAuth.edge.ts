/**
 * Edge / middleware session verification (Web Crypto). Keeps `middleware.ts` free of Node `crypto`.
 */
import { ADMIN_TOKEN_PREFIX_V2, timingSafeEqualHex } from '@/lib/adminSessionTokenShared';

const TOKEN_PREFIX = ADMIN_TOKEN_PREFIX_V2;

function signingSecretUtf8(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!s || s.length < 24) return null;
    return s;
  }
  if (s && s.length >= 16) return s;
  const fallbackUser = process.env.ADMIN_USERNAME ?? '';
  const fallbackPass = process.env.ADMIN_PASSWORD ?? '';
  return `dev:${fallbackUser}:${fallbackPass}`;
}

async function signSessionHex(expiresAt: number, nonceHex: string): Promise<string | null> {
  const secret = signingSecretUtf8();
  if (!secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${TOKEN_PREFIX}.${expiresAt}.${nonceHex}`));
  const bytes = new Uint8Array(mac);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function isValidAdminSessionTokenEdge(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  if (token.startsWith('imzone.')) return false;

  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [prefix, expiresRaw, nonceHex, signature] = parts;
  if (prefix !== TOKEN_PREFIX || !expiresRaw || !nonceHex || !signature) return false;
  if (!/^[a-f0-9]{64}$/i.test(nonceHex)) return false;

  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt)) return false;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return false;

  const expected = await signSessionHex(expiresAt, nonceHex);
  if (!expected) return false;

  return timingSafeEqualHex(signature, expected);
}
