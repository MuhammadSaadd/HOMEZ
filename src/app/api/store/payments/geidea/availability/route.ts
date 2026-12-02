import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { cardAvailabilityFor } from '@/lib/server/geidea';
import { readAdminCookieToken } from '@/lib/server/adminGuard';
import { readAdminSessionUid } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

/** Whether the checkout may offer card payment to this visitor (TEST: owner admin session only). */
export async function GET(request: NextRequest) {
  const a = await cardAvailabilityFor(request);
  return NextResponse.json(
    {
      ok: true,
      card: a.available,
      environment: a.available ? a.environment : null,
      stage: a.available ? a.stage : null,
      // Setup diagnostics (e.g. TEST_CREDENTIALS_MISSING) only for a signed-in admin session.
      ...(readAdminSessionUid(readAdminCookieToken(request)) ? { reason: a.reason } : {}),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
