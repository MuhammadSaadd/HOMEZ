import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_JSON_BODY_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { MARKET_MAX_AGE_DAYS, marketRetailerOf } from '@/lib/pricing';
import { loadMarketStore } from '@/lib/server/marketComparisons';
import { enqueue, loadSettings, runWorker, saveSettings } from '@/lib/priceIntel/engine';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const DAY = 86_400_000;

/** Price Intelligence (owner-only: the admin middleware gives moderators no access to this path). */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const admin = getAdminServiceSupabase();
  const productId = request.nextUrl.searchParams.get('product');
  if (productId) {
    if (!UUID_RE.test(productId)) return NextResponse.json({ ok: false, error: 'Invalid product' }, { status: 400 });
    const [{ data: obs }, { data: cands }] = await Promise.all([
      admin.from('price_research_observations').select('source,url,title,price,available,observed_at,status,reasons,method').eq('product_id', productId).order('observed_at', { ascending: false }).limit(80),
      admin.from('price_research_candidates').select('url,source,discovered_via').eq('product_id', productId),
    ]);
    return NextResponse.json({ ok: true, observations: obs ?? [], candidates: cands ?? [] });
  }
  const [{ data: prods }, { data: items }, { data: jobs }, settings, store] = await Promise.all([
    admin.from('products').select('id,sku,brand,model,name_en,name_ar,price,image').eq('is_active', true).eq('client_approved', true).is('deleted_at', null).order('brand'),
    admin.from('price_research_items').select('*'),
    admin.from('price_research_jobs').select('status,kind,product_id').in('status', ['queued', 'running', 'failed']),
    loadSettings(admin),
    loadMarketStore(admin),
  ]);
  const byItem = new Map((items ?? []).map((i) => [i.product_id, i]));
  const now = Date.now();
  const openJob = new Map<string, string>();
  for (const j of jobs ?? []) if (j.product_id && j.status !== 'failed') openJob.set(j.product_id, j.status);
  const rows = (prods ?? []).map((p) => {
    const it = byItem.get(p.id);
    const m = store.items[p.id];
    const live = !!m && m.approval === 'approved' && m.enabled && Number(m.price) > Number(p.price) && (now - Date.parse(m.observed_at)) / DAY <= MARKET_MAX_AGE_DAYS;
    const age = m ? (now - Date.parse(m.observed_at)) / DAY : null;
    let status = it?.status ?? 'not_enrolled';
    if (openJob.get(p.id) === 'running') status = 'in_progress';
    else if (live) status = 'verified';
    else if (m && m.approval === 'approved' && age !== null && age > MARKET_MAX_AGE_DAYS) status = 'expired';
    return {
      id: p.id, sku: p.sku, brand: p.brand, model: p.model, name_en: p.name_en, name_ar: p.name_ar, image: p.image, price: Number(p.price), status,
      queued: openJob.get(p.id) === 'queued', reason: live ? (m?.note ?? '') : (it?.reason ?? ''),
      reference: live ? { retailer: m!.retailer, url: m!.url, price: m!.price, observed_at: m!.observed_at, savings_egp: m!.price - Number(p.price), savings_pct: Math.round(((m!.price - Number(p.price)) / m!.price) * 1000) / 10 } : null,
      last_verified_at: live ? m!.observed_at : it?.last_verified_at ?? null,
      next_verification_at: live ? new Date(Date.parse(m!.observed_at) + 10 * DAY).toISOString() : it?.next_research_at ?? null,
      evidence_count: it?.evidence_count ?? (m?.observations?.length ?? 0),
    };
  });
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const jobCounts = { queued: 0, running: 0, failed: 0 } as Record<string, number>;
  for (const j of jobs ?? []) jobCounts[j.status] = (jobCounts[j.status] ?? 0) + 1;
  const expiringSoon = count((r) => r.status === 'verified' && !!r.reference && (now - Date.parse(r.reference.observed_at)) / DAY >= 10);
  return NextResponse.json({
    ok: true, settings, rows, jobs: jobCounts,
    overview: {
      published: rows.length, researched: count((r) => !!byItem.get(r.id)?.last_researched_at || r.status === 'verified'),
      verified: count((r) => r.status === 'verified'), unresolved: count((r) => !['verified', 'in_progress', 'queued', 'not_enrolled'].includes(r.status)),
      expiring: expiringSoon, expired: count((r) => r.status === 'expired'),
      last_scan: settings.last_run?.at ?? null, next_scan: 'daily 03:00 UTC (Vercel Cron) — or use “Run now”',
      source_failures: settings.last_run?.failures ?? {},
    },
  });
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const uid = request.headers.get('x-hx-staff-id');
  if (!uid || !UUID_RE.test(uid)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const parsed = await parseJsonBody(request, ADMIN_JSON_BODY_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const body = (parsed.data ?? {}) as Record<string, unknown>;
  const action = String(body.action ?? '');
  const admin = getAdminServiceSupabase();
  const audit = (detail: Record<string, unknown>) => admin.from('admin_audit_log').insert({ actor: uid, action: `price_intel.${action}`, record_table: 'price_research_jobs', record_id: null, detail });
  const settings = await loadSettings(admin);
  const published = async () => ((await admin.from('products').select('id').eq('is_active', true).eq('client_approved', true).is('deleted_at', null).gt('price', 0)).data ?? []).map((p) => p.id);

  try {
    if (action === 'research_all' || action === 'research_missing' || action === 'refresh_expiring') {
      const ids = await published();
      const store = await loadMarketStore(admin);
      const liveIds = new Set(Object.entries(store.items).filter(([, m]) => m.approval === 'approved' && m.enabled).map(([id]) => id));
      const target = action === 'research_all' ? ids
        : action === 'research_missing' ? ids.filter((id) => !liveIds.has(id))
          : ids.filter((id) => { const m = store.items[id]; return liveIds.has(id) && (Date.now() - Date.parse(m.observed_at)) / DAY >= 7; });
      const { error: seedErr } = await admin.from('price_research_items').upsert(target.map((id) => ({ product_id: id, sku: '', status: 'queued' })), { onConflict: 'product_id', ignoreDuplicates: true });
      if (seedErr) throw new Error(seedErr.message);
      const n = await enqueue(admin, target, action === 'refresh_expiring' ? 1 : 3, `owner: ${action}`);
      await audit({ targeted: target.length, queued: n });
      return NextResponse.json({ ok: true, queued: n, targeted: target.length });
    }
    if (action === 'research_product') {
      const id = String(body.id ?? '');
      if (!UUID_RE.test(id)) throw new Error('Invalid product.');
      const n = await enqueue(admin, [id], 1, 'owner: research selected product');
      await audit({ product_id: id, queued: n });
      return NextResponse.json({ ok: true, queued: n });
    }
    if (action === 'pause' || action === 'resume') {
      await saveSettings(admin, { ...settings, paused: action === 'pause' }, uid);
      await audit({ paused: action === 'pause' });
      return NextResponse.json({ ok: true });
    }
    if (action === 'set_auto_approve' || action === 'set_auto_refresh') {
      const v = body.value === true;
      await saveSettings(admin, { ...settings, ...(action === 'set_auto_approve' ? { auto_approve: v } : { auto_refresh: v }) }, uid);
      await audit({ value: v });
      return NextResponse.json({ ok: true });
    }
    if (action === 'cancel_pending') {
      const { data } = await admin.from('price_research_jobs').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('status', 'queued').select('id');
      await audit({ cancelled: data?.length ?? 0 });
      return NextResponse.json({ ok: true, cancelled: data?.length ?? 0 });
    }
    if (action === 'run_now') {
      await audit({ started: new Date().toISOString() });
      const r = await runWorker({ by: `owner:${uid.slice(0, 8)}`, budgetMs: 240_000, maxJobs: 80 });
      return NextResponse.json({ ok: true, jobs: r.jobs, verified: r.verified, requests: r.requests, log: r.log.slice(-15) });
    }
    if (action === 'add_evidence') {
      const id = String(body.id ?? '');
      const url = String(body.url ?? '').trim();
      const price = Math.round(Number(String(body.price ?? '').replace(/,/g, '')));
      const date = String(body.observed_date ?? '').trim();
      const note = String(body.note ?? '').trim().slice(0, 300);
      const today = new Date().toISOString().slice(0, 10);
      const retailer = marketRetailerOf(url);
      if (!UUID_RE.test(id)) throw new Error('Invalid product.');
      if (!retailer) throw new Error('Use an https product link from an allowed Egyptian retailer.');
      if (!(price > 0)) throw new Error('Enter the retailer’s current cash price (not a crossed-out price).');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today || (Date.now() - Date.parse(date)) / DAY > MARKET_MAX_AGE_DAYS) throw new Error(`The check date must be within the last ${MARKET_MAX_AGE_DAYS} days.`);
      if (body.confirm !== true) throw new Error('Confirm you checked the exact model, variant, condition, stock and current cash price.');
      const { data: p } = await admin.from('products').select('sku,brand,model').eq('id', id).single();
      const { error } = await admin.from('price_research_observations').upsert({ product_id: id, source: retailer, url: url.slice(0, 1000), title: `${p?.brand ?? ''} ${p?.model ?? ''} (owner-verified)${note ? ` — ${note}` : ''}`.slice(0, 600),
        brand: p?.brand, model: p?.model, price, available: true, observed_at: `${date}T12:00:00.000Z`, observed_day: date, status: 'verified', reasons: [], method: 'owner_manual' }, { onConflict: 'product_id,url,observed_day' });
      if (error) throw new Error(error.message);
      const n = await enqueue(admin, [id], 1, 'owner-verified evidence added');
      await audit({ product_id: id, sku: p?.sku, retailer, url, price, observed_date: date, note, queued: n });
      return NextResponse.json({ ok: true, queued: n });
    }
    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Failed.' }, { status: 400 });
  }
}
