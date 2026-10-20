// Read-only catalog inventory. Loads the local Supabase credentials without printing them.
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

function loadEnv(file) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}

const root = path.join(__dirname, '..');
loadEnv(path.join(root, '.env.local'));
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const present = (value) => Boolean(value && String(value).trim());
const objectSize = (value) => value && typeof value === 'object' ? Object.keys(value).length : 0;

(async () => {
  const products = await supabase.from('products').select('id,sku,price,price_egp,is_active,client_approved,needs_price,name_en,name_ar,description_en,description_ar,key_features,specs,specifications,image,image_url,images,gallery_images,image_permission_status,source_workbook,source_sheet,source_row');
  if (products.error) throw products.error;
  const rows = products.data;
  const publicRows = rows.filter((row) => row.is_active && row.client_approved);
  const priced = publicRows.filter((row) => Number(row.price ?? row.price_egp) > 0 && !row.needs_price);
  const completeSpecs = (row) => Array.isArray(row.key_features) && row.key_features.length > 0 && (objectSize(row.specs) > 0 || objectSize(row.specifications) > 0);
  const bilingual = (row) => present(row.name_en) && present(row.name_ar) && present(row.description_en) && present(row.description_ar);
  const images = await supabase.from('product_images').select('product_id,image_url,storage_path,source_url,permission_status,sort_order');
  if (images.error) throw images.error;
  const byProduct = new Map();
  for (const image of images.data) byProduct.set(image.product_id, [...(byProduct.get(image.product_id) || []), image]);
  const cleared = (image) => /^(approved|cleared|owned|manufacturer|distributor)/i.test(image.permission_status || '');
  const result = {
    source_rows: new Set(rows.filter((row) => row.source_workbook && row.source_row).map((row) => `${row.source_workbook}|${row.source_sheet}|${row.source_row}`)).size,
    unique_products: rows.length,
    public_products: publicRows.length,
    public_unique_skus: new Set(publicRows.map((row) => row.sku).filter(Boolean)).size,
    public_priced: priced.length,
    public_unpriced: publicRows.length - priced.length,
    drafts: rows.length - publicRows.length,
    public_structured_specs: publicRows.filter((row) => objectSize(row.specs) > 0 || objectSize(row.specifications) > 0).length,
    public_complete_specs: publicRows.filter(completeSpecs).length,
    public_bilingual_descriptions: publicRows.filter(bilingual).length,
    public_primary_images: publicRows.filter((row) => present(row.image) || present(row.image_url) || (byProduct.get(row.id) || []).some((image) => image.sort_order === 0)).length,
    public_gallery_images: publicRows.filter((row) => (byProduct.get(row.id) || []).filter(cleared).length > 1 || (Array.isArray(row.images) && row.images.length > 1) || (Array.isArray(row.gallery_images) && row.gallery_images.length > 1)).length,
    image_rows: images.data.length,
    cleared_image_rows: images.data.filter(cleared).length,
    image_rows_with_storage_path: images.data.filter((image) => present(image.storage_path)).length,
    public_missing_specs: publicRows.filter((row) => !completeSpecs(row)).map((row) => row.sku),
    public_missing_primary_image: publicRows.filter((row) => !present(row.image) && !present(row.image_url) && !(byProduct.get(row.id) || []).some((image) => image.sort_order === 0)).map((row) => row.sku),
    public_unpriced_skus: publicRows.filter((row) => row.needs_price || !(Number(row.price ?? row.price_egp) > 0)).map((row) => row.sku),
  };
  console.log(JSON.stringify(result, null, 2));
})().catch((error) => { console.error(error.message); process.exit(1); });
