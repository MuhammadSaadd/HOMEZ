/**
 * Repair generic spare-parts product names caused by bulk import.
 *
 * Identifies spare-parts products whose name contains "IM ZONE" or other
 * generic import traces, then rebuilds a clean name from available fields:
 *   brand + model + name_ar + name_en + sku + category
 *
 * Usage:
 *   npx tsx scripts/repair-spare-parts-names.ts            # dry run
 *   npx tsx scripts/repair-spare-parts-names.ts --apply    # apply to DB
 *
 * Output: spare-parts-repair-audit.json + .csv
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// ---------- env ----------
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

// ---------- args ----------
function parseArgs() {
  const argv = process.argv.slice(2);
  return { apply: argv.includes('--apply') };
}

// ---------- helpers ----------

/** Returns true if name is clearly a generic import artifact */
function isGenericName(name: string | null | undefined): boolean {
  if (!name) return true;
  const n = name.trim().toLowerCase();
  if (n.length < 3) return true;
  // Generic patterns
  if (/^im\s*zone\s*(spare\s*parts?|qita3|قطع)/i.test(n)) return true;
  if (/^(spare\s*parts?|قطع غيار|قطع الغيار)\s*[-:]?\s*$/i.test(n)) return true;
  if (/^product\s*\d+$/i.test(n)) return true;
  if (/^import[-_\s]/i.test(n)) return true;
  if (/^untitled/i.test(n)) return true;
  return false;
}

/** Build a candidate clean name from available fields */
function buildCleanName(row: ProductRow): string | null {
  const parts: string[] = [];

  // Brand
  const brand = (row.brand ?? '').trim();
  if (brand && !/^im\s*zone$/i.test(brand) && brand.length >= 2) parts.push(brand);

  // name_en is usually the cleanest English source
  const nameEn = (row.name_en ?? '').trim();
  if (nameEn && !isGenericName(nameEn) && nameEn !== brand) {
    // Use name_en as the primary candidate
    return nameEn;
  }

  // name_ar as primary if name_en is bad
  const nameAr = (row.name_ar ?? '').trim();
  if (nameAr && !isGenericName(nameAr)) {
    return `${parts.join(' ')} ${nameAr}`.trim();
  }

  // Fall back: brand + category + model
  const category = (row.category ?? '').trim().replace(/spare\s*parts?/gi, '').trim();
  if (category && category.length >= 3) parts.push(category);

  const model = (row.model ?? '').trim();
  if (model && model.length >= 2) parts.push(model);

  const sku = (row.sku ?? '').trim();
  if (parts.length === 0 && sku) parts.push(sku);

  if (parts.length === 0) return null;
  return parts.join(' – ');
}

// ---------- types ----------

type ProductRow = {
  id: string;
  name: string | null;
  name_en: string | null;
  name_ar: string | null;
  brand: string | null;
  model: string | null;
  sku: string | null;
  category: string | null;
  subcategory: string | null;
};

type AuditRow = {
  id: string;
  original_name: string;
  new_name: string | null;
  status: 'repaired' | 'dry-run-repair' | 'skipped-clean' | 'no-candidate' | 'update-fail';
  reason: string;
};

// ---------- CSV ----------
function toCsv(rows: AuditRow[]): string {
  const headers = ['id', 'original_name', 'new_name', 'status', 'reason'];
  const esc = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
  return [
    headers.join(','),
    ...rows.map((r) =>
      [esc(r.id), esc(r.original_name), esc(r.new_name ?? ''), esc(r.status), esc(r.reason)].join(','),
    ),
  ].join('\n');
}

// ---------- main ----------
async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
  }

  const client = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log('Loading spare-parts products from DB…');
  const { data: products, error: pErr } = await client
    .from('products')
    .select('id,name,name_en,name_ar,brand,model,sku,category,subcategory')
    .or(
      'category.ilike.%spare%,category_slug.ilike.%spare%,subcategory.ilike.%spare%,' +
        'name.ilike.%قطع%,name_ar.ilike.%قطع%',
    )
    .eq('is_active', true);

  if (pErr) {
    console.error('DB query failed:', pErr.message);
    process.exit(1);
  }

  const pool = (products ?? []) as ProductRow[];
  console.log(`  Found ${pool.length} spare-parts products`);

  const genericRows = pool.filter((r) => isGenericName(r.name));
  const cleanRows = pool.filter((r) => !isGenericName(r.name));
  console.log(`  Generic names: ${genericRows.length}`);
  console.log(`  Already clean: ${cleanRows.length}`);

  const audit: AuditRow[] = [];

  // Log clean ones
  for (const row of cleanRows) {
    audit.push({
      id: row.id,
      original_name: row.name ?? '',
      new_name: null,
      status: 'skipped-clean',
      reason: 'name already looks clean',
    });
  }

  // Process generic ones
  for (const row of genericRows) {
    const candidate = buildCleanName(row);
    if (!candidate) {
      audit.push({
        id: row.id,
        original_name: row.name ?? '',
        new_name: null,
        status: 'no-candidate',
        reason: 'no usable fields to build name from',
      });
      continue;
    }

    if (!apply) {
      audit.push({
        id: row.id,
        original_name: row.name ?? '',
        new_name: candidate,
        status: 'dry-run-repair',
        reason: `would update to: "${candidate}"`,
      });
      console.log(`  [DRY] ${row.id}: "${row.name}" → "${candidate}"`);
      continue;
    }

    const { error: upErr } = await client
      .from('products')
      .update({ name: candidate })
      .eq('id', row.id);

    if (upErr) {
      audit.push({
        id: row.id,
        original_name: row.name ?? '',
        new_name: candidate,
        status: 'update-fail',
        reason: upErr.message,
      });
      console.error(`  [FAIL] ${row.id}: ${upErr.message}`);
    } else {
      audit.push({
        id: row.id,
        original_name: row.name ?? '',
        new_name: candidate,
        status: 'repaired',
        reason: `updated to: "${candidate}"`,
      });
      console.log(`  ✓ ${row.id}: "${row.name}" → "${candidate}"`);
    }
  }

  const jsonPath = path.join(process.cwd(), 'spare-parts-repair-audit.json');
  const csvPath = path.join(process.cwd(), 'spare-parts-repair-audit.csv');
  fs.writeFileSync(jsonPath, JSON.stringify(audit, null, 2), 'utf8');
  fs.writeFileSync(csvPath, toCsv(audit), 'utf8');

  const repaired = audit.filter((r) => r.status === 'repaired');
  const dryRepair = audit.filter((r) => r.status === 'dry-run-repair');
  const noCandidate = audit.filter((r) => r.status === 'no-candidate');
  const skipped = audit.filter((r) => r.status === 'skipped-clean');

  console.log('\n=== Repair Summary ===');
  console.log(`  Total spare-parts products: ${pool.length}`);
  console.log(`  Generic names found:        ${genericRows.length}`);
  console.log(`  Repaired:                   ${repaired.length}`);
  console.log(`  Dry-run (would repair):     ${dryRepair.length}`);
  console.log(`  No candidate (manual fix):  ${noCandidate.length}`);
  console.log(`  Already clean:              ${skipped.length}`);
  console.log(`  Audit JSON: ${jsonPath}`);
  console.log(`  Audit CSV:  ${csvPath}`);
  if (!apply) console.log('\n  Run with --apply to apply name repairs.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
