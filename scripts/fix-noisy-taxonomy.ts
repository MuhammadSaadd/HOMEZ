/**
 * Finds active products whose category / category_parent / subcategory look promotional
 * or payment/source-like, then derives clean retail taxonomy from name + brand + model
 * and cleaned legacy strings. Does not modify products unless --apply.
 */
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
    const val = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

function parseArgs() {
  return { apply: process.argv.includes('--apply') };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAllActiveMinimal(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client
      .from('products')
      .select('id, category, category_parent, subcategory, name_en, name, brand, model, is_active')
      .eq('is_active', true)
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

/** Listed promotional / payment / vague patterns (case-insensitive). */
function fieldLooksNoisy(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  const low = t.toLowerCase();

  if (low.includes('banque misr')) return true;
  if (low.includes('installment')) return true;
  if (/\boffers?\b/i.test(t)) return true;
  if (low.includes('anniversary')) return true;
  if (low.includes('campaign')) return true;
  if (low.includes('new year')) return true;
  if (/\bbanks?\b/i.test(low)) return true;
  if (low.includes('payment')) return true;
  if (low.includes('unknown')) return true;

  return false;
}

/** Strip same concepts from legacy blobs before inference (broader phrases allowed). */
const NOISE_REPLACE_RES: RegExp[] = [
  /banque\s*misr/gi,
  /install(?:ment)?s?\b[^\n,/|]*/gi,
  /\boffers?\b/gi,
  /anniversary/gi,
  /campaigns?\b/gi,
  /new\s*years?\b/gi,
  /\bbanks?\b/gi,
  /\bpayments?\b/gi,
  /\bunknown\b/gi,
];

function scrubMarketingTokens(s: string): string {
  let t = s;
  for (const re of NOISE_REPLACE_RES) t = t.replace(re, ' ');
  return t.replace(/[,|/]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildInferenceContext(row: Row): string {
  const name = scrubMarketingTokens(`${row.name_en ?? ''} ${row.name ?? ''}`);
  const brand = scrubMarketingTokens(`${row.brand ?? ''}`);
  const model = scrubMarketingTokens(`${row.model ?? ''}`);
  const legacy = scrubMarketingTokens(
    `${row.category ?? ''} ${row.category_parent ?? ''} ${row.subcategory ?? ''}`,
  );
  return [name, brand, model, legacy].filter(Boolean).join(' · ');
}

function deriveCleanTaxonomy(row: Row): { category_parent: string; category: string; subcategory: string } {
  const ctx = buildInferenceContext(row);
  const legacyCategory = scrubMarketingTokens(String(row.category ?? ''));
  const legacySub = scrubMarketingTokens(String(row.subcategory ?? ''));
  const legacyParent = scrubMarketingTokens(String(row.category_parent ?? ''));

  const { parent, child } = normalizeCatalogCategory({
    category: [legacyCategory, legacySub, legacyParent].filter(Boolean).join(' ') || ctx,
    subcategory: legacySub || legacyCategory || undefined,
    name: ctx,
  });

  return {
    category_parent: parent,
    category: child,
    subcategory: child,
  };
}

function sameTaxonomy(a: Row, b: { category_parent: string; category: string; subcategory: string }): boolean {
  const cp = String(a.category_parent ?? '').trim();
  const c = String(a.category ?? '').trim();
  const s = String(a.subcategory ?? '').trim();
  return cp === b.category_parent.trim() && c === b.category.trim() && s === b.subcategory.trim();
}

function categoryDistribution(rows: Row[]): Record<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = String(row.category ?? '').trim() || '(empty)';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 45));
}

async function main() {
  parseEnvLocal();
  const { apply } = parseArgs();
  const dryRun = !apply;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchAllActiveMinimal(client);

  const matched: Row[] = [];
  const changes: Array<{
    id: unknown;
    before: { category: string | null; category_parent: string | null; subcategory: string | null };
    after: { category: string; category_parent: string; subcategory: string };
  }> = [];

  for (const row of rows) {
    const cat = String(row.category ?? '').trim();
    const cp = String(row.category_parent ?? '').trim();
    const sub = String(row.subcategory ?? '').trim();
    const noisy =
      fieldLooksNoisy(cat) ||
      fieldLooksNoisy(cp) ||
      fieldLooksNoisy(sub);
    if (!noisy) continue;

    matched.push(row);
    const next = deriveCleanTaxonomy(row);
    if (sameTaxonomy(row, next)) continue;

    changes.push({
      id: row.id ?? null,
      before: {
        category: cat || null,
        category_parent: cp || null,
        subcategory: sub || null,
      },
      after: next,
    });
  }

  const simulatedRows: Row[] = rows.map((row) => {
    const hit = changes.find((c) => c.id === row.id);
    if (!hit) return row;
    return {
      ...row,
      category: hit.after.category,
      category_parent: hit.after.category_parent,
      subcategory: hit.after.subcategory,
    };
  });

  const errors: string[] = [];
  let updated = 0;

  if (apply) {
    for (const ch of changes) {
      const id = String(ch.id ?? '');
      if (!id) continue;
      const { error } = await client
        .from('products')
        .update({
          category: ch.after.category,
          category_parent: ch.after.category_parent,
          subcategory: ch.after.subcategory,
        })
        .eq('id', id);
      if (error) errors.push(`${id}: ${error.message}`);
      else updated += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun,
        activeScanned: rows.length,
        noisyFieldMatches: matched.length,
        proposedChanges: changes.length,
        updated: apply ? updated : 0,
        distributionCategoryBeforeTop: categoryDistribution(rows),
        distributionCategoryAfterSimulatedTop: categoryDistribution(simulatedRows),
        sampleChanges: changes.slice(0, 40),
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
