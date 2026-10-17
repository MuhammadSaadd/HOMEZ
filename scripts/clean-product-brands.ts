import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isDeniedPublicBrand } from '@/lib/brandDisplay';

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
  return {
    apply: process.argv.includes('--apply'),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAllProducts(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from('products').select('id, brand, is_active').range(from, from + pageSize - 1);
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

function bucketLabel(raw: string): string {
  const b = raw.trim();
  if (!b) return '(empty)';
  if (isDeniedPublicBrand(b)) return '(denylisted)';
  return b;
}

function topBuckets(rows: Row[]): Record<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    const raw = String(row.brand ?? '');
    const k = bucketLabel(raw);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  const sortedPairs = Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 40);
  return Object.fromEntries(sortedPairs);
}

async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchAllProducts(client);
  const errors: string[] = [];

  const activeRows = rows.filter(isActive);

  interface Change {
    id: string;
    before: string | null;
    after: string | null;
  }

  const changes: Change[] = [];

  for (const row of rows) {
    const id = String(row.id ?? '');
    const rawBrand = String(row.brand ?? '').trim();
    if (!id) continue;

    let nextVal: string | null = rawBrand;
    if (!rawBrand || isDeniedPublicBrand(rawBrand)) {
      nextVal = null;
    }

    const cleared = rawBrand !== (nextVal ?? '');

    if (cleared) {
      changes.push({ id, before: rawBrand || null, after: nextVal });

      if (apply) {
        const { error } = await client.from('products').update({ brand: nextVal }).eq('id', id);
        if (error) errors.push(`${id}: ${error.message}`);
      }
    }
  }

  const afterSimRows = rows.map((r) => {
    const id = String(r.id ?? '');
    const hit = changes.find((c) => c.id === id);
    const nextBrand =
      hit && hit.after === null ? null : hit && hit.after !== null ? hit.after : r.brand;
    return { ...r, brand: nextBrand };
  });

  const sampleChanges = changes.slice(0, 25).map((c) => ({ id: c.id, before: c.before, after: c.after }));

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        totalProducts: rows.length,
        activeProducts: activeRows.length,
        clearedOrNormalizedCount: changes.length,
        distributionActiveBeforeTop: topBuckets(activeRows),
        distributionActiveAfterSimTop: topBuckets(afterSimRows.filter(isActive)),
        sampleChanges,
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
