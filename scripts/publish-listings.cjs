// Publish reviewed draft products as public listings.
//   node scripts/publish-listings.cjs <skus.json> [--apply] [--hide-unlicensed-images]
// Requires bilingual name, English and Arabic description, specifications and category before publishing.
// With --hide-unlicensed-images, public image fields are cleared when every stored image is still not_cleared; the
// product_images rows (the gallery) are kept so images can be re-enabled once usage rights are confirmed.
// Price and stock are never changed: unpriced products are listed as "Price coming soon" and cannot be ordered.
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const APPLY = process.argv.includes('--apply');
const HIDE = process.argv.includes('--hide-unlicensed-images');

(async () => {
  const skus = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const { data: owner } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  let published = 0, blocked = 0;
  for (const sku of skus) {
    const { data: p } = await db.from('products').select('*').eq('sku', sku).maybeSingle();
    const missing = [];
    if (!p) missing.push('record');
    else {
      if (!p.name_ar || !p.name_en) missing.push('names');
      if (!p.description_en || !p.description_ar) missing.push('descriptions');
      if (!p.specifications || !Object.keys(p.specifications).length) missing.push('specifications');
      if (!p.category_slug || !p.subcategory) missing.push('category');
      if (p.deleted_at) missing.push('deleted');
    }
    if (missing.length) { console.log('BLOCKED', sku, missing.join(',')); blocked++; continue; }
    const { data: rows } = await db.from('product_images').select('image_url,permission_status').eq('product_id', p.id);
    const publicUrls = [p.image, p.image_url, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
    const stored = new Set((rows ?? []).map((r) => r.image_url));
    const unlicensed = (rows ?? []).every((r) => !['cleared', 'owned', 'licensed'].includes(r.permission_status));
    const patch = { is_active: true, client_approved: true };
    if (HIDE && unlicensed && publicUrls.length) {
      const lost = publicUrls.filter((u) => !stored.has(u));
      if (lost.length) { console.log('BLOCKED', sku, 'public image not preserved in product_images'); blocked++; continue; }
      Object.assign(patch, { image: null, image_url: null, images: [], gallery_images: [] });
    }
    console.log(APPLY ? 'PUBLISH' : 'DRY', sku, patch.images ? `(hiding ${publicUrls.length} unlicensed public image refs; ${stored.size} kept)` : '', `price=${p.price ?? 'NA'} stock=${p.stock_count ?? p.stock}`);
    if (!APPLY) { published++; continue; }
    const { error } = await db.from('products').update(patch).eq('id', p.id);
    if (error) throw new Error(`${sku}: ${error.message}`);
    await db.from('admin_audit_log').insert({ actor: owner.user_id, action: 'product.publish', record_table: 'products', record_id: p.id,
      detail: { sku, hidden_unlicensed_images: Boolean(patch.images), price: p.price, stock: p.stock_count ?? p.stock } });
    published++;
  }
  console.log(`${APPLY ? 'published' : 'would publish'} ${published}; blocked ${blocked}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
