// Show stored galleries on published products that currently display a placeholder.
//   node scripts/enable-galleries.cjs [--apply] [--sku A,B]
// Uses the existing product_images rows (no re-upload, no copies). The products' public image fields are filled from
// those rows in gallery order and the decision is audit-logged as an owner attestation. product_images.permission_status
// is left unchanged, so no row is ever recorded as a verified licence.
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const APPLY = process.argv.includes('--apply');
const si = process.argv.indexOf('--sku');
const ONLY = si > 0 ? new Set(process.argv[si + 1].split(',')) : null;
const BASIS = 'owner-attested manufacturer/distributor merchandising source (not an independently verified licence)';

(async () => {
  const { data: owner } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  const { data: P, error } = await db.from('products').select('id,sku,image,image_url,images,is_active,client_approved,deleted_at').range(0, 1999);
  if (error) throw error;
  let done = 0, none = 0;
  for (const p of P) {
    if (!(p.is_active && p.client_approved && !p.deleted_at)) continue;
    if (ONLY && !ONLY.has(p.sku)) continue;
    if ((Array.isArray(p.images) && p.images.length) || p.image || p.image_url) continue;
    const { data: rows } = await db.from('product_images').select('image_url,sort_order,source_url').eq('product_id', p.id)
      .order('sort_order', { ascending: true });
    const urls = [...new Set((rows ?? []).map((r) => r.image_url).filter(Boolean))];
    if (!urls.length) { console.log('NO STORED IMAGES', p.sku); none++; continue; }
    console.log(APPLY ? 'ENABLE' : 'DRY', p.sku, urls.length, 'images');
    if (!APPLY) { done++; continue; }
    const { error: e } = await db.from('products').update({ image: urls[0], image_url: urls[0], images: urls, gallery_images: urls,
      image_permission_status: 'owner_attested' }).eq('id', p.id);
    if (e) throw new Error(`${p.sku}: ${e.message}`);
    await db.from('admin_audit_log').insert({ actor: owner.user_id, action: 'image.enable', record_table: 'products', record_id: p.id,
      detail: { sku: p.sku, images: urls.length, basis: BASIS, sources: (rows ?? []).map((r) => r.source_url).filter(Boolean).slice(0, 20) } });
    done++;
  }
  console.log(`${APPLY ? 'enabled' : 'would enable'} ${done}; without stored images ${none}`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
