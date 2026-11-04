import 'server-only';

import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CSV_MAX_BYTES, DB_PRODUCT_COLUMNS, planImport, type CategoryRef, type DbProduct, type ImportPlan } from '@/lib/catalogImport';

export function productImagePrefix(): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return base ? `${base}/storage/v1/object/public/product-media/` : '';
}

export async function loadCatalogForIo(admin: SupabaseClient): Promise<{ products: DbProduct[]; categories: CategoryRef[] }> {
  const products: DbProduct[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('products')
      .select(DB_PRODUCT_COLUMNS)
      .is('deleted_at', null)
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error('catalog read failed');
    products.push(...((data ?? []) as unknown as DbProduct[]));
    if (!data || data.length < 1000) break;
  }
  const { data: cats, error: catErr } = await admin.from('categories').select('slug,name_en,parent_slug,is_active');
  if (catErr) throw new Error('categories read failed');
  return { products, categories: (cats ?? []) as CategoryRef[] };
}

/** Binds a confirmation to the exact operations and the product versions they were computed from. */
export function planFingerprint(plan: ImportPlan, products: DbProduct[]): string {
  const touched = new Set(plan.ops.map((o) => o.id).filter(Boolean));
  const versions = products.filter((p) => touched.has(p.id)).map((p) => `${p.id}:${p.updated_at}`).sort();
  return createHash('sha256').update(JSON.stringify({ ops: plan.ops, versions })).digest('hex');
}

export function readCsvBody(body: unknown): { csv: string; filename: string } | { error: string } {
  const b = body as { csv?: unknown; filename?: unknown } | null;
  if (!b || typeof b.csv !== 'string' || !b.csv.trim()) return { error: 'Choose a CSV file to upload.' };
  if (Buffer.byteLength(b.csv, 'utf8') > CSV_MAX_BYTES) return { error: 'The CSV file is larger than 2 MB.' };
  const filename = typeof b.filename === 'string' ? b.filename.replace(/[^\w.\- ]+/g, '').slice(0, 120) : 'upload.csv';
  return { csv: b.csv, filename };
}

export function planFor(csv: string, catalog: { products: DbProduct[]; categories: CategoryRef[] }): ImportPlan {
  return planImport(csv, catalog.products, catalog.categories, { imagePrefix: productImagePrefix() });
}
