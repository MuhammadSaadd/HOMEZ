import 'server-only';

import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CSV_MAX_BYTES,
  DB_PRODUCT_COLUMNS,
  DB_VARIANT_COLUMNS,
  planImport,
  type CategoryRef,
  type DbProduct,
  type DbVariant,
  type ImportPlan,
} from '@/lib/catalogImport';

export function productImagePrefix(): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  return base ? `${base}/storage/v1/object/public/product-media/` : '';
}

export type CatalogForIo = { products: DbProduct[]; categories: CategoryRef[]; variants: DbVariant[] };

export async function loadCatalogForIo(admin: SupabaseClient): Promise<CatalogForIo> {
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
  const live = new Set(products.map((p) => p.id));
  const variants: DbVariant[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('product_variants')
      .select(DB_VARIANT_COLUMNS)
      .eq('is_active', true)
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error('colors read failed');
    variants.push(...((data ?? []) as unknown as DbVariant[]).filter((v) => live.has(v.product_id)));
    if (!data || data.length < 1000) break;
  }
  return { products, categories: (cats ?? []) as CategoryRef[], variants };
}

/** Binds a confirmation to the exact operations and the product/color versions they were computed from. */
export function planFingerprint(plan: ImportPlan, products: DbProduct[], variants: DbVariant[] = []): string {
  const touched = new Set(plan.ops.flatMap((o) => [o.id, o.parent_id]).filter(Boolean));
  const versions = [...products, ...variants].filter((p) => touched.has(p.id)).map((p) => `${p.id}:${p.updated_at}`).sort();
  return createHash('sha256').update(JSON.stringify({ ops: plan.ops, versions })).digest('hex');
}

export function readCsvBody(body: unknown): { csv: string; filename: string } | { error: string } {
  const b = body as { csv?: unknown; filename?: unknown } | null;
  if (!b || typeof b.csv !== 'string' || !b.csv.trim()) return { error: 'Choose a CSV file to upload.' };
  if (Buffer.byteLength(b.csv, 'utf8') > CSV_MAX_BYTES) return { error: 'The CSV file is larger than 2 MB.' };
  const filename = typeof b.filename === 'string' ? b.filename.replace(/[^\w.\- ]+/g, '').slice(0, 120) : 'upload.csv';
  return { csv: b.csv, filename };
}

export function planFor(csv: string, catalog: CatalogForIo): ImportPlan {
  return planImport(csv, catalog.products, catalog.categories, { imagePrefix: productImagePrefix() }, catalog.variants);
}
