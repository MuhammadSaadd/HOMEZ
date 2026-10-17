import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { normalizeCatalogCategory } from '@/lib/catalog/categoryNormalizer';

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
  return { dryRun: !process.argv.slice(2).includes('--apply') };
}

async function fetchAllProducts(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await client.from('products').select('*').range(from, to);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

async function probeColumns(client: any): Promise<Set<string>> {
  const { data, error } = await client.from('products').select('*').limit(1);
  if (error) throw error;
  const row = (data?.[0] ?? {}) as Row;
  return new Set(Object.keys(row));
}

function distribution(rows: Row[]): Record<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = typeof row.category === 'string' && row.category.trim() ? row.category.trim() : 'Uncategorized';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 40));
}

async function main() {
  parseEnvLocal();
  const { dryRun } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);
  const columns = await probeColumns(client);
  const rows = await fetchAllProducts(client);
  const before = distribution(rows);

  let changed = 0;
  let unchanged = 0;
  const sampleChanges: Array<Record<string, unknown>> = [];

  for (const row of rows) {
    const normalized = normalizeCatalogCategory({
      category: typeof row.category === 'string' ? row.category : null,
      subcategory: typeof row.subcategory === 'string' ? row.subcategory : null,
      name: typeof row.name_en === 'string' ? row.name_en : typeof row.name === 'string' ? row.name : null,
    });
    const nextCategory = normalized.parent;
    const currentCategory = typeof row.category === 'string' ? row.category : '';
    const currentSubcategory = typeof row.subcategory === 'string' ? row.subcategory : '';
    const nextSub = normalized.child;
    if (currentCategory === nextCategory && currentSubcategory === nextSub) {
      unchanged += 1;
      continue;
    }
    changed += 1;
    if (sampleChanges.length < 20) {
      sampleChanges.push({
        id: row.id ?? null,
        before: { category: currentCategory, subcategory: currentSubcategory },
        after: { category: nextCategory, subcategory: nextSub, parent: normalized.parent },
      });
    }
    if (!dryRun && row.id) {
      const payload: Row = {
          category: nextCategory,
        subcategory: nextSub,
      };
      if (columns.has('category_parent')) payload.category_parent = normalized.parent;
      await client
        .from('products')
        .update(payload)
        .eq('id', row.id as string);
    }
  }

  const afterRows = dryRun
    ? rows.map((row) => {
        const normalized = normalizeCatalogCategory({
          category: typeof row.category === 'string' ? row.category : null,
          subcategory: typeof row.subcategory === 'string' ? row.subcategory : null,
          name: typeof row.name_en === 'string' ? row.name_en : typeof row.name === 'string' ? row.name : null,
        });
        return { ...row, category: normalized.parent, subcategory: normalized.child };
      })
    : await fetchAllProducts(client);

  console.log(
    JSON.stringify(
      {
        dryRun,
        totalScanned: rows.length,
        changed,
        unchanged,
        categoryDistributionBefore: before,
        categoryDistributionAfter: distribution(afterRows),
        sampleChanges,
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
