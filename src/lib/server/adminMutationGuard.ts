import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { unsafeHttpMethods, verifyAdminCsrf } from '@/lib/server/adminCsrf';

/** For admin write routes — session + CSRF (non-GET/HEAD). */
export function rejectAdminMutationIfInvalid(request: NextRequest | Request): NextResponse | null {
  const method = request.method?.toUpperCase() ?? '';
  if (!unsafeHttpMethods().has(method)) return null;
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (!verifyAdminCsrf(request)) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 403 });
  }
  return null;
}
