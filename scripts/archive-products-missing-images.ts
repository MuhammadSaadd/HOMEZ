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
async function fetchAll(client: any, table: string): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from(table).select('*').range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function trimImage(row: Row): string {
  return `${row.image ?? row.image_url ?? ''}`.trim();
}

/** True when storefront should hide / treat as merchandising blocker */
function isBadOrPlaceholderImage(im: string): boolean {
  if (!im.trim()) return true;
  const lower = im.toLowerCase();
  if (lower.includes('placeholder')) return true;
  if (lower.includes('/logos/') || /\/[^/]*logo[^/]*\.(webp|png|jpg|jpeg)(\?|$)/i.test(lower)) return true;
  return false;
}

function isManualProtect(row: Row): boolean {
  return row.manual_upload_required === true || row.manualUploadRequired === true;
}

async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const [products, orderItems] = await Promise.all([fetchAll(client, 'products'), fetchAll(client, 'order_items')]);
  const ordered = new Set(
    orderItems.map((oi) => String(oi.product_id ?? oi.productId ?? '')).filter(Boolean),
  );

  const sampleMatched: Row[] = [];
  const errors: string[] = [];
  let skippedOrdered = 0;
  const matched: Row[] = [];

  const firstRowCols = Object.keys(products[0] ?? {});
  const hasClientApproved = firstRowCols.includes('client_approved');
  const hasArchived = firstRowCols.includes('archived');
  const hasNeedsReview = firstRowCols.includes('needs_review');

  for (const row of products) {
    const id = String(row.id ?? '');
    if (!id) continue;
    if (row.is_active === false) continue;

    const im = trimImage(row);
    const needsImg = row.needs_image === true || row.needsImage === true;
    const badImg = needsImg || isBadOrPlaceholderImage(im);

    if (!badImg) continue;

    if (ordered.has(id)) {
      skippedOrdered += 1;
      continue;
    }
    if (isManualProtect(row)) continue;

    matched.push(row);
    if (sampleMatched.length < 15) sampleMatched.push(row);
  }

  let archived = 0;

  for (const row of matched) {
    const id = String(row.id ?? '');
    if (!apply) continue;

    const patch: Record<string, unknown> = { is_active: false };
    if (hasClientApproved) patch.client_approved = false;
    if (hasArchived) patch.archived = true;
    if (hasNeedsReview) patch.needs_review = true;

    const { error } = await client.from('products').update(patch).eq('id', id);
    if (error) errors.push(`${id}: ${error.message}`);
    else archived += 1;
  }

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        totalMatched: matched.length,
        archived,
        skippedOrdered,
        sampleMatched: sampleMatched.map((r) => ({
          id: r.id,
          name: r.name_en ?? r.name ?? null,
          image: trimImage(r) || null,
          needs_image: r.needs_image ?? r.needsImage ?? null,
        })),
        errors,
      },
      null,
      2,
    ),
  );

  if (errors.length) process.exit(1);
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
