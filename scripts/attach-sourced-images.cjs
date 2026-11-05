// Attach reviewed product photos (downloaded locally) to products: converts to WebP, uploads to product-media under a
// deterministic key, and appends product_images rows with the page they came from as provenance.
//   node scripts/attach-sourced-images.cjs <selection.json> <base-dir> [--apply]
// selection.json: { SKU: [{ file, url, page }] }. Idempotent: an existing row with the same image_url is skipped.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const [selFile, base] = process.argv.slice(2);
const APPLY = process.argv.includes('--apply');

(async () => {
  const sel = JSON.parse(fs.readFileSync(selFile, 'utf8'));
  let added = 0;
  for (const [sku, list] of Object.entries(sel)) {
    const { data: p } = await db.from('products').select('id').eq('sku', sku).single();
    const { data: rows } = await db.from('product_images').select('image_url,sort_order').eq('product_id', p.id);
    let sort = Math.max(-1, ...(rows ?? []).map((r) => r.sort_order ?? 0)) + 1;
    for (const [i, e] of list.entries()) {
      if (!e.file) continue;
      const key = `homex-final/${p.id}/sourced-${sku.toLowerCase()}-${i + 1}.webp`;
      const url = db.storage.from('product-media').getPublicUrl(key).data.publicUrl;
      if ((rows ?? []).some((r) => r.image_url === url)) { console.log('exists', sku, i); continue; }
      console.log(APPLY ? 'ATTACH' : 'DRY', sku, i, e.page);
      if (!APPLY) continue;
      const bytes = await sharp(path.join(base, e.file)).rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' }).webp({ quality: 86 }).toBuffer();
      const up = await db.storage.from('product-media').upload(key, bytes, { contentType: 'image/webp', upsert: false });
      if (up.error && !/exists/i.test(up.error.message)) throw new Error(`${sku}: ${up.error.message}`);
      const ins = await db.from('product_images').insert({ product_id: p.id, image_url: url, storage_path: key,
        source_url: `${e.page} | ${e.url}`, permission_status: 'not_cleared', sort_order: sort++ });
      if (ins.error) throw new Error(`${sku}: ${ins.error.message}`);
      added++;
    }
  }
  console.log(`${APPLY ? 'attached' : 'dry run'} ${added}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
