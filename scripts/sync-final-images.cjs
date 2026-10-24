const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const sharp = require('sharp');
require('@next/env').loadEnvConfig(process.cwd());
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const root = path.resolve('homeX_Final_Images/Products');
const norm = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const check = r => { if (r.error) throw new Error(r.error.message); return r.data; };
async function main() {
  const products = check(await db.from('products').select('id,sku,name,name_en,title,model,brand,image,image_url,images,gallery_images').limit(2000));
  const plan = fs.readdirSync(root).sort().map(folder => {
    const title = folder.replace(/^\d+_/, '');
    const exact = products.filter(p => [p.name, p.name_en, p.title].some(n => norm(n) === norm(title)));
    const candidates = exact.length ? exact : products.filter(p => norm(p.model).length >= 4 && norm(title).includes(norm(p.model)) && norm(title).includes(norm(p.brand)));
    return { folder, matches: candidates.map(p => ({ id: p.id, name: p.name_en || p.name })), files: fs.readdirSync(path.join(root, folder)).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort() };
  });
  fs.mkdirSync('catalog/final-images', { recursive: true });
  fs.writeFileSync('catalog/final-images/plan.json', JSON.stringify(plan, null, 2));
  if (process.argv.includes('--verify')) {
    let verified = 0;
    for (const item of plan.filter(p => p.files.length)) {
      const row = products.find(p => p.id === item.matches[0]?.id);
      if (!row || row.images?.length !== item.files.length || !row.image_url?.includes('/homex-final/')) throw new Error(`Verification failed: ${item.folder}`);
      verified++;
    }
    const sample = products.find(p => p.image_url?.includes('/homex-final/'));
    if (!(await fetch(sample.image_url, { method: 'HEAD' })).ok) throw new Error('Public image URL unavailable');
    console.log(`Verified ${verified} galleries and public image access.`);
    return;
  }
  const unresolved = plan.filter(p => p.files.length && p.matches.length !== 1);
  console.log(JSON.stringify({ products: products.length, folders: plan.length, images: plan.reduce((n,p)=>n+p.files.length,0), unresolved }, null, 2));
  if (!process.argv.includes('--apply')) return;
  if (unresolved.length) throw new Error('Resolve ambiguous/unmatched folders before uploading.');
  const empty = plan.filter(p => !p.files.length).map(p => p.folder);
  console.log('Skipping empty folders:', JSON.stringify(empty));
  const ready = plan.filter(p => p.files.length);
  fs.writeFileSync('catalog/final-images/backup.json', JSON.stringify(products, null, 2));
  let next = 0, completed = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (next < ready.length) {
      const item = ready[next++];
      const urls = [];
      for (const file of item.files) {
        const bytes = await sharp(path.join(root, item.folder, file)).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
        const key = `homex-final/${item.matches[0].id}/${path.parse(file).name}.webp`;
        check(await db.storage.from('product-media').upload(key, bytes, { contentType: 'image/webp', upsert: true, cacheControl: '3600' }));
        urls.push(db.storage.from('product-media').getPublicUrl(key).data.publicUrl);
      }
      const id = item.matches[0].id;
      check(await db.from('products').update({ image: urls[0], image_url: urls[0], images: urls, gallery_images: urls }).eq('id', id));
      const existing = check(await db.from('product_images').select('*').eq('product_id', id));
      fs.writeFileSync(`catalog/final-images/relations-${id}.json`, JSON.stringify(existing, null, 2));
      check(await db.from('product_images').delete().eq('product_id', id));
      check(await db.from('product_images').insert(urls.map((image_url, sort_order) => ({ product_id: id, image_url, sort_order }))));
      console.log(`Synced ${++completed}/${ready.length}: ${item.folder} (${urls.length})`);
    }
  }));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
