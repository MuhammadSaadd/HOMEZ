import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminSupabaseHealthFlags } from '@/lib/server/adminSupabase';

export const runtime = 'nodejs';

/**
 * Temporary diagnostics: authenticated admin only; no secret values leaked.
 */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await getAdminSupabaseHealthFlags();
  return NextResponse.json(body);
}
