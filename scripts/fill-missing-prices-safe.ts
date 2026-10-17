import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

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

function parseArgs() {
  return { apply: process.argv.includes('--apply') };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client.from('products').select('*').range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

function text(row: Row, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function priceOf(row: Row): number {
  const n = Number(row.price ?? row.price_egp ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isMissingPrice(row: Row): boolean {
  return priceOf(row) <= 0 || row.price == null && row.price_egp == null || row.needs_price === true;
}

function isInquiryOnly(row: Row): boolean {
  const strategy = text(row, 'price_strategy').toLowerCase();
  const categoryBlob = `${text(row, 'category_parent')} ${text(row, 'category')} ${text(row, 'subcategory')}`.toLowerCase();
  const nameBlob = `${text(row, 'name_en', 'name')} ${text(row, 'name_ar')}`.toLowerCase();
  return strategy === 'contact' || strategy === 'inquiry' || /\bspare parts?\b/.test(categoryBlob) || /spare part/.test(nameBlob);
}

function key(row: Row, includeBrand: boolean): string {
  const cat = text(row, 'category_parent') || text(row, 'category') || 'uncategorized';
  const brand = includeBrand ? text(row, 'brand').toLowerCase() : '';
  return `${cat.toLowerCase()}|${brand}`;
}

function median(values: number[]): number | null {
  const nums = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function conservativeFallback(row: Row): number {
  const cat = `${text(row, 'category_parent')} ${text(row, 'category')} ${text(row, 'subcategory')}`.toLowerCase();
  if (cat.includes('coffee machine')) return 8500;
  if (cat.includes('coffee')) return 450;
  if (cat.includes('personal')) return 1800;
  if (cat.includes('small')) return 2500;
  if (cat.includes('kitchen')) return 2200;
  return 1500;
}

function appendCorrectionNote(current: unknown): string {
  const note = 'Estimated price assigned for catalog completeness; needs review.';
  const prior = typeof current === 'string' ? current.trim() : '';
  if (!prior) return note;
  if (prior.includes(note)) return prior;
  return `${prior}\n${note}`;
}

function roundPrice(value: number): number {
  if (value < 300) return Math.max(50, Math.round(value / 10) * 10);
  return Math.max(50, Math.round(value / 50) * 50);
}

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function writeAudit(rows: Row[], summary: Row): void {
  const dir = path.join(process.cwd(), 'reports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.writeFileSync(
    path.join(dir, `fill-missing-prices-safe-${stamp}.json`),
    JSON.stringify({ summary, rows }, null, 2),
  );
  const header = ['id', 'name', 'brand', 'category_parent', 'category', 'estimated_price', 'source', 'source_count', 'skipped_reason'];
  const lines = [
    header.join(','),
    ...rows.map((row) => header.map((h) => csvCell(row[h])).join(',')),
  ];
  fs.writeFileSync(path.join(dir, `fill-missing-prices-safe-${stamp}.csv`), lines.join('\n'));
}

async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const keyEnv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !keyEnv) throw new Error('Missing Supabase service credentials');

  const client = createClient(url, keyEnv, { auth: { persistSession: false, autoRefreshToken: false } });
  const rows = await fetchAll(client);
  const columns = new Set(Object.keys(rows[0] ?? {}));
  const priced = rows.filter((row) => priceOf(row) > 0 && !isInquiryOnly(row));
  const byCatBrand = new Map<string, number[]>();
  const byCat = new Map<string, number[]>();
  for (const row of priced) {
    const p = priceOf(row);
    const k1 = key(row, true);
    const k2 = key(row, false);
    byCatBrand.set(k1, [...(byCatBrand.get(k1) ?? []), p]);
    byCat.set(k2, [...(byCat.get(k2) ?? []), p]);
  }

  const missing = rows.filter(isMissingPrice);
  const auditRows: Row[] = [];
  let updated = 0;
  let skippedInquiry = 0;
  let skippedInactive = 0;
  const sourceCounts: Record<string, number> = {};
  const errors: string[] = [];

  for (const row of missing) {
    const id = text(row, 'id');
    const audit: Row = {
      id,
      name: text(row, 'name_en', 'name', 'name_ar'),
      brand: text(row, 'brand'),
      category_parent: text(row, 'category_parent'),
      category: text(row, 'category'),
      estimated_price: '',
      source: '',
      source_count: '',
      skipped_reason: '',
    };

    if (row.is_active === false || row.hidden === true || row.archived === true) {
      skippedInactive += 1;
      audit.skipped_reason = 'inactive_or_hidden';
      auditRows.push(audit);
      continue;
    }

    if (isInquiryOnly(row)) {
      skippedInquiry += 1;
      audit.skipped_reason = 'inquiry_or_spare_part';
      auditRows.push(audit);
      continue;
    }

    const catBrandValues = byCatBrand.get(key(row, true)) ?? [];
    const catValues = byCat.get(key(row, false)) ?? [];
    let source = 'fallback_category';
    let sourceCount = 0;
    let estimate = median(catBrandValues);
    if (estimate != null && catBrandValues.length >= 3) {
      source = 'same_category_brand_median';
      sourceCount = catBrandValues.length;
    } else {
      estimate = median(catValues);
      if (estimate != null && catValues.length >= 5) {
        source = 'same_category_median';
        sourceCount = catValues.length;
      } else {
        estimate = conservativeFallback(row);
        sourceCount = 0;
      }
    }

    const nextPrice = roundPrice(estimate);
    audit.estimated_price = nextPrice;
    audit.source = source;
    audit.source_count = sourceCount;
    sourceCounts[source] = (sourceCounts[source] ?? 0) + 1;
    auditRows.push(audit);

    if (!apply || !id) continue;
    const patch: Row = {};
    if (columns.has('price')) patch.price = nextPrice;
    if (columns.has('price_egp')) patch.price_egp = nextPrice;
    if (columns.has('pricing_warning')) patch.pricing_warning = true;
    if (columns.has('price_strategy')) patch.price_strategy = 'estimated';
    if (columns.has('needs_price')) patch.needs_price = true;
    if (columns.has('needs_review')) patch.needs_review = true;
    if (columns.has('correction_notes')) patch.correction_notes = appendCorrectionNote(row.correction_notes);
    const { error } = await client.from('products').update(patch).eq('id', id);
    if (error) errors.push(`${id}: ${error.message}`);
    else updated += 1;
  }

  const summary = {
    dryRun: !apply,
    totalProducts: rows.length,
    missingPriceRows: missing.length,
    updated,
    skippedInquiry,
    skippedInactive,
    sourceCounts,
    errors,
  };
  writeAudit(auditRows, summary);
  console.log(JSON.stringify(summary, null, 2));
  if (errors.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
