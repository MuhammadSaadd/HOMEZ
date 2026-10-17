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
  const args = process.argv.slice(2);
  return {
    apply: args.includes('--apply'),
    bumpZeroStock: args.includes('--bump-zero-stock'),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- script client from createClient varies by Supabase generics
async function fetchAllProducts(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from('products').select('*').range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function isActive(row: Row): boolean {
  return row.is_active !== false;
}

function stockValue(row: Row): number {
  const v = Number(row.stock ?? row.stock_count ?? 0);
  return Number.isFinite(v) ? v : 0;
}

/** Deterministic 4–7 inclusive from product id */
function deterministicStock(id: string): number {
  let n = 0;
  for (let i = 0; i < id.length; i += 1) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return 4 + (n % 4);
}

async function main() {
  parseEnvLocal();
  const { apply, bumpZeroStock } = parseArgs();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchAllProducts(client);
  const errors: string[] = [];
  const sampleUpdates: { id: unknown; before: number; after: number }[] = [];

  let totalMatched = 0;
  /** Active rows that would receive a new stock level (excluding unchanged 4–7 matches and optional zero-stock skip). */
  let updated = 0;

  const toUpdate: { id: string; nextStock: number; before: number }[] = [];

  for (const row of rows) {
    const id = String(row.id ?? '');
    if (!id) continue;
    if (!isActive(row)) continue;

    totalMatched += 1;
    const before = stockValue(row);
    if (!bumpZeroStock && before <= 0) continue;

    const nextStock = deterministicStock(id);
    if (nextStock === before) continue;

    toUpdate.push({ id, nextStock, before });
  }

  let sampleTaken = 0;
  for (const u of toUpdate) {
    if (sampleTaken < 12) {
      sampleUpdates.push({ id: u.id, before: u.before, after: u.nextStock });
      sampleTaken += 1;
    }
    if (!apply) continue;
    const { error } = await client.from('products').update({ stock: u.nextStock }).eq('id', u.id);
    if (error) errors.push(`${u.id}: ${error.message}`);
    else updated += 1;
  }

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        totalActiveEligible: totalMatched,
        totalMatched: toUpdate.length,
        updated,
        bumpZeroStock,
        sampleUpdates,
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
