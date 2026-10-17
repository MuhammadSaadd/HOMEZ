import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { areAdminCredentialsValid, getAdminSessionToken, getExpectedAdminCredentials } from '@/lib/adminAuth';
import {
  clearAdminLoginFailures,
  delayForFailedAdminLogin,
  getLoginClientIp,
  isAdminLoginLocked,
  registerAdminLoginFailure,
} from '@/lib/server/adminLoginRateLimit';
import { cookieSecureProduction, parseJsonBody } from '@/lib/server/httpJson';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';

const SESSION_TOKEN_SECONDS = 60 * 60 * 8; // 8 h working session; expires on browser close

const GENERIC_SIGNIN_FAILED = 'Sign-in failed.';
const SIGNIN_LOCKED = 'Sign-in failed. Try again later.';
const SIGNIN_RATE = 'Too many sign-in attempts. Try again shortly.';

export async function POST(request: NextRequest) {
  const ip = getLoginClientIp(request.headers);
  const guard = guardRateLimitedApi(request, {
    routeName: 'admin-login',
    keyPrefix: 'admin-login-post',
    maxPerWindow: 5,
    windowMs: 15 * 60 * 1000,
    message: SIGNIN_RATE,
  });
  if (!guard.allowed) return guard.response;

  const parsed = await parseJsonBody(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data as { username?: unknown; password?: unknown } | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const username = typeof body.username === 'string' ? body.username.trim().slice(0, 128) : '';
  const password = typeof body.password === 'string' ? body.password.trim().slice(0, 256) : '';

  if (isAdminLoginLocked(ip)) {
    await delayForFailedAdminLogin(ip);
    return NextResponse.json({ error: SIGNIN_LOCKED }, { status: 429 });
  }

  if (!username || !password) {
    registerAdminLoginFailure(ip);
    await delayForFailedAdminLogin(ip);
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  const expected = getExpectedAdminCredentials();
  if (!expected.username || !expected.password) {
    console.error('[imzone-admin] admin-login: credentials are not configured on server.');
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  if (!areAdminCredentialsValid(username, password)) {
    registerAdminLoginFailure(ip);
    await delayForFailedAdminLogin(ip);
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  clearAdminLoginFailures(ip);

  let token: string;
  try {
    token = getAdminSessionToken(SESSION_TOKEN_SECONDS);
  } catch (e) {
    console.error('[imzone-admin] admin-login: ADMIN_SESSION_SECRET or token signing unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  // No maxAge = session cookie; browser clears it when closed.
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'strict',
    secure: cookieSecureProduction(),
    path: '/',
  });
  return response;
}
