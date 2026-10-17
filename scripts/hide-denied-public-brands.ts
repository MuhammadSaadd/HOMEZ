/**
 * Hard-resets products whose brand field matches brandDisplay.ts DENYLIST.
 * Sets: is_active=false, client_approved=false, hidden=true, archived=true
 *
 * Uses SAME normalization logic as isDeniedPublicBrand() so results match exactly.
 *
 * Usage:
 *   npx tsx scripts/hide-denied-public-brands.ts            # dry-run
 *   npx tsx scripts/hide-denied-public-brands.ts --apply    # apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isDeniedPublicBrand } from '@/lib/brandDisplay';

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

type ProductRow = { id: string; brand: string | null; name: string | null; is_active: boolean };

type AuditEntry = { id: string; name: string | null; brand: string | null; status: string };

async function main() {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // Fetch all products (paginated)
  const all: ProductRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from('products')
      .select('id,brand,name,is_active')
      .range(from, from + PAGE - 1);
    if (error) { console.error('Fetch failed:', error.message); process.exit(1); }
    const chunk = (data ?? []) as ProductRow[];
    all.push(...chunk);
    if (chunk.length < PAGE) break;
  }

  const beforeActive = all.filter((r) => r.is_active).length;
  console.log(`\nTotal products in DB:  ${all.length}`);
  console.log(`Currently is_active=true: ${beforeActive}`);

  // Find denied-brand products that are still active
  const targets = all.filter((r) => r.brand && isDeniedPublicBrand(r.brand));
  const brandCounts = new Map<string, number>();
  for (const r of targets) {
    const b = (r.brand ?? '').trim();
    brandCounts.set(b, (brandCounts.get(b) ?? 0) + 1);
  }

  console.log(`\nDenied-brand products (total, any status): ${targets.length}`);
  console.log('By brand:');
  for (const [brand, count] of Array.from(brandCounts.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  "${brand}": ${count} rows`);
  }

  const audit: AuditEntry[] = [];

  if (!apply) {
    for (const r of targets) {
      audit.push({ id: r.id, name: r.name, brand: r.brand, status: 'dry-run' });
    }
    console.log(`\n[DRY RUN] Would hide ${targets.length} products.`);
    console.log('Re-run with --apply to apply.\n');

    const out = path.join(process.cwd(), 'hide-denied-brands-audit.json');
    fs.writeFileSync(out, JSON.stringify(audit, null, 2), 'utf8');
    console.log(`Audit: ${out}`);
    return;
  }

  let updated = 0;
  let failed = 0;

  for (const r of targets) {
    const { error } = await client
      .from('products')
      .update({
        is_active: false,
        client_approved: false,
        hidden: true,
        archived: true,
      })
      .eq('id', r.id);

    if (error) {
      console.error(`  FAIL ${r.id} (${r.brand}): ${error.message}`);
      audit.push({ id: r.id, name: r.name, brand: r.brand, status: `fail: ${error.message}` });
      failed++;
    } else {
      console.log(`  ✓ hidden: "${r.name}" (brand: "${r.brand}")`);
      audit.push({ id: r.id, name: r.name, brand: r.brand, status: 'hidden' });
      updated++;
    }
  }

  // Verify: re-fetch active count
  const { count: afterCount } = await client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('is_active', true);

  console.log(`\n=== Done ===`);
  console.log(`  Before active: ${beforeActive}`);
  console.log(`  After active:  ${afterCount ?? '?'}`);
  console.log(`  Hidden:        ${updated}`);
  console.log(`  Failed:        ${failed}`);

  const out = path.join(process.cwd(), 'hide-denied-brands-audit.json');
  fs.writeFileSync(out, JSON.stringify(audit, null, 2), 'utf8');
  console.log(`  Audit: ${out}`);

  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
