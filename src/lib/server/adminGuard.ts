import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { isValidAdminSessionToken } from '@/lib/adminAuth';

/** Read admin session JWT-like token from Request (Route Handlers). */
export function readAdminCookieToken(request: NextRequest | Request): string | undefined {
  try {
    const anyReq = request as NextRequest;
    const fromCookies = typeof anyReq.cookies?.get === 'function'
      ? anyReq.cookies.get(ADMIN_SESSION_COOKIE)?.value
      : undefined;
    if (fromCookies) return fromCookies;
  } catch {
    /* fall through */
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  return cookieHeader
    .split(';')
    .map((chunk) => chunk.trim())
    .find((chunk) => chunk.startsWith(`${ADMIN_SESSION_COOKIE}=`))
    ?.slice(`${ADMIN_SESSION_COOKIE}=`.length);
}

export function isAdminRequestAuthorized(request: NextRequest | Request): boolean {
  return isValidAdminSessionToken(readAdminCookieToken(request));
}
