import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { MARKET_KEY, type MarketItem, type MarketStore } from '@/lib/server/marketComparisons';
import { MARKET_MAX_AGE_DAYS } from '@/lib/pricing';
import { retryDelayMs, selectReference, type Observation, type ProductRef } from '@/lib/priceIntel/match';
import { SourceSession, discoverFromSitemaps, loadFeeds, observePage, type FeedItem } from '@/lib/priceIntel/sources';
import { modelSpan } from '@/lib/priceIntel/match';

type Admin = ReturnType<typeof getAdminServiceSupabase>;
export const SETTINGS_KEY = 'price_intelligence';
export type PiSettings = {
  paused: boolean; auto_approve: boolean; auto_refresh: boolean;
  last_run?: { at: string; by: string; jobs: number; verified: number; requests: number; failures: Record<string, number>; log: string[] };
  last_discovery_at?: string;
};
const DEFAULTS: PiSettings = { paused: false, auto_approve: true, auto_refresh: true };
const REFRESH_AFTER_DAYS = 10; // re-check live comparisons 4 days before the 14-day expiry
const RETRY_UNRESOLVED_DAYS = 7;
const DAY = 86_400_000;

export async function loadSettings(admin: Admin): Promise<PiSettings> {
  const { data } = await admin.from('store_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
  return { ...DEFAULTS, ...((data?.value as Partial<PiSettings>) ?? {}) };
}
export async function saveSettings(admin: Admin, s: PiSettings, uid: string | null) {
  await admin.from('store_settings').upsert({ key: SETTINGS_KEY, value: s, updated_by: uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
}

async function publishedProducts(admin: Admin): Promise<ProductRef[]> {
  const { data } = await admin.from('products').select('id,sku,brand,model,name_en,price,needs_price').eq('is_active', true).eq('client_approved', true).is('deleted_at', null).gt('price', 0);
  return (data ?? []).filter((p) => !p.needs_price).map((p) => ({ id: p.id, sku: p.sku, brand: p.brand ?? '', model: p.model ?? '', name_en: p.name_en ?? '', price: Number(p.price) }));
}

/** Queue one research job per product, skipping products that already have an open job (no duplicates). */
export async function enqueue(admin: Admin, productIds: string[], priority: number, reason: string) {
  if (!productIds.length) return 0;
  const { data: open } = await admin.from('price_research_jobs').select('product_id').eq('kind', 'research').in('status', ['queued', 'running']);
  const busy = new Set((open ?? []).map((o) => o.product_id));
  const todo = Array.from(new Set(productIds)).filter((id) => !busy.has(id));
  let n = 0;
  for (let i = 0; i < todo.length; i += 200) {
    const rows = todo.slice(i, i + 200).map((id) => ({ kind: 'research', product_id: id, priority, reason }));
    const { error } = await admin.from('price_research_jobs').insert(rows);
    if (!error) { n += rows.length; continue; }
    for (const r of rows) { const { error: e } = await admin.from('price_research_jobs').insert(r); if (!e) n++; } // race with another enqueue
  }
  return n;
}

/** Read-modify-write of the published comparison store with optimistic concurrency on updated_at. */
async function updateMarketStore(admin: Admin, mutate: (s: MarketStore) => number): Promise<number> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data } = await admin.from('store_settings').select('value,updated_at').eq('key', MARKET_KEY).maybeSingle();
    const store: MarketStore = { items: ((data?.value as MarketStore | undefined)?.items) ?? {} };
    const changed = mutate(store);
    if (!changed) return 0;
    const now = new Date().toISOString();
    if (!data) { await admin.from('store_settings').insert({ key: MARKET_KEY, value: store, updated_at: now }); return changed; }
    const { data: upd } = await admin.from('store_settings').update({ value: store, updated_at: now }).eq('key', MARKET_KEY).eq('updated_at', data.updated_at).select('key');
    if (upd?.length) return changed;
  }
  throw new Error('comparison store busy; will retry');
}

/** Maintenance: enrol new products, schedule refreshes and retries, hide expired claims. Cheap; runs every invocation. */
export async function maintenance(admin: Admin, settings: PiSettings, log: (m: string) => void) {
  const prods = await publishedProducts(admin);
  const { data: items } = await admin.from('price_research_items').select('product_id,status,next_research_at,last_verified_at');
  const known = new Set((items ?? []).map((i) => i.product_id));
  const fresh = prods.filter((p) => !known.has(p.id));
  if (fresh.length) {
    await admin.from('price_research_items').upsert(fresh.map((p) => ({ product_id: p.id, sku: p.sku, status: 'queued', reason: 'newly published' })), { onConflict: 'product_id', ignoreDuplicates: true });
    log(`enrolled ${fresh.length} new product(s): ${await enqueue(admin, fresh.map((p) => p.id), 2, 'new product')} job(s)`);
  }
  // Expire and refresh live comparisons.
  const now = Date.now();
  let expired = 0;
  const refresh: string[] = [];
  const expiredIds: string[] = [];
  await updateMarketStore(admin, (s) => {
    let c = 0;
    for (const [id, m] of Object.entries(s.items)) {
      if (m.approval !== 'approved' || !m.enabled) continue;
      const age = (now - Date.parse(m.observed_at)) / DAY;
      if (age > MARKET_MAX_AGE_DAYS) { s.items[id] = { ...m, enabled: false, note: `expired ${new Date().toISOString().slice(0, 10)} (no re-verification within ${MARKET_MAX_AGE_DAYS} days)` }; c++; expired++; expiredIds.push(id); }
      else if (age >= REFRESH_AFTER_DAYS) refresh.push(id);
    }
    return c;
  });
  if (expired) {
    // Mark expired and queue an immediate re-check (otherwise a 'verified' item would never be retried).
    await admin.from('price_research_items').update({ status: 'expired', reason: `comparison older than ${MARKET_MAX_AGE_DAYS} days; hidden until re-verified`, updated_at: new Date().toISOString() }).in('product_id', expiredIds);
    log(`hid ${expired} expired comparison(s); re-check queued: ${await enqueue(admin, expiredIds, 1, 'expired comparison re-check')}`);
  }
  if (settings.auto_refresh && refresh.length) log(`refresh queued: ${await enqueue(admin, refresh, 1, 'expiring comparison')}`);
  // Weekly retry of unresolved products.
  const due = (items ?? []).filter((i) => !['verified', 'in_progress', 'queued'].includes(i.status) && i.next_research_at && Date.parse(i.next_research_at) <= now).map((i) => i.product_id);
  if (settings.auto_refresh && due.length) log(`retry queued: ${await enqueue(admin, due, 3, 'scheduled retry of unresolved product')}`);
  // Weekly sitemap discovery for products without candidate URLs.
  if (!settings.last_discovery_at || now - Date.parse(settings.last_discovery_at) > 7 * DAY) {
    const { error } = await admin.from('price_research_jobs').insert({ kind: 'discover', priority: 2, reason: 'weekly sitemap discovery' });
    if (!error) log('discovery job queued');
  }
}

let feedCache: { at: number; items: FeedItem[] } | null = null;

async function researchProduct(admin: Admin, s: SourceSession, p: ProductRef, settings: PiSettings, log: (m: string) => void) {
  if (!feedCache || Date.now() - feedCache.at > 6 * 3600_000) feedCache = { at: Date.now(), items: await loadFeeds(s, log) };
  const obs: Observation[] = feedCache.items.filter((f) => modelSpan(f.title, p.model)).map((f) => ({ ...f, official: !!f.officialBrand && p.brand.toLowerCase().includes(f.officialBrand) }));
  const { data: cands } = await admin.from('price_research_candidates').select('url').eq('product_id', p.id).limit(6);
  let blocked = 0;
  for (const c of cands ?? []) {
    const o = await observePage(s, c.url);
    if (!o) continue;
    if (o.blocked) blocked++;
    if (o.title) obs.push(o);
  }
  // Owner-verified manual evidence still within the freshness window counts as an observation.
  const since = new Date(Date.now() - MARKET_MAX_AGE_DAYS * DAY).toISOString();
  const { data: manual } = await admin.from('price_research_observations').select('source,url,title,price,available,observed_at').eq('product_id', p.id).eq('method', 'owner_manual').eq('status', 'verified').gte('observed_at', since);
  for (const m of manual ?? []) obs.push({ source: m.source, url: m.url, title: m.title ?? `${p.brand} ${p.model}`, price: Number(m.price), available: m.available !== false, observed_at: m.observed_at, method: 'owner_manual' });

  const sel = selectReference(p, obs);
  // Evidence (deduped per product+url+day).
  const evidence = obs.filter((o) => o.method !== 'owner_manual').map((o) => {
    const reasons = sel.pool.find((x) => x.url === o.url)?.reasons ?? [];
    const matched = sel.pool.some((x) => x.url === o.url);
    return { product_id: p.id, source: o.source, url: o.url.slice(0, 1000), title: (o.title || '').slice(0, 600), brand: p.brand, model: p.model, price: Number.isFinite(o.price) ? o.price : null,
      available: o.available, observed_at: o.observed_at, observed_day: o.observed_at.slice(0, 10), status: matched ? 'verified' : 'rejected', reasons: matched ? reasons : ['not an exact comparable match'], method: o.method };
  });
  if (evidence.length) await admin.from('price_research_observations').upsert(evidence, { onConflict: 'product_id,url,observed_day', ignoreDuplicates: false });

  const now = new Date().toISOString();
  let status: string = sel.status;
  let reason = sel.status === 'verified' ? sel.note || 'verified exact match' : sel.reason;
  if (sel.status === 'no_match' && blocked) { status = 'evidence_blocked'; reason = 'candidate retailer pages refuse automated access from the server (HTTP 403 / bot protection, not bypassed); add owner-verified evidence'; }
  else if (sel.status === 'no_match') reason = 'no exact listing in accessible sources (B.TECH, 2B, Cairo Sales, VGR Official, Mart Egypt, Arzum Egypt, El Alfy, Fiction, Elogail). Noon, Amazon, Jumia and Raya block automated access.';
  const fetchedNothing = obs.length === 0 && (cands?.length ?? 0) > 0;

  let published = false;
  await updateMarketStore(admin, (st) => {
    const cur = st.items[p.id];
    if (sel.status === 'verified' && settings.auto_approve) {
      const pk = sel.pick;
      const same = cur && cur.approval === 'approved' && cur.enabled && cur.url === pk.url && cur.price === Math.round(pk.price) && cur.observed_at.slice(0, 10) === pk.observed_at.slice(0, 10);
      if (same) return 0;
      const item: MarketItem = { sku: p.sku, retailer: pk.source, url: pk.url, price: Math.round(pk.price), observed_at: pk.observed_at, title: pk.title, match_status: 'verified',
        observations: sel.pool.map((o) => ({ retailer: o.source, url: o.url, price: Math.round(o.price), observed_at: o.observed_at, title: o.title })), flags: sel.note ? [sel.note] : [],
        approval: 'approved', enabled: true, decided_by: 'auto:price-intelligence', decided_at: now, note: `auto-approved (${pk.method}); savings ${sel.savingsEgp} EGP / ${sel.savingsPct}%` };
      st.items[p.id] = item; published = true; return 1;
    }
    // A live claim is hidden only when evidence contradicts it: a comparable listing at or below the homeX price,
    // an unresolved variant, or its own source page re-fetched and no longer matching. If its source could not be
    // fetched (blocked/timeout), the claim stays until it expires at 14 days.
    const claimRefetched = !!cur && obs.some((o) => o.url === cur.url && o.title);
    const contradicted = sel.status === 'not_cheaper' || (sel.status === 'model_mismatch' && sel.pool.length > 0) || claimRefetched;
    if (cur && cur.approval === 'approved' && cur.enabled && sel.status !== 'verified' && !fetchedNothing && contradicted) {
      st.items[p.id] = { ...cur, enabled: false, note: `hidden ${now.slice(0, 10)}: re-check result ${sel.status} (${reason.slice(0, 120)})` };
      return 1;
    }
    return 0;
  });
  const allBlocked = fetchedNothing && blocked >= (cands?.length ?? 0);
  if (fetchedNothing && status !== 'verified') {
    status = allBlocked ? 'evidence_blocked' : 'needs_recheck';
    reason = allBlocked ? 'candidate retailer pages refuse automated access from the server (HTTP 403 / bot protection, not bypassed); retried weekly; add owner-verified evidence' : 'source pages could not be read this run (timeout or no structured price data); will retry tomorrow';
  }
  if (sel.status === 'verified' && !settings.auto_approve) { status = 'needs_recheck'; reason = 'verified evidence awaiting owner approval (automatic approval is off)'; }
  await admin.from('price_research_items').upsert({
    product_id: p.id, sku: p.sku, status, reason: reason.slice(0, 500), evidence_count: evidence.length,
    selected: sel.status === 'verified' ? { retailer: sel.pick.source, url: sel.pick.url, price: Math.round(sel.pick.price), observed_at: sel.pick.observed_at, savings_egp: sel.savingsEgp, savings_pct: sel.savingsPct } : null,
    last_researched_at: now, last_verified_at: sel.status === 'verified' ? now : undefined,
    next_research_at: new Date(Date.now() + (sel.status === 'verified' ? REFRESH_AFTER_DAYS : status === 'needs_recheck' ? 1 : RETRY_UNRESOLVED_DAYS) * DAY).toISOString(),
    updated_at: now,
  }, { onConflict: 'product_id' });
  if (published) log(`verified ${p.sku}: ${sel.status === 'verified' ? `${sel.pick.source} ${Math.round(sel.pick.price)} (save ${sel.savingsEgp})` : ''}`);
  return { status, published };
}

/** Lease and process jobs until the time or request budget is used. Safe to run concurrently (leases). */
export async function runWorker(opts: { by: string; budgetMs?: number; maxJobs?: number }) {
  const admin = getAdminServiceSupabase();
  const settings = await loadSettings(admin);
  const logLines: string[] = [];
  const log = (m: string) => { logLines.push(m); if (logLines.length > 60) logLines.shift(); };
  const s = new SourceSession(500, Date.now() + (opts.budgetMs ?? 240_000));
  await maintenance(admin, settings, log);
  let jobs = 0; let verified = 0;
  if (settings.paused) log('research is paused; maintenance only');
  const worker = `${opts.by}-${Math.random().toString(36).slice(2, 8)}`;
  const products = new Map((await publishedProducts(admin)).map((p) => [p.id, p]));
  while (!settings.paused && s.timeLeft() > 30_000 && jobs < (opts.maxJobs ?? 120)) {
    const { data: batch, error } = await admin.rpc('price_research_lease', { p_worker: worker, p_limit: 5, p_lease_seconds: 300 });
    if (error) { log(`lease failed: ${error.message}`); break; }
    if (!batch?.length) break;
    for (const job of batch as Array<{ id: number; kind: string; product_id: string | null; attempts: number; max_attempts: number }>) {
      try {
        if (job.kind === 'discover') {
          const { data: have } = await admin.from('price_research_candidates').select('product_id');
          const withCands = new Set((have ?? []).map((h) => h.product_id));
          const targets = Array.from(products.values()).filter((p) => !withCands.has(p.id));
          const found = await discoverFromSitemaps(s, targets, log);
          if (found.length) await admin.from('price_research_candidates').upsert(found.map((f) => ({ ...f, discovered_via: 'sitemap' })), { onConflict: 'product_id,url', ignoreDuplicates: true });
          if (found.length) await enqueue(admin, Array.from(new Set(found.map((f) => f.product_id))), 3, 'new candidate URLs from sitemaps');
          settings.last_discovery_at = new Date().toISOString();
          log(`discovery: ${found.length} candidate URL(s) for ${targets.length} product(s) without candidates`);
        } else {
          const p = job.product_id ? products.get(job.product_id) : undefined;
          if (!p) { await admin.from('price_research_jobs').update({ status: 'cancelled', last_error: 'product not published', updated_at: new Date().toISOString() }).eq('id', job.id); continue; }
          await admin.from('price_research_items').update({ status: 'in_progress', updated_at: new Date().toISOString() }).eq('product_id', p.id);
          const r = await researchProduct(admin, s, p, settings, log);
          if (r.published) verified++;
        }
        await admin.from('price_research_jobs').update({ status: 'done', lease_until: null, last_error: null, updated_at: new Date().toISOString() }).eq('id', job.id).eq('leased_by', worker);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const failed = job.attempts >= job.max_attempts;
        await admin.from('price_research_jobs').update({ status: failed ? 'failed' : 'queued', lease_until: null, leased_by: null, last_error: msg.slice(0, 500),
          run_after: new Date(Date.now() + retryDelayMs(job.attempts)).toISOString(), updated_at: new Date().toISOString() }).eq('id', job.id);
        if (job.product_id && failed) await admin.from('price_research_items').update({ status: 'failed', reason: msg.slice(0, 500) }).eq('product_id', job.product_id);
        log(`job ${job.id} error: ${msg}`);
      }
      jobs++;
      if (s.timeLeft() < 30_000) break;
    }
  }
  const fresh = await loadSettings(admin); // keep owner toggles changed during the run
  await saveSettings(admin, { ...fresh, last_discovery_at: settings.last_discovery_at ?? fresh.last_discovery_at,
    last_run: { at: new Date().toISOString(), by: opts.by, jobs, verified, requests: s.requests, failures: s.failures, log: logLines.slice(-40) } }, null);
  if (verified) {
    const { revalidateStorefrontCatalog } = await import('@/lib/server/storefrontCacheInvalidation');
    revalidateStorefrontCatalog();
  }
  return { jobs, verified, requests: s.requests, log: logLines };
}
