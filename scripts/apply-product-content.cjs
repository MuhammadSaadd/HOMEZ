// Apply reviewed product content (names, descriptions, specs, category) from a JSON file keyed by SKU.
//   node scripts/apply-product-content.cjs <content.json> [--apply] [--allow-published]
// Only whitelisted text/category columns are written; prices, stock, images and publication are never touched.
// Published products are skipped unless --allow-published is given. Every applied change is audit-logged.
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const FIELDS = ['name_en', 'name_ar', 'short_description_en', 'short_description_ar', 'description_en', 'description_ar', 'key_features',
  'specifications', 'category_slug', 'category_parent', 'subcategory', 'category', 'category_en', 'category_ar'];
const APPLY = process.argv.includes('--apply');
const canon = (v) => JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v ?? null);
const ALLOW_PUBLISHED = process.argv.includes('--allow-published');

(async () => {
  const content = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const { data: owner } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  let applied = 0, skipped = 0;
  for (const [sku, c] of Object.entries(content)) {
    const { data: p, error } = await db.from('products').select('id,name,description,is_active,client_approved,' + FIELDS.join(',')).eq('sku', sku).maybeSingle();
    if (error || !p) { console.log('MISSING', sku); skipped++; continue; }
    if (p.is_active && p.client_approved && !ALLOW_PUBLISHED) { console.log('SKIP published', sku); skipped++; continue; }
    const patch = {};
    for (const f of FIELDS) if (f in c && canon(c[f]) !== canon(p[f])) patch[f] = c[f];
    if (c.name_en && c.name_en !== p.name) patch.name = c.name_en;
    if ('description_en' in c && c.description_en !== p.description) patch.description = c.description_en;
    if (!Object.keys(patch).length) { console.log('unchanged', sku); continue; }
    console.log(APPLY ? 'UPDATE' : 'DRY', sku, Object.keys(patch).join(','));
    if (!APPLY) continue;
    const { error: e1 } = await db.from('products').update(patch).eq('id', p.id);
    if (e1) throw new Error(`${sku}: ${e1.message}`);
    await db.from('admin_audit_log').insert({ actor: owner.user_id, action: 'product.content', record_table: 'products', record_id: p.id,
      detail: { sku, fields: Object.keys(patch), source: process.argv[2].split(/[\\/]/).pop() } });
    applied++;
  }
  console.log(`${APPLY ? 'applied' : 'would apply'} ${APPLY ? applied : '-'}; skipped ${skipped}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
