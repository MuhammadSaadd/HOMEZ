/**
 * Normalize known brand spellings / mojibake in-place. No row deletes.
 * Denied/supplier-noise brands are blanked client-side anyway; we optionally soft-hide noisy rows here.
 *
 *   npx tsx scripts/normalize-brands.ts
 *   npx tsx scripts/normalize-brands.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { sanitizeBrandForStore, isDeniedPublicBrand } from '@/lib/brandDisplay';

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

const BRAND_REPLACE: [RegExp, string][] = [
  [/^de\s*â€™?\s*longhi$/i, 'De’Longhi'],
  [/^delonghi$/i, 'De’Longhi'],
  [/^de\s*'?\s*longhi$/i, 'De’Longhi'],
  [/^tosh?ibah$/i, ''],
  [/^\s*tornado\s*h\s*$/i, ''],
];

function canonicalBrand(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  for (const [re, rep] of BRAND_REPLACE) {
    if (re.test(t)) return rep.trim() === '' ? '' : rep;
  }
  const s = sanitizeBrandForStore(t);
  return s;
}

async function main() {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url?.trim() || !key?.trim()) {
    console.error('Missing Supabase URL or service role.');
    process.exit(1);
  }
  const client = createClient(url, key);
  let from = 0;
  const page = 600;
  const counts = { scanned: 0, wouldUpdate: 0, updated: 0, suppressed: 0 };
  const samples: Record<string, string[]> = { beforeAfter: [] };

  for (;;) {
    const { data, error } = await client.from('products').select('id,brand,hidden').range(from, from + page - 1);
    if (error) {
      console.error(error.message);
      process.exit(1);
    }
    const rows = data ?? [];
    if (!rows.length) break;

    for (const row of rows as { id: string; brand: string | null; hidden?: boolean }[]) {
      counts.scanned += 1;
      const b = typeof row.brand === 'string' ? row.brand : '';
      if (!b.trim()) continue;
      const next = canonicalBrand(b);
      if (next == null) continue;
      const hide = isDeniedPublicBrand(b) || next === '';
      const payload: Record<string, unknown> = {};
      if (hide) {
        payload.brand = '';
        if ('hidden' in row) payload.hidden = true;
        counts.suppressed += 1;
      } else if (next !== b) {
        payload.brand = next;
      } else {
        continue;
      }
      counts.wouldUpdate += 1;
      if (samples.beforeAfter.length < 30) {
        samples.beforeAfter.push(`${row.id}: "${b}" → "${payload.brand ?? next}"`);
      }

      if (apply && Object.keys(payload).length) {
        const u = await client.from('products').update(payload).eq('id', row.id);
        if (!u.error) counts.updated += 1;
      }
    }
    from += page;
    if (rows.length < page) break;
  }

  const report = {
    dryRun: !apply,
    ...counts,
    samples,
  };
  fs.writeFileSync(path.join(process.cwd(), 'normalize-brands-audit.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
