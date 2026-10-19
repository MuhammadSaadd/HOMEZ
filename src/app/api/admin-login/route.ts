import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/adminSessionCookie';
import { getAdminSessionToken } from '@/lib/adminAuth';
import { lookupActiveStaff } from '@/lib/staffAccess';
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
  const body = parsed.data as { email?: unknown; username?: unknown; password?: unknown } | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const emailRaw = typeof body.email === 'string' ? body.email : typeof body.username === 'string' ? body.username : '';
  const email = emailRaw.trim().toLowerCase().slice(0, 254);
  const password = typeof body.password === 'string' ? body.password.slice(0, 256) : '';

  if (isAdminLoginLocked(ip)) {
    await delayForFailedAdminLogin(ip);
    return NextResponse.json({ error: SIGNIN_LOCKED }, { status: 429 });
  }

  const fail = async () => {
    registerAdminLoginFailure(ip);
    await delayForFailedAdminLogin(ip);
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  };
  if (!email || !password) return fail();

  const supaUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!supaUrl || !anon) {
    console.error('[homex-admin] admin-login: Supabase URL/anon key not configured.');
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  // Password check is delegated to Supabase Auth; we keep only the user id (no Supabase tokens are stored).
  let uid: string | null = null;
  try {
    const res = await fetch(`${supaUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
    });
    if (res.ok) {
      const j = (await res.json()) as { user?: { id?: string } };
      uid = typeof j.user?.id === 'string' ? j.user.id : null;
    }
  } catch {
    uid = null;
  }
  if (!uid) return fail();

  // Valid Supabase user but not active staff => same generic failure.
  if (!(await lookupActiveStaff(uid))) return fail();

  clearAdminLoginFailures(ip);

  let token: string;
  try {
    token = getAdminSessionToken(uid, SESSION_TOKEN_SECONDS);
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
