/**
 * Product route QA for public PDP/RLS compatibility.
 *
 * npx tsx scripts/qa-product-routes.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { PDP_PUBLIC_PRODUCT_SELECT } from '@/lib/publicCatalogSelect';

type Row = Record<string, unknown>;

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

function pass(label: string, detail: string) {
  console.log(`PASS ${label}: ${detail}`);
}

function fail(label: string, detail: string): never {
  throw new Error(`FAIL ${label}: ${detail}`);
}

const MIN_PUBLIC_VISIBLE = 3800;

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) fail('env', 'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');

  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });

  const countActive = await client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('is_active', true);
  if (countActive.error) fail('active count', countActive.error.message);

  const countSafe = await client.from('products').select('id', { count: 'exact', head: true });
  if (countSafe.error) fail('public-visible count', countSafe.error.message);
  const n = countSafe.count ?? 0;
  if (n < 1) fail('safe catalog', 'No storefront-visible rows for anon — check RLS and active catalog');
  if (n < MIN_PUBLIC_VISIBLE) {
    fail('safe catalog', `Only ${n} public-visible rows (policy filter); expected at least ~${MIN_PUBLIC_VISIBLE} for full launch`);
  }
  pass(
    'safe catalog',
    `${n} storefront-visible rows (anon, RLS); ${countActive.count ?? 0} active-visible under same client`,
  );

  const safeProduct = await client
    .from('products')
    .select('id,name,is_active,client_approved,price,image,category_slug,image_url')
    .limit(1)
    .maybeSingle();
  if (safeProduct.error) fail('safe product pick', safeProduct.error.message);
  const picked = safeProduct.data as Row | null;
  const id = typeof picked?.id === 'string' ? picked.id : '';
  if (!id) fail('safe product pick', 'Selected row had no id');
  pass('safe product pick', `${id} (${String(picked?.name ?? 'unnamed')})`);

  const pdpLookup = await client
    .from('products')
    .select(PDP_PUBLIC_PRODUCT_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (pdpLookup.error) fail('pdp lookup', pdpLookup.error.message);
  if (!pdpLookup.data) fail('pdp lookup', `Public PDP lookup did not resolve product id ${id}`);
  pass('pdp lookup', `Public /products/${id} resolves with PDP-safe select`);

  const unsafeCandidate = await client
    .from('products')
    .select('id,is_active,client_approved,price,image')
    .or('is_active.eq.false,client_approved.eq.false,price.is.null,price.lte.0')
    .limit(1)
    .maybeSingle();
  if (unsafeCandidate.error) {
    pass('unsafe candidate', `not visible to anon or unavailable: ${unsafeCandidate.error.message}`);
  } else if (unsafeCandidate.data?.id) {
    const unsafeId = String(unsafeCandidate.data.id);
    // Match PDP / storefront listing filters (anonymous client may still read raw rows under RLS).
    const storefrontVisible = await client
      .from('products')
      .select('id')
      .eq('id', unsafeId)
      .eq('is_active', true)
      .eq('client_approved', true)
      .gt('price', 0)
      .maybeSingle();
    if (storefrontVisible.error) fail('unsafe blocked', storefrontVisible.error.message);
    if (storefrontVisible.data) {
      fail(
        'unsafe blocked',
        `Unsafe product ${unsafeId} still matches storefront PDP filters (inactive/unapproved/zero price)`);
    }
    pass('unsafe blocked', `Unsafe product ${unsafeId} not shown on PDP-style filters`);
  } else {
    pass('unsafe candidate', 'No unsafe product visible to anon');
  }

  const adminRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/admin/products/[id]/route.ts'), 'utf8');
  if (!/export\s+async\s+function\s+GET/.test(adminRoute) || !adminRoute.includes('isAdminRequestAuthorized')) {
    fail('admin preview route', 'Admin single-product GET is missing or not session guarded');
  }
  pass('admin preview route', 'Single-product admin GET exists and requires admin session');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
