import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { parseJsonBody, assertJsonBodySize } from '@/lib/server/httpJson';
import { ipFromHeaders, rateLimitAllow } from '@/lib/server/ipRateLimit';

const ORDER_SELECT = ['id', 'total', 'grand_total', 'status', 'created_at'].join(',');

export async function POST(request: NextRequest) {
  const ip = ipFromHeaders(request.headers);
  if (!rateLimitAllow('acct-orders', ip, 40, 15 * 60 * 1000)) {
    return NextResponse.json({ ok: false, error: 'Too many requests.' }, { status: 429 });
  }

  const cl = assertJsonBodySize(request, 16 * 1024);
  if (cl) return cl;

  const parsed = await parseJsonBody(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data as Record<string, unknown> | null;
  const accessToken = typeof body?.access_token === 'string' ? body.access_token.trim() : '';
  if (!accessToken) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) {
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userBag, error: userErr } = await authClient.auth.getUser(accessToken);
  const emailRaw = userBag?.user?.email?.trim() ?? '';
  if (userErr || !emailRaw) {
    return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 });
  }

  const lowered = emailRaw.toLowerCase();
  const emailCandidates = lowered === emailRaw ? [emailRaw] : [emailRaw, lowered];

  const admin = getAdminServiceSupabase();
  const { data: rows, error: qErr } = await admin
    .from('orders')
    .select(ORDER_SELECT)
    .in('email', emailCandidates)
    .order('created_at', { ascending: false })
    .limit(50);

  if (qErr) {
    return NextResponse.json({ ok: false, error: 'Could not load orders.' }, { status: 503 });
  }

  const rowsSafe = ((rows ?? []) as unknown) as Record<string, unknown>[];
  const orders = rowsSafe.map((r) => {
    const grand = typeof r.grand_total === 'number' ? r.grand_total : Number(r.total ?? 0);
    return {
      id: String(r.id ?? ''),
      total: Number.isFinite(grand) ? grand : 0,
      status: typeof r.status === 'string' ? r.status : 'pending',
      created_at: typeof r.created_at === 'string' ? r.created_at : '',
    };
  });

  return NextResponse.json({ ok: true, orders });
}
