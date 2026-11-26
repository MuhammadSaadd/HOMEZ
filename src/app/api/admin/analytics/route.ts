import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { ga4Batch, ga4MissingConfig, type Ga4Row } from '@/lib/server/ga4Data';

export const dynamic = 'force-dynamic';
const PRIVATE = { 'Cache-Control': 'private, no-store' };
const RANGES = { today: 1, '7d': 7, '30d': 30 } as const;
type RangeKey = keyof typeof RANGES;
const TZ = 'Africa/Cairo';
const CACHE_MS = 10 * 60_000;
const memo = new Map<string, { at: number; value: unknown }>();

const cairoDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });

/** Recorded website orders from the homeX database (all statuses kept; revenue excludes cancelled). */
async function siteOrders(days: number) {
  const admin = getAdminServiceSupabase();
  const since = new Date(Date.now() - (days + 1) * 86_400_000).toISOString();
  const { data, error } = await admin.from('orders').select('created_at,total,status,city,is_test,payment_method,payment_status').gte('created_at', since).limit(5000);
  if (error) throw new Error('ORDERS_UNAVAILABLE');
  const today = new Date();
  const keep = new Set(Array.from({ length: days }, (_, i) => cairoDay(new Date(today.getTime() - i * 86_400_000))));
  // TEST (sandbox) orders and card orders without a verified payment are never orders/revenue.
  const rows = (data ?? []).filter((o) => keep.has(cairoDay(new Date(String(o.created_at))))
    && o.is_test !== true && !(o.payment_method === 'card' && o.payment_status !== 'paid'));
  const valid = rows.filter((o) => o.status !== 'cancelled');
  const byDay = new Map<string, { orders: number; revenue: number }>();
  keep.forEach((day) => byDay.set(day, { orders: 0, revenue: 0 }));
  for (const o of valid) {
    const b = byDay.get(cairoDay(new Date(String(o.created_at))));
    if (b) { b.orders += 1; b.revenue += Number(o.total) || 0; }
  }
  const byGov = new Map<string, number>();
  for (const o of valid) {
    const city = String(o.city ?? '');
    const gov = city.includes(',') ? city.split(',').pop()!.trim() : city || '—';
    byGov.set(gov, (byGov.get(gov) ?? 0) + 1);
  }
  return {
    orders: valid.length,
    cancelled: rows.length - valid.length,
    revenue: Math.round(valid.reduce((s, o) => s + (Number(o.total) || 0), 0)),
    daily: Array.from(byDay.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v })),
    governorates: Array.from(byGov.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, orders]) => ({ name, orders })),
  };
}

const pairs = (rows: Ga4Row[]) => rows.map((r) => ({ name: r.d.join(' / ') || '(not set)', value: r.m[0] ?? 0 }));

async function ga4Report(days: number) {
  const missing = ga4MissingConfig();
  if (missing.length) return { connected: false as const, missing };
  const range = { startDate: days === 1 ? 'today' : `${days - 1}daysAgo`, endDate: 'today' };
  try {
    const [[totals, trend, pages, products, sources], [channels, devices, geo, visitors]] = await Promise.all([
      ga4Batch(range, [
        { metrics: ['activeUsers', 'sessions', 'screenPageViews', 'newUsers', 'addToCarts', 'checkouts', 'ecommercePurchases', 'purchaseRevenue'], limit: 1 },
        { dimensions: [days === 1 ? 'hour' : 'date'], metrics: ['activeUsers', 'sessions'], orderBy: { dimension: days === 1 ? 'hour' : 'date' }, limit: 48 },
        { dimensions: ['pagePath'], metrics: ['screenPageViews', 'activeUsers'], orderBy: { metric: 'screenPageViews' }, limit: 10 },
        { dimensions: ['itemName'], metrics: ['itemsViewed', 'itemsAddedToCart'], orderBy: { metric: 'itemsViewed' }, limit: 10 },
        { dimensions: ['sessionSource', 'sessionMedium'], metrics: ['sessions'], orderBy: { metric: 'sessions' }, limit: 10 },
      ]),
      ga4Batch(range, [
        { dimensions: ['sessionDefaultChannelGroup'], metrics: ['sessions'], orderBy: { metric: 'sessions' }, limit: 10 },
        { dimensions: ['deviceCategory'], metrics: ['activeUsers'], orderBy: { metric: 'activeUsers' }, limit: 5 },
        { dimensions: ['country', 'city'], metrics: ['activeUsers'], orderBy: { metric: 'activeUsers' }, limit: 10 },
        { dimensions: ['newVsReturning'], metrics: ['activeUsers'], limit: 5 },
      ]),
    ]);
    const t = totals[0]?.m ?? [];
    const sessions = t[1] ?? 0;
    const purchases = t[6] ?? 0;
    return {
      connected: true as const,
      totals: {
        users: t[0] ?? 0, sessions, pageViews: t[2] ?? 0, newUsers: t[3] ?? 0,
        addToCarts: t[4] ?? 0, checkouts: t[5] ?? 0, purchases, revenue: Math.round(t[7] ?? 0),
        conversionRate: sessions > 0 ? purchases / sessions : 0,
      },
      trend: trend.map((r) => ({ label: r.d[0], users: r.m[0] ?? 0, sessions: r.m[1] ?? 0 })),
      pages: pages.map((r) => ({ name: r.d[0], views: r.m[0] ?? 0, users: r.m[1] ?? 0 })),
      products: products.map((r) => ({ name: r.d[0], views: r.m[0] ?? 0, addedToCart: r.m[1] ?? 0 })),
      sources: pairs(sources),
      channels: pairs(channels),
      devices: pairs(devices),
      geo: pairs(geo),
      visitors: pairs(visitors),
    };
  } catch (e) {
    const code = e instanceof Error ? e.message : 'GA4_REQUEST_FAILED';
    return { connected: false as const, error: code, missing: [] as string[] };
  }
}

export async function GET(request: NextRequest) {
  // Middleware already limits this segment to the owner and staff with orders.read.
  if (!request.headers.get('x-hx-staff-id')) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const key = (request.nextUrl.searchParams.get('range') ?? '7d') as RangeKey;
  if (!(key in RANGES)) return NextResponse.json({ ok: false, error: 'Bad range.' }, { status: 400 });
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json(hit.value, { headers: PRIVATE });
  const days = RANGES[key];
  try {
    const [orders, ga4] = await Promise.all([siteOrders(days), ga4Report(days)]);
    const value = { ok: true, range: key, generatedAt: new Date().toISOString(), timeZone: TZ, orders, ga4 };
    memo.set(key, { at: Date.now(), value });
    return NextResponse.json(value, { headers: PRIVATE });
  } catch {
    return NextResponse.json({ ok: false, error: 'Analytics unavailable.' }, { status: 503, headers: PRIVATE });
  }
}
