/**
 * Populate product_images from Supabase Storage folders for imported products.
 *
 * Targets image URLs under products/raya-import/… and products/cafelax-import/…
 *
 * Default: dry-run. Use SUPABASE_SERVICE_ROLE_KEY for inserts (RLS). --apply persists.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

const DEFAULT_BUCKET = 'public-assets';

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

async function fetchAllProducts(client: SupabaseClient): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from('products').select('id,image,image_url').range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

async function tableExists(client: SupabaseClient, tableName: string): Promise<boolean> {
  const { error } = await client.from(tableName).select('product_id').limit(0);
  if (!error) return true;
  const code = (error as { code?: string }).code;
  return code !== '42P01';
}

function extractStoragePrefix(raw: string): string | null {
  const trimmed = raw.trim();
  const raya = trimmed.match(/\/products\/raya-import\/([^/?#]+)/i);
  if (raya?.[1]) return `products/raya-import/${raya[1]}`;
  const cafe = trimmed.match(/\/products\/cafelax-import\/([^/?#]+)/i);
  if (cafe?.[1]) return `products/cafelax-import/${cafe[1]}`;
  return null;
}

function publicUrlsForPrefix(bucket: string, prefix: string, filenames: string[], supabasePublicUrl: string): string[] {
  const base = `${supabasePublicUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${prefix}`;
  return filenames.map((name) => `${base}/${name}`);
}

async function listImagesInFolder(
  client: SupabaseClient,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const { data, error } = await client.storage.from(bucket).list(prefix, {
    limit: 200,
    sortBy: { column: 'name', order: 'asc' },
  });
  if (error) return [];
  const items = (data ?? []).filter((x) => x.name && /\.(png|jpe?g|webp)$/i.test(x.name));
  return items.map((x) => x.name as string).sort((a, b) => {
    const na = parseInt(/^(\d+)\./.exec(a)?.[1] ?? '', 10);
    const nb = parseInt(/^(\d+)\./.exec(b)?.[1] ?? '', 10);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

async function main(): Promise<void> {
  parseEnvLocal();
  const { dryRun } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const bucket = DEFAULT_BUCKET;

  const exists = await tableExists(client, 'product_images');
  if (!exists) {
    console.log(
      JSON.stringify(
        {
          dryRun,
          productsScanned: 0,
          galleriesFound: 0,
          rowsInserted: 0,
          skipped: 0,
          errors: 0,
          sampleGalleryRows: [],
          message: 'Table product_images does not exist. Apply reports/launch_sql_required.sql first.',
        },
        null,
        2,
      ),
    );
    return;
  }

  const summary = {
    dryRun,
    productsScanned: 0,
    galleriesFound: 0,
    rowsInserted: 0,
    skipped: 0,
    errors: 0,
    sampleGalleryRows: [] as Array<{ product_id: string; prefix: string; urls: string[] }>,
  };

  const products = await fetchAllProducts(client);

  const target = products.filter((row) => {
    const img = `${row.image ?? ''} ${row.image_url ?? ''}`;
    return img.includes('/products/raya-import/') || img.includes('/products/cafelax-import/');
  });
  summary.productsScanned = target.length;

  for (const row of target) {
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id) {
      summary.skipped += 1;
      continue;
    }

    const primary = typeof row.image === 'string' && row.image.trim() ? row.image : String(row.image_url ?? '');
    const prefix = extractStoragePrefix(primary);
    if (!prefix) {
      summary.skipped += 1;
      continue;
    }

    const names = await listImagesInFolder(client, bucket, prefix);
    const urls = publicUrlsForPrefix(bucket, prefix, names, url);
    if (urls.length <= 1) {
      summary.skipped += 1;
      continue;
    }

    summary.galleriesFound += 1;
    if (summary.sampleGalleryRows.length < 10) {
      summary.sampleGalleryRows.push({ product_id: id, prefix, urls: urls.slice(0, 5) });
    }

    const { data: existing, error: existingError } = await client.from('product_images').select('image_url').eq('product_id', id);

    if (existingError) {
      summary.errors += 1;
      continue;
    }

    const existingSet = new Set(((existing ?? []) as Row[]).map((r) => String(r.image_url ?? '')));
    const inserts = urls.map((imageUrl, idx) => ({ product_id: id, image_url: imageUrl, sort_order: idx })).filter(
      (r) => !existingSet.has(r.image_url),
    );

    if (inserts.length === 0) {
      summary.skipped += 1;
      continue;
    }

    if (!dryRun) {
      const { error } = await client.from('product_images').insert(inserts);
      if (error) {
        summary.errors += 1;
        continue;
      }
    }
    summary.rowsInserted += inserts.length;
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});
