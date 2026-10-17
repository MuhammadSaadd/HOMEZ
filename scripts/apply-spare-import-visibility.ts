/**
 * Apply storefront visibility fixes for SPARE-IMPORT-* SKUs (service role).
 * Mirrors scripts/sql/fix-spare-import-storefront-visibility.sql without SQL editor.
 *
 *   npx tsx scripts/apply-spare-import-visibility.ts
 *   npx tsx scripts/apply-spare-import-visibility.ts --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

async function main(): Promise<void> {
  parseEnvLocal();
  const dry = process.argv.includes('--dry-run');
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: rows, error: selErr } = await admin
    .from('products')
    .select('id,sku,price,price_egp,image,image_url,is_active,client_approved,hidden,category_parent,category_slug')
    .ilike('sku', 'SPARE-IMPORT-%');

  if (selErr) {
    console.error('Select failed:', selErr.message);
    process.exit(1);
  }
  const list = (rows ?? []) as Record<string, unknown>[];
  console.log(`Found ${list.length} SPARE-IMPORT rows`);
  if (!list.length) {
    process.exit(0);
  }

  if (dry) {
    console.log('Dry run — no updates.');
    for (const r of list.slice(0, 8)) {
      console.log(r.id, r.sku, r.is_active, r.client_approved, r.price, r.price_egp, Boolean(r.image_url || r.image));
    }
    return;
  }

  const patch = {
    is_active: true,
    client_approved: true,
    hidden: false,
    deleted_at: null,
    category: 'Spare Parts',
    category_parent: 'Spare Parts',
    category_slug: 'spare-parts',
    subcategory: 'Replacement Parts',
    needs_review: true,
    needs_price: true,
    price_strategy: 'contact',
  };

  let ok = 0;
  for (const r of list) {
    const id = String(r.id ?? '');
    if (!id) continue;
    const price = Number(r.price ?? 0);
    const priceEgp = Number(r.price_egp ?? 0);
    const img = typeof r.image === 'string' ? r.image.trim() : '';
    const imgUrl = typeof r.image_url === 'string' ? r.image_url.trim() : '';
    const nextPrice = price > 0 ? price : priceEgp > 0 ? priceEgp : 1;
    const nextPriceEgp = priceEgp > 0 ? priceEgp : price > 0 ? price : 1;
    const nextImageUrl = imgUrl || img || null;
    const { error } = await admin
      .from('products')
      .update({
        ...patch,
        price: nextPrice,
        price_egp: nextPriceEgp,
        ...(nextImageUrl ? { image_url: nextImageUrl } : {}),
      })
      .eq('id', id);
    if (error) {
      console.warn('Update failed', id, error.message);
    } else {
      ok += 1;
    }
  }
  console.log(`Updated ${ok}/${list.length} rows`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
