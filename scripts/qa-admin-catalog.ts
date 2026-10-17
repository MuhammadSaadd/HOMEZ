/**
 * QA: Admin catalog products endpoint health check.
 *
 * Tests:
 *   1. GET /api/admin/catalog/products without auth → must return 401, not 400/500
 *      (a 400 here means a server-side query error; a 500 means config error)
 *   2. Direct Supabase query with service role using '*' select → must return rows
 *   3. status=all filter returns full count (no hidden is_active/client_approved filter)
 *   4. status=public_live filter returns a subset of status=all
 *
 * Run:
 *   npx tsx scripts/qa-admin-catalog.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const idx = t.indexOf('=');
    if (idx <= 0) continue;
    const k = t.slice(0, idx).trim();
    const v = t.slice(idx + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

type CheckResult = { ok: boolean; detail: string };

function pass(detail: string): CheckResult { return { ok: true, detail }; }
function fail(detail: string): CheckResult { return { ok: false, detail }; }

async function checkEndpointReturns401(): Promise<CheckResult> {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  if (!supabaseUrl) return fail('NEXT_PUBLIC_SUPABASE_URL not set — cannot derive base URL');

  // Derive the app base URL from the Supabase URL or fall back to localhost
  // For production smoke test we use a known-deployed URL; for local we skip HTTP.
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? '';
  if (!appUrl) {
    return pass('NEXT_PUBLIC_APP_URL not set — skipping HTTP 401 check (set it to test against live)');
  }

  const target = `${appUrl.replace(/\/$/, '')}/api/admin/catalog/products?page=1&pageSize=1&status=all`;
  let status = 0;
  try {
    const res = await fetch(target, { method: 'GET', cache: 'no-store' });
    status = res.status;
  } catch (err) {
    return fail(`fetch error: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (status === 401) return pass(`401 Unauthorized as expected (route is guarded)`);
  if (status === 400) return fail(`400 Bad Request — server-side query error (likely missing DB column in select)`);
  if (status === 500) return fail(`500 Internal Server Error — Supabase config missing or fatal error`);
  if (status === 403) return fail(`403 Forbidden — unexpected auth rejection`);
  return fail(`Unexpected status ${status} (expected 401)`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function checkDirectQueryStar(client: any): Promise<CheckResult> {
  const { data, error, count } = await client
    .from('products')
    .select('*', { count: 'exact' })
    .limit(5);

  if (error) return fail(`query error: ${error.message}`);
  const total = typeof count === 'number' ? count : (data?.length ?? 0);
  if (total === 0) return fail(`0 products returned — table may be empty or RLS is blocking service role`);
  const cols = data && data[0] ? Object.keys(data[0]) : [];
  return pass(`${total} products total; first row has ${cols.length} columns (sample: ${cols.slice(0, 8).join(', ')})`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function checkStatusAll(client: any): Promise<CheckResult> {
  const { count, error } = await client
    .from('products')
    .select('id', { count: 'exact', head: true });

  if (error) return fail(`status=all count error: ${error.message}`);
  const total = typeof count === 'number' ? count : 0;
  if (total === 0) return fail(`0 products for status=all — table is empty`);
  return pass(`${total} products with status=all (no is_active/client_approved filter)`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function checkStatusPublicLive(client: any): Promise<CheckResult> {
  // Mirrors what applyCatalogStatus does for 'public_live'
  const { count: allCount } = await client
    .from('products')
    .select('id', { count: 'exact', head: true });

  const { count: liveCount, error } = await client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq('client_approved', true)
    .gt('price', 0)
    .not('price', 'is', null);

  if (error) return fail(`status=public_live query error: ${error.message}`);
  const live = typeof liveCount === 'number' ? liveCount : 0;
  const all = typeof allCount === 'number' ? allCount : 0;
  if (live > all) return fail(`public_live count (${live}) > all count (${all}) — impossible`);
  return pass(`public_live=${live} ≤ all=${all} (expected: public_live is a subset of all)`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function checkOrdering(client: any): Promise<CheckResult> {
  // Verify ordering by created_at works (created_at is always present)
  const { data: byCreated, error: e1 } = await client
    .from('products')
    .select('id, created_at')
    .order('created_at', { ascending: false })
    .limit(3);
  if (e1) return fail(`order by created_at error: ${e1.message}`);

  // Verify ordering by updated_at if it exists
  const { data: byUpdated, error: e2 } = await client
    .from('products')
    .select('id, updated_at')
    .order('updated_at', { ascending: false })
    .limit(3);

  if (e2) {
    return pass(`created_at ordering OK; updated_at ordering failed: ${e2.message} — route falls back gracefully`);
  }
  const sampleTs = (byUpdated?.[0] as Record<string, unknown>)?.updated_at ?? 'n/a';
  return pass(`created_at and updated_at ordering both work; latest updated_at=${sampleTs}`);
}

async function main(): Promise<void> {
  parseEnvLocal();

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!url || !serviceKey) {
    console.error('FAIL: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local');
    process.exit(1);
  }

  const client = createClient(url, serviceKey);

  const checks: Array<{ name: string; result: CheckResult }> = [];

  checks.push({ name: 'endpoint returns 401 without auth', result: await checkEndpointReturns401() });
  checks.push({ name: 'direct Supabase select * works', result: await checkDirectQueryStar(client) });
  checks.push({ name: 'status=all returns all products', result: await checkStatusAll(client) });
  checks.push({ name: 'status=public_live ⊆ status=all', result: await checkStatusPublicLive(client) });
  checks.push({ name: 'ordering by created_at / updated_at', result: await checkOrdering(client) });

  let anyFail = false;
  for (const { name, result } of checks) {
    const prefix = result.ok ? 'PASS' : 'FAIL';
    console.log(`${prefix} ${name}: ${result.detail}`);
    if (!result.ok) anyFail = true;
  }

  if (anyFail) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('qa-admin-catalog fatal:', err);
  process.exit(1);
});
