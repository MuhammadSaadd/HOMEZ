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
    // Flood ceiling only. Brute-force protection is the failed-attempt throttle in adminLoginRateLimit (5 fails / 15 min / IP,
    // with escalating delays), so legitimate sign-ins must not exhaust this budget.
    maxPerWindow: 60,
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
  const username = typeof body.username === 'string' ? body.username.toLowerCase().replace(/\s+/g, '').slice(0, 40) : '';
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
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username) || !password) return fail();

  const supaUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supaUrl || !anon || !service) {
    console.error('[homex-admin] admin-login: Supabase env not configured.');
    return NextResponse.json({ error: GENERIC_SIGNIN_FAILED }, { status: 401 });
  }

  // Server-side username -> internal auth identity. The internal email is never returned to the client.
  let authEmail = 'nobody@staff.homex.invalid';
  try {
    const r = await fetch(
      `${supaUrl}/rest/v1/staff_profiles?username=eq.${encodeURIComponent(username)}&is_active=eq.true&select=user_id`,
      { headers: { apikey: service, Authorization: `Bearer ${service}` }, cache: 'no-store' },
    );
    const rows = r.ok ? ((await r.json()) as { user_id: string }[]) : [];
    if (rows[0]) {
      const u = await fetch(`${supaUrl}/auth/v1/admin/users/${rows[0].user_id}`, {
        headers: { apikey: service, Authorization: `Bearer ${service}` }, cache: 'no-store',
      });
      if (u.ok) authEmail = String(((await u.json()) as { email?: string }).email ?? authEmail);
    }
  } catch {
    /* fall through to the uniform failure */
  }

  // Always perform the password check (dummy identity when the username is unknown) so timing/response are uniform.
  let uid: string | null = null;
  try {
    const res = await fetch(`${supaUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: authEmail, password }),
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
