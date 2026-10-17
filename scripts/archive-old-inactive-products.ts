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
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  return {
    dryRun: !args.includes('--apply'),
    allowDelete: args.includes('--delete'),
  };
}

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

async function main() {
  parseEnvLocal();
  const { dryRun, allowDelete } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);
  const products = await fetchAll(client, 'products');
  const orderItems = await fetchAll(client, 'order_items');
  const ordered = new Set(orderItems.map((x) => String(x.product_id ?? '')).filter(Boolean));
  const cols = new Set(Object.keys((products[0] ?? {}) as Row));

  const matched: Row[] = [];
  let skippedOrdered = 0;
  for (const row of products) {
    const id = String(row.id ?? '');
    if (!id) continue;
    const active = !!row.is_active;
    const approved = !!row.client_approved;
    const ref = `${row.reference_source ?? ''} ${row.reference_url ?? ''}`.toLowerCase();
    const imported = ref.includes('raya') || ref.includes('cafelax') || ref.includes('rayashop.com') || ref.includes('cafelax.com');
    const image = `${row.image ?? ''} ${row.image_url ?? ''}`.trim();
    const looksOld = !image || image.includes('placeholder') || String(row.name_en ?? row.name ?? '').toLowerCase().includes('demo');
    if (active) continue;
    if (approved) continue;
    if (imported) continue;
    if (!looksOld) continue;
    if (ordered.has(id)) {
      skippedOrdered += 1;
      continue;
    }
    matched.push(row);
  }

  let archived = 0;
  let deleted = 0;
  for (const row of matched) {
    const id = String(row.id ?? '');
    if (dryRun) continue;
    if (allowDelete) {
      const { error } = await client.from('products').delete().eq('id', id);
      if (!error) deleted += 1;
      continue;
    }
    if (cols.has('archived')) {
      const { error } = await client.from('products').update({ archived: true }).eq('id', id);
      if (!error) archived += 1;
    }
  }

  const distMap = new Map<string, number>();
  for (const row of matched) {
    const keyCat = typeof row.category === 'string' && row.category ? row.category : 'Uncategorized';
    distMap.set(keyCat, (distMap.get(keyCat) ?? 0) + 1);
  }

  console.log(
    JSON.stringify(
      {
        dryRun,
        totalMatched: matched.length,
        skippedOrdered,
        archived,
        deleted,
        sampleMatched: matched.slice(0, 15).map((row) => ({
          id: row.id ?? null,
          name: row.name_en ?? row.name ?? null,
          category: row.category ?? null,
          image: row.image ?? row.image_url ?? null,
        })),
        categoryDistribution: Object.fromEntries(Array.from(distMap.entries()).sort((a, b) => b[1] - a[1])),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});
