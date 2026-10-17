/**
 * Repairs category_parent / category / subclassification using classifyProductToTaxonomy.
 * Dry-run by default — pass --apply to write. Active products default; pass --all for every row.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  CANONICAL_PARENTS,
  classifyProductToTaxonomy,
} from '@/lib/catalog/canonicalTaxonomy';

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
    all: process.argv.includes('--all'),
  };
}

function parentDist(rows: Row[]): Record<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    const k = String(row.category_parent ?? '').trim() || '(empty)';
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(m.entries()).sort((a, b) => b[1] - a[1]));
}

function childDist(rows: Row[]): Record<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    const k = String(row.category ?? '').trim() || '(empty)';
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 80));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchProducts(client: any, activeOnly: boolean): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    let q = client
      .from('products')
      .select(
        'id, name, name_en, category, category_parent, subcategory, brand, model, description, description_en, is_active',
      )
      .range(from, from + pageSize - 1);
    if (activeOnly) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function sameTriple(
  row: Row,
  next: { category_parent: string; category: string; subcategory: string },
): boolean {
  const cp = String(row.category_parent ?? '').trim();
  const c = String(row.category ?? '').trim();
  const s = String(row.subcategory ?? '').trim();
  return (
    cp === next.category_parent.trim()
    && c === next.category.trim()
    && s === next.subcategory.trim()
  );
}

async function main() {
  parseEnvLocal();
  const { apply, all } = parseArgs();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchProducts(client, !all);
  const beforeSim = rows.map((r) => ({ ...r }));

  const changes: Array<{
    id: unknown;
    before: { category_parent: string; category: string; subcategory: string };
    after: { category_parent: string; category: string; subcategory: string };
    nameSnippet: string;
  }> = [];

  const errors: string[] = [];
  const suspiciousUnclassified: Array<{ id: unknown; reason: string }> = [];

  for (const row of rows) {
    const inferred = classifyProductToTaxonomy({
      name: String(row.name ?? ''),
      name_en: String(row.name_en ?? ''),
      category: String(row.category ?? ''),
      categoryParent: String(row.category_parent ?? ''),
      subcategory: String(row.subcategory ?? ''),
      brand: String(row.brand ?? ''),
      model: String(row.model ?? ''),
      description: String(row.description ?? row.description_en ?? ''),
    });
    const next = {
      category_parent: inferred.parent,
      category: inferred.child,
      subcategory: inferred.child,
    };
    if (sameTriple(row, next)) continue;

    changes.push({
      id: row.id,
      before: {
        category_parent: String(row.category_parent ?? '').trim(),
        category: String(row.category ?? '').trim(),
        subcategory: String(row.subcategory ?? '').trim(),
      },
      after: next,
      nameSnippet: `${String(row.name_en ?? row.name ?? '').slice(0, 80)}`,
    });

    if (
      inferred.parent === 'Kitchen Appliances'
      && inferred.child === 'Food Preparation'
      && !/\b(blend|mixer|kitchen|prep|processor|knife|cutter|vegetable)\b/i.test(
        `${row.name ?? ''} ${row.name_en ?? ''} ${row.category ?? ''}`,
      )
    ) {
      suspiciousUnclassified.push({
        id: row.id,
        reason: 'default_kitchen_fallback',
      });
    }
    if (!(CANONICAL_PARENTS as readonly string[]).includes(inferred.parent)) {
      suspiciousUnclassified.push({ id: row.id, reason: 'non_canonical_parent' });
    }
  }

  const afterRows = [...beforeSim];
  for (let i = 0; i < afterRows.length; i++) {
    const ch = changes.find((c) => c.id === afterRows[i].id);
    if (!ch) continue;
    afterRows[i] = {
      ...afterRows[i],
      category_parent: ch.after.category_parent,
      category: ch.after.category,
      subcategory: ch.after.subcategory,
    };
  }

  let updated = 0;
  if (apply) {
    const batchSize = 25;
    for (let i = 0; i < changes.length; i += batchSize) {
      const slice = changes.slice(i, i + batchSize);
      const outcomes = await Promise.all(
        slice.map(async (ch) => {
          const id = String(ch.id ?? '');
          if (!id) return false;
          const { error } = await client
            .from('products')
            .update({
              category_parent: ch.after.category_parent,
              category: ch.after.category,
              subcategory: ch.after.subcategory,
            })
            .eq('id', id);
          if (error) errors.push(`${id}: ${error.message}`);
          return !error;
        }),
      );
      updated += outcomes.filter(Boolean).length;
    }
  }

  const sampleChanges = changes.slice(0, 60);

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        scope: all ? 'all' : 'active_only',
        totalScanned: rows.length,
        changed: changes.length,
        unchanged: rows.length - changes.length,
        writesApplied: apply ? updated : 0,
        parentDistributionBefore: parentDist(beforeSim),
        parentDistributionAfter: parentDist(afterRows),
        childDistributionBefore: childDist(beforeSim),
        childDistributionAfter: childDist(afterRows),
        sampleChanges,
        suspiciousUnclassified: suspiciousUnclassified.slice(0, 80),
        errors,
      },
      null,
      2,
    ),
  );

  process.exit(errors.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
