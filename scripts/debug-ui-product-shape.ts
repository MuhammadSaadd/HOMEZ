import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { HOMEPAGE_PRODUCT_FALLBACK_SELECT, HOMEPAGE_PRODUCT_SELECT } from '@/lib/homepageMerchandising';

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

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);

  let sampleRes = await client
    .from('products')
    .select(HOMEPAGE_PRODUCT_SELECT)
    .eq('is_active', true)
    .order('id', { ascending: true })
    .range(0, 19);
  if (sampleRes.error) {
    console.warn(`Primary select failed, retrying fallback: ${sampleRes.error.message}`);
    sampleRes = await client
      .from('products')
      .select(HOMEPAGE_PRODUCT_FALLBACK_SELECT)
      .eq('is_active', true)
      .order('id', { ascending: true })
      .range(0, 19);
  }
  const totalRes = await client.from('products').select('*', { count: 'exact', head: true }).eq('is_active', true);

  if (sampleRes.error) throw sampleRes.error;
  if (totalRes.error) throw totalRes.error;

  const rows: Row[] = Array.isArray(sampleRes.data) ? (sampleRes.data as unknown as Row[]) : [];
  const parentNonEmpty = rows.filter((row) => toText(row.category_parent).length > 0).length;
  const categoryNonEmpty = rows.filter((row) => toText(row.category).length > 0).length;

  const output = rows.map((row) => ({
    id: row.id ?? '',
    name: row.name ?? row.name_en ?? '',
    category_parent: toText(row.category_parent),
    category: toText(row.category),
    subcategory: toText(row.subcategory),
    brand: toText(row.brand),
    price: row.price ?? row.price_egp ?? 0,
    image: toText(row.image ?? row.image_url),
    stock: row.stock ?? row.stock_count ?? 0,
    is_active: row.is_active ?? true,
    market_price: row.market_price ?? 0,
  }));

  console.log(JSON.stringify({
    sampled: output.length,
    parentNonEmptyInSample: parentNonEmpty,
    categoryNonEmptyInSample: categoryNonEmpty,
    activeTotal: totalRes.count ?? 0,
    products: output,
  }, null, 2));
}

main().catch((error) => {
  if (error && typeof error === 'object') {
    console.error(JSON.stringify(error, null, 2));
  } else {
    console.error(String(error));
  }
  process.exit(1);
});
