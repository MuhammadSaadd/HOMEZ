// Read-only launch audit of published product category data.
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await supabase.from('products')
  .select('sku,slug,category_parent,category,subcategory,name_en,name_ar,description_en,description_ar,specs')
  .eq('is_active', true).eq('client_approved', true);
if (error) throw error;
const staff = await supabase.from('staff_profiles').select('username,role,is_active');
if (staff.error) throw staff.error;

const categories = new Map();
const incompleteSpecs = [];
const incompleteDescriptions = [];
for (const product of data) {
  const key = `${product.category_parent || '(missing parent)'} / ${product.subcategory || product.category || '(missing child)'}`;
  categories.set(key, (categories.get(key) || 0) + 1);
  const bilingual = (value) => typeof value === 'string' && value.split('|').length === 2 && value.split('|').every((part) => part.trim());
  if (!product.specs || !Object.keys(product.specs).length ||
      Object.entries(product.specs).some(([label, value]) => !bilingual(label) || !bilingual(value))) incompleteSpecs.push(product.sku);
  if (![product.name_en, product.name_ar, product.description_en, product.description_ar].every((part) => typeof part === 'string' && part.trim())) incompleteDescriptions.push(product.sku);
}
console.log(JSON.stringify({
  public_products: data.length,
  category_counts: Object.fromEntries([...categories].sort(([a], [b]) => a.localeCompare(b))),
  missing_slugs: data.filter((product) => !product.slug).map((product) => product.sku),
  incomplete_bilingual_specs: incompleteSpecs,
  incomplete_bilingual_descriptions: incompleteDescriptions,
  staff_accounts: staff.data.map(({ username, role, is_active }) => ({ username, role, is_active })),
}, null, 2));
