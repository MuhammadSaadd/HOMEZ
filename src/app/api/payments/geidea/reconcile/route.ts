import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { reconcileStaleCardOrders } from '@/lib/server/geidea';
import { safeEqualString } from '@/lib/server/geideaCore';

export const dynamic = 'force-dynamic';

/**
 * Scheduled reconciliation, called by Supabase pg_cron (pg_net) every 10 minutes and only while a card order is
 * awaiting payment (see migration 20261202000100). Re-verifies each with Geidea server-to-server, confirms late
 * successes and releases stock only after the retry window with no open/paid attempt. Database functions lock the
 * order row, so overlapping runs (cron + Admin) cannot double-apply.
 */
export async function POST(request: NextRequest) {
  const secret = (process.env.GEIDEA_RECONCILE_SECRET ?? '').trim();
  const auth = request.headers.get('authorization') ?? '';
  if (secret.length < 32 || !safeEqualString(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const started = Date.now();
  const checked = await reconcileStaleCardOrders(10);
  console.log(`[geidea-reconcile] checked=${checked} ms=${Date.now() - started}`);
  return NextResponse.json({ ok: true, checked }, { headers: { 'Cache-Control': 'no-store' } });
}
