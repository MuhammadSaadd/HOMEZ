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

async function fetchAllActive(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from('products').select('*').eq('is_active', true).range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function distribution(rows: Row[]): Record<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const cat = String(row.category ?? '').trim() || 'Uncategorized';
    map.set(cat, (map.get(cat) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 30));
}

async function main() {
  parseEnvLocal();
  const { dryRun } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);

  const rows = await fetchAllActive(client);
  const before = distribution(rows);
  const sample: Array<Record<string, unknown>> = [];
  let repaired = 0;

  for (const row of rows) {
    const currentCategory = String(row.category ?? '').trim();
    const currentSub = String(row.subcategory ?? '').trim();
    const looksInvalid = !currentCategory || currentCategory.toLowerCase() === 'uncategorized';
    if (!looksInvalid) continue;

    const normalized = normalizeCatalogCategory({
      category: currentCategory || String(row.category_parent ?? ''),
      subcategory: currentSub,
      name: String(row.name_en ?? row.name ?? ''),
    });
    repaired += 1;
    if (sample.length < 15) {
      sample.push({
        id: row.id ?? null,
        before: { category: currentCategory || null, subcategory: currentSub || null },
        after: { category: normalized.child, subcategory: normalized.child, category_parent: normalized.parent },
      });
    }
    if (!dryRun && row.id) {
      await client.from('products').update({
        category: normalized.child,
        subcategory: normalized.child,
        category_parent: normalized.parent,
      }).eq('id', row.id as string);
    }
  }

  const afterRows = dryRun
    ? rows.map((row) => {
        const cat = String(row.category ?? '').trim();
        if (cat && cat.toLowerCase() !== 'uncategorized') return row;
        const normalized = normalizeCatalogCategory({
          category: cat || String(row.category_parent ?? ''),
          subcategory: String(row.subcategory ?? ''),
          name: String(row.name_en ?? row.name ?? ''),
        });
        return { ...row, category: normalized.child };
      })
    : await fetchAllActive(client);

  console.log(JSON.stringify({
    dryRun,
    activeScanned: rows.length,
    repaired,
    distributionBefore: before,
    distributionAfter: distribution(afterRows),
    sampleRepairs: sample,
  }, null, 2));
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});

