import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { runWorker } from '@/lib/priceIntel/engine';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Price Intelligence worker. Called by Vercel Cron (daily) with `Authorization: Bearer <CRON_SECRET>`.
 * Each call runs maintenance (enrol new products, schedule refreshes, hide expired claims) and then processes
 * leased jobs for up to ~4 minutes. Work that does not fit continues on the next call (jobs are durable).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const got = request.headers.get('authorization') ?? '';
  const want = `Bearer ${secret ?? ''}`;
  const ok = !!secret && secret.length >= 24 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  try {
    // Static-snapshot mode: the schedule is removed from vercel.json and the engine refuses to run while frozen.
    const r = await runWorker({ by: 'cron', budgetMs: 250_000 });
    return NextResponse.json({ ok: true, jobs: r.jobs, verified: r.verified, requests: r.requests, note: r.log[0] ?? '' });
  } catch (e) {
    console.error('[price-research] worker failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'Worker failed' }, { status: 500 });
  }
}
