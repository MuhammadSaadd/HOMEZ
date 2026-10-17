import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized, readAdminCookieToken } from '@/lib/server/adminGuard';
import { mintAdminCsrfFromSessionCookie } from '@/lib/server/adminCsrf';

export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const session = readAdminCookieToken(request);
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const token = mintAdminCsrfFromSessionCookie(session);
  if (!token) {
    console.error('[imzone-admin] admin/csrf: mint failed — ADMIN_SESSION_SECRET missing or too short in production');
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, token });
}
