// Read-only launch check: every public product has a populated category link.
import { createClient } from '@supabase/supabase-js';
import { normalizeProduct } from '../src/lib/storefrontNormalize';
import { RETAIL_CHILD_CHIPS, RETAIL_PARENT_NAV, productMatchesCanonicalChild, productMatchesCanonicalParent } from '../src/lib/catalog/retailBrowsing';

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function main() {
  const { data, error } = await supabase.from('products').select('*').eq('is_active', true).eq('client_approved', true);
  if (error) throw error;

  const links = new Map<string, number>();
  const uncovered: string[] = [];
  for (const row of data) {
    const product = normalizeProduct(row);
    const parent = RETAIL_PARENT_NAV.find(({ slug }) => productMatchesCanonicalParent(product, slug));
    const child = parent && RETAIL_CHILD_CHIPS[parent.slug].find(({ slug }) => productMatchesCanonicalChild(product, parent.slug, slug));
    if (!parent || !child || !row.slug) {
      uncovered.push(row.sku);
      continue;
    }
    const href = `/products?category=${parent.slug}&child=${child.slug}`;
    links.set(href, (links.get(href) || 0) + 1);
  }
  let productsInCategories = 0;
  links.forEach((count) => { productsInCategories += count; });
  console.log(JSON.stringify({ public_products: data.length, accessible_category_links: links.size,
    products_in_categories: productsInCategories, uncovered }, null, 2));
  if (uncovered.length) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
