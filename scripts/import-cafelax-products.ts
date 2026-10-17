import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { downloadImage, uploadBufferDeterministic } from '@/lib/import/raya/images';
import { sanitizeFolderKey } from '@/lib/import/raya/normalize';
import { cafelaxCategoryToStore, cafelaxCollectionUrl, neutralDescription, normalizeCafelaxName, parsePrice } from '@/lib/import/cafelax/normalize';
import type { CafelaxCategorySlug, CafelaxProduct } from '@/lib/import/cafelax/types';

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
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  let category = 'espresso-coffee';
  let limit = 10;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--category' && argv[i + 1]) category = argv[i + 1];
    if (argv[i] === '--limit' && argv[i + 1]) limit = Number(argv[i + 1]) || limit;
  }
  if (!(['espresso-coffee', 'coffee-capsules', 'coffee-accessories'] as const).includes(category as CafelaxCategorySlug)) {
    throw new Error('Invalid --category (espresso-coffee | coffee-capsules | coffee-accessories)');
  }
  return { dryRun: !apply, category: category as CafelaxCategorySlug, limit };
}

async function fetchCollectionProducts(category: CafelaxCategorySlug, limit: number): Promise<CafelaxProduct[]> {
  const base = cafelaxCollectionUrl(category);
  const url = `${base}/products.json?limit=${Math.max(1, Math.min(250, limit))}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed Cafelax fetch: ${res.status}`);
  const json = (await res.json()) as { products?: CafelaxProduct[] };
  return (json.products ?? []).slice(0, limit);
}

async function main() {
  parseEnvLocal();
  const { dryRun, category, limit } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);
  const products = await fetchCollectionProducts(category, limit);
  const target = cafelaxCategoryToStore(category);
  const { data: one } = await client.from('products').select('*').limit(1);
  const cols = new Set(Object.keys((one?.[0] as Row) ?? {}));

  const summary = {
    dryRun,
    category,
    fetched: products.length,
    inserted: 0,
    updated: 0,
    imageUploaded: 0,
    errors: 0,
  };

  for (const product of products) {
    const name = normalizeCafelaxName(product.title);
    const { price, marketPrice, sku } = parsePrice(product);
    const imageSrc = product.images?.[0]?.src || null;
    const payload: Row = {
      name_en: name,
      name_ar: name,
      category: target.category,
      subcategory: target.subcategory,
      price,
      is_active: false,
    };
    if (cols.has('name')) payload.name = name;
    if (cols.has('description')) payload.description = neutralDescription(product);
    if (cols.has('description_en')) payload.description_en = neutralDescription(product);
    if (cols.has('description_ar')) payload.description_ar = neutralDescription(product);
    if (cols.has('reference_source')) payload.reference_source = 'Cafelax';
    if (cols.has('reference_url')) payload.reference_url = `${cafelaxCollectionUrl(category)}/products/${product.handle}`;
    if (cols.has('source_original_name')) payload.source_original_name = product.title;
    if (cols.has('sku')) payload.sku = sku;
    if (cols.has('market_price') && marketPrice != null) payload.market_price = marketPrice;
    if (cols.has('stock')) payload.stock = 0;
    if (cols.has('stock_count')) payload.stock_count = 0;
    if (cols.has('category_parent')) payload.category_parent = 'Coffee';
    if (cols.has('client_approved')) payload.client_approved = false;
    if (cols.has('needs_review')) payload.needs_review = true;

    let uploadedImage: string | null = null;
    if (!dryRun && imageSrc) {
      try {
        const { buffer, contentType } = await downloadImage(imageSrc);
        uploadedImage = await uploadBufferDeterministic(client, buffer, contentType, `cafelax-import/${sanitizeFolderKey(product.handle)}`, 0);
        summary.imageUploaded += 1;
      } catch {
        summary.errors += 1;
      }
    }
    if (uploadedImage) {
      if (cols.has('image')) payload.image = uploadedImage;
      if (cols.has('image_url')) payload.image_url = uploadedImage;
    }

    const { data: existing } = await client
      .from('products')
      .select('id')
      .eq('reference_url', `${cafelaxCollectionUrl(category)}/products/${product.handle}`)
      .maybeSingle();
    if (dryRun) {
      if (existing?.id) summary.updated += 1;
      else summary.inserted += 1;
      continue;
    }
    if (existing?.id) {
      const { error } = await client.from('products').update(payload).eq('id', existing.id);
      if (error) summary.errors += 1;
      else summary.updated += 1;
    } else {
      const { error } = await client.from('products').insert(payload);
      if (error) summary.errors += 1;
      else summary.inserted += 1;
    }
  }
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});
