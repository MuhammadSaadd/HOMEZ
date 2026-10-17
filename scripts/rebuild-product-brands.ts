/**
 * Cleans / infers manufacturer brand from product name. Dry-run default; --apply writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isDeniedPublicBrand, sanitizeBrandForStore } from '@/lib/brandDisplay';
import { inferBrandFromTitle } from '@/lib/catalog/brandNormalizer';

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

function bucketBrand(rows: Row[], activeOnly: boolean): Record<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    if (activeOnly && row.is_active === false) continue;
    const raw = String(row.brand ?? '').trim();
    const k = !raw ? '(empty)' : isDeniedPublicBrand(raw) ? '(denylisted)' : raw;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 50));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll(client: any): Promise<Row[]> {
  const out: Row[] = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await client.from('products').select('id, name, name_en, brand, is_active').range(from, from + pageSize - 1);
    if (error) throw error;
    const chunk = (data ?? []) as Row[];
    out.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

async function main() {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchAll(client);

  interface Ch {
    id: string;
    before: string | null;
    after: string | null;
    reason: string;
  }
  const changes: Ch[] = [];
  const errors: string[] = [];

  for (const row of rows) {
    const id = String(row.id ?? '');
    if (!id) continue;
    const raw = String(row.brand ?? '').trim();
    const nameBlob = `${row.name_en ?? ''} ${row.name ?? ''}`;

    let next: string | null = sanitizeBrandForStore(raw) || null;
    if (!next || isDeniedPublicBrand(raw)) {
      next = sanitizeBrandForStore(inferBrandFromTitle(nameBlob) ?? '') || null;
      if (next && isDeniedPublicBrand(next)) next = null;
    }
    let reason = 'keep';
    if (!raw.length || isDeniedPublicBrand(raw)) reason = 'infer_from_name';
    else if (sanitizeBrandForStore(raw) !== raw) reason = 'sanitize';

    if ((raw || '') !== (next ?? '')) {
      changes.push({ id, before: raw || null, after: next, reason });
    }
  }

  /* Simulated after-distribution */
  const simRows = rows.map((row) => {
    const ch = changes.find((c) => c.id === String(row.id ?? ''));
    if (!ch) return row;
    return { ...row, brand: ch.after };
  });

  let updated = 0;
  if (apply) {
    const batchSize = 25;
    for (let i = 0; i < changes.length; i += batchSize) {
      const slice = changes.slice(i, i + batchSize);
      const outcomes = await Promise.all(
        slice.map(async (ch) => {
          const { error } = await client.from('products').update({ brand: ch.after }).eq('id', ch.id);
          if (error) errors.push(`${ch.id}: ${error.message}`);
          return !error;
        }),
      );
      updated += outcomes.filter(Boolean).length;
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        totalScanned: rows.length,
        changed: changes.length,
        brandDistributionBefore: bucketBrand(rows, true),
        brandDistributionAfter: bucketBrand(simRows, true),
        sampleChanges: changes.slice(0, 60),
        writesApplied: apply ? updated : 0,
        errors,
      },
      null,
      2,
    ),
  );

  if (apply && changes.length) {
    const afterRows = await fetchAll(client);
    const dist = bucketBrand(afterRows, true);
    // eslint-disable-next-line no-console -- append verification block for CI
    console.log(JSON.stringify({ brandDistributionAfterDb: dist }, null, 2));
  }

  process.exit(errors.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
