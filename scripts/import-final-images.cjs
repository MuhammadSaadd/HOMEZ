// Append-only import of the verified "homex final" image collection.
//   node scripts/import-final-images.cjs <plan.json>            dry run (prints actions)
//   node scripts/import-final-images.cjs <plan.json> --apply    apply, one product at a time
// Never deletes or replaces existing images, prices or stock. Idempotent: storage keys are deterministic, existing
// gallery URLs and SKUs are skipped. New products are drafts without price/stock. Images on published products are
// stored as hidden product_images rows (permission_status not_cleared) and are not added to the public gallery.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ROOT = path.resolve('homex final/Products');
const BUCKET = 'product-media';
const check = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const slug = (s) => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function ensureDraft(item) {
  const found = check(await db.from('products').select('id,is_active,client_approved').eq('sku', item.create.sku).maybeSingle(), 'lookup sku');
  if (found) return { id: found.id, created: false, published: found.is_active && found.client_approved };
  if (!APPLY) return { id: `(new ${item.create.sku})`, created: true, published: false };
  const row = check(await db.from('products').insert({
    ...item.create,
    name: item.create.name_en,
    is_active: false, client_approved: false, needs_review: true,
    price: null, stock: 0, stock_count: 0, in_stock: false, price_strategy: 'pending',
    image_permission_status: 'not_cleared',
  }).select('id').single(), 'insert draft');
  return { id: row.id, created: true, published: false };
}

async function importItem(item) {
  const target = item.productId
    ? { id: item.productId, created: false, published: item.published }
    : await ensureDraft(item);
  const prod = APPLY || item.productId
    ? check(await db.from('products').select('id,image,image_url,images,is_active,client_approved').eq('id', target.id).maybeSingle(), 'load product')
    : { id: target.id, images: [], image: null };
  if (!prod) throw new Error(`product missing: ${target.id}`);
  const published = !!(prod.is_active && prod.client_approved);
  const existingRows = APPLY || item.productId
    ? check(await db.from('product_images').select('image_url,sort_order').eq('product_id', prod.id), 'load images')
    : [];
  const known = new Set([...existingRows.map((r) => r.image_url), ...(Array.isArray(prod.images) ? prod.images : [])]);
  let sort = existingRows.reduce((m, r) => Math.max(m, r.sort_order ?? 0), -1) + 1;
  const added = [];
  for (const file of item.files) {
    const key = `homex-final/${prod.id}/${slug(item.folder)}-${path.parse(file).name}.webp`;
    const url = db.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
    if (known.has(url)) continue;
    if (APPLY) {
      const bytes = await sharp(path.join(ROOT, item.folder, file)).rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
      const up = await db.storage.from(BUCKET).upload(key, bytes, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' });
      if (up.error && !/exists|Duplicate/i.test(up.error.message)) throw new Error(`upload ${key}: ${up.error.message}`);
      check(await db.from('product_images').insert({ product_id: prod.id, image_url: url, storage_path: key, source_url: `homex final/Products/${item.folder}/${file}`, permission_status: 'not_cleared', sort_order: sort }), 'insert image row');
    }
    sort += 1;
    added.push(url);
  }
  // Public gallery: only for drafts (not visible to customers). Existing order is kept; new images are appended.
  if (APPLY && added.length && !published) {
    const gallery = [...(Array.isArray(prod.images) ? prod.images : []), ...added.filter((u) => !(prod.images || []).includes(u))];
    const patch = { images: gallery };
    if (!prod.image) Object.assign(patch, { image: gallery[0], image_url: gallery[0] });
    check(await db.from('products').update(patch).eq('id', prod.id), 'update gallery');
  }
  return { folder: item.folder, productId: prod.id, created: target.created, published, uploaded: added.length };
}

const APPLY = process.argv.includes('--apply');
(async () => {
  const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const results = [];
  for (const item of plan) {
    try {
      const r = await importItem(item);
      results.push(r);
      console.log(`${APPLY ? 'OK ' : 'DRY'} ${r.folder} -> ${r.productId}${r.created ? ' (new draft)' : ''}${r.published ? ' [published: hidden rows only]' : ''} +${r.uploaded}`);
    } catch (e) {
      console.error(`STOP at ${item.folder}: ${e.message}`);
      process.exitCode = 1;
      break;
    }
  }
  const out = process.argv[2].replace(/\.json$/, APPLY ? '.applied.json' : '.dry.json');
  fs.writeFileSync(out, JSON.stringify(results, null, 1));
  console.log(`${results.length}/${plan.length} items, ${results.reduce((n, r) => n + r.uploaded, 0)} images, ${results.filter((r) => r.created).length} new drafts -> ${out}`);
})();
