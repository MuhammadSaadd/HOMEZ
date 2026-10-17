import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { resolveStorefrontPrimaryImageUrl } from '../src/lib/storefrontNormalize';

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

function isTruthy(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function isBriva(row: Row): boolean {
  return /\bbriva\b/i.test(`${text(row, 'brand')} ${text(row, 'name', 'name_en', 'name_ar')}`);
}

function imageLooksPlaceholder(url: string, row: Row): boolean {
  const lower = url.toLowerCase();
  if (!url.trim()) return true;
  if (lower.includes('placeholder')) return true;
  if (lower.includes('no-image') || lower.includes('missing-image')) return true;
  if (lower.includes('/logos/') || /(^|[/-])logo([._/-]|$)/i.test(lower)) return true;
  if (isBriva(row) && /briva[^/]*logo|logo[^/]*briva/i.test(lower)) return true;
  return false;
}

function hasUsableImage(row: Row): boolean {
  const primary = resolveStorefrontPrimaryImageUrl(row).trim();
  if (!primary || imageLooksPlaceholder(primary, row)) return false;
  return true;
}

function appendCorrectionNote(current: unknown): string {
  const note = 'Hidden from storefront because no usable product image was available; needs image review.';
  const prior = typeof current === 'string' ? current.trim() : '';
  if (!prior) return note;
  if (prior.includes(note)) return prior;
  return `${prior}\n${note}`;
}

function patchForRow(row: Row, columns: Set<string>): Row {
  const patch: Row = {};
  const briva = isBriva(row);
  if (columns.has('hidden')) patch.hidden = true;
  if (columns.has('needs_image')) patch.needs_image = true;
  if (columns.has('needs_review')) patch.needs_review = true;
  if (columns.has('activation_status')) patch.activation_status = 'review';
  if (columns.has('review_status')) patch.review_status = 'missing_image';
  if (columns.has('correction_notes')) patch.correction_notes = appendCorrectionNote(row.correction_notes);

  if (!briva) {
    if (columns.has('archived')) patch.archived = true;
    if (columns.has('is_active')) patch.is_active = false;
    if (columns.has('client_approved')) patch.client_approved = false;
  } else {
    if (columns.has('archived')) patch.archived = false;
    if (columns.has('client_approved')) patch.client_approved = false;
    if (columns.has('is_active')) patch.is_active = false;
  }
  return patch;
}

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function writeAudit(rows: Row[], summary: Row): void {
  const dir = path.join(process.cwd(), 'reports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.writeFileSync(
    path.join(dir, `hide-products-without-images-${stamp}.json`),
    JSON.stringify({ summary, rows }, null, 2),
  );
  const header = ['id', 'name', 'brand', 'category_parent', 'category', 'image', 'is_briva'];
  const lines = [
    header.join(','),
    ...rows.map((row) => [
      row.id,
      text(row, 'name_en', 'name', 'name_ar'),
      row.brand,
      row.category_parent,
      row.category,
      resolveStorefrontPrimaryImageUrl(row),
      isBriva(row),
    ].map(csvCell).join(',')),
  ];
  fs.writeFileSync(path.join(dir, `hide-products-without-images-${stamp}.csv`), lines.join('\n'));
}

async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing Supabase service credentials');

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const before = await fetchAll(client);
  const columns = new Set(Object.keys(before[0] ?? {}));
  const storefrontVisibleBefore = before.filter((row) =>
    row.is_active === true
    && row.client_approved === true
    && row.hidden !== true
    && row.archived !== true
    && Number(row.price ?? row.price_egp ?? 0) > 0
  ).length;
  const matched = before.filter((row) => !hasUsableImage(row));

  let updated = 0;
  const errors: string[] = [];
  for (const row of matched) {
    if (!apply) continue;
    const id = text(row, 'id');
    if (!id) continue;
    const { error } = await client.from('products').update(patchForRow(row, columns)).eq('id', id);
    if (error) errors.push(`${id}: ${error.message}`);
    else updated += 1;
  }

  const after = apply ? await fetchAll(client) : before;
  const remainingNoImageVisible = after.filter((row) =>
    !hasUsableImage(row)
    && row.is_active === true
    && row.client_approved === true
    && row.hidden !== true
    && row.archived !== true
  ).length;

  const summary = {
    dryRun: !apply,
    totalProducts: before.length,
    storefrontVisibleBefore,
    matchedNoUsableImage: matched.length,
    brivaMatched: matched.filter(isBriva).length,
    nonBrivaMatched: matched.filter((row) => !isBriva(row)).length,
    updated,
    remainingNoImageVisible,
    errors,
  };
  writeAudit(matched, summary);
  console.log(JSON.stringify(summary, null, 2));
  if (errors.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
