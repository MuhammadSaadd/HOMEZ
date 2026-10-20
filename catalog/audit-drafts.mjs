// Read-only review queue for every unpublished source row.
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await supabase.from('products')
  .select('sku,brand,model,source_notes,product_page_url,reference_url,name_en,name_ar,description_en,description_ar,specs,key_features,image_permission_status,price,needs_price,is_active,client_approved')
  .order('sku');
if (error) throw error;
const drafts = data.filter((row) => !row.is_active || !row.client_approved);
for (const row of drafts) {
  console.log(JSON.stringify({ sku: row.sku, model: row.model, note: row.source_notes,
    has_source: Boolean(row.product_page_url || row.reference_url),
    bilingual: Boolean(row.name_en && row.name_ar && row.description_en && row.description_ar),
    specs: row.specs ? Object.keys(row.specs).length : 0,
    features: Array.isArray(row.key_features) ? row.key_features.length : 0,
    image_permission: row.image_permission_status,
    priced: Number(row.price) > 0 && !row.needs_price,
  }));
}
console.error(`drafts_reviewed=${drafts.length}`);
