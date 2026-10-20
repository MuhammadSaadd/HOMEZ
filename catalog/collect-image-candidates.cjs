// Research-only image collector. It never downloads or publishes images: it records exact-model
// direct-image candidates and marks them rights-not-cleared for later owner/licensor approval.
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');

for (const line of fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
  if (match) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
}
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const outFile = path.join(__dirname, 'research', 'image-candidates.json');
const args = process.argv.slice(2);
const start = Math.max(0, Number(args[args.indexOf('--start') + 1] || 0));
const limit = Math.min(20, Math.max(1, Number(args[args.indexOf('--limit') + 1] || 20)));
const normal = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const firstUrl = (product) => product.product_page_url || String(product.reference_url || '').split(/\s+/).find((value) => /^https?:\/\//.test(value)) || null;
const metaContent = ($, selector) => $(selector).attr('content') || null;

async function inspect(product) {
  const pageUrl = firstUrl(product);
  const base = {
    sku: product.sku, model: product.model, brand: product.brand, product_page_url: pageUrl,
    checked_at: new Date().toISOString(), candidate_image_url: null, page_model_match: false,
    status: 'no_source_page', permission_status: 'not_cleared', note: 'No image downloaded or published.',
  };
  if (!pageUrl) return base;
  try {
    const response = await fetch(pageUrl, { headers: { 'user-agent': 'homeX catalog research/1.0 (+manual rights review)' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    const html = await response.text();
    if (!response.ok) return { ...base, status: `page_http_${response.status}`, note: 'Source page did not return a usable product document.' };
    const pageText = normal(cheerio.load(html).text());
    const modelMatch = normal(product.model) && pageText.includes(normal(product.model));
    const $ = cheerio.load(html);
    let image = metaContent($, 'meta[property="og:image"]') || metaContent($, 'meta[name="twitter:image"]');
    if (image) image = new URL(image, response.url).href;
    if (!modelMatch) return { ...base, candidate_image_url: image, status: 'model_not_confirmed_on_page', note: 'Candidate retained for review but not eligible for upload: exact model was not present in fetched page text.' };
    if (!image) return { ...base, page_model_match: true, status: 'no_primary_image_meta', note: 'Exact model was found, but no direct primary image metadata was exposed.' };
    return { ...base, candidate_image_url: image, page_model_match: true, status: 'exact_model_candidate_rights_not_cleared', note: 'Exact model appears on the source page. Direct file is a research candidate only; licence/authorisation must be recorded before download or Supabase Storage upload.' };
  } catch (error) {
    return { ...base, status: 'fetch_failed', note: `Source page could not be retrieved: ${String(error.message || error).slice(0, 160)}` };
  }
}

(async () => {
  const query = await supabase.from('products').select('id,sku,brand,model,product_page_url,reference_url').eq('is_active', true).eq('client_approved', true).order('sku');
  if (query.error) throw query.error;
  const batch = query.data.slice(start, start + limit);
  const prior = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { generated_at: null, entries: [] };
  const priorBySku = new Map(prior.entries.map((entry) => [entry.sku, entry]));
  const results = [];
  for (const product of batch) results.push(await inspect(product));
  for (const result of results) priorBySku.set(result.sku, result);
  const entries = [...priorBySku.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  fs.writeFileSync(outFile, JSON.stringify({ generated_at: new Date().toISOString(), entries }, null, 2) + '\n');
  const eligible = results.filter((result) => result.status === 'exact_model_candidate_rights_not_cleared');
  for (const result of eligible) {
    const update = await supabase.from('products').update({
      image_source_url: result.candidate_image_url,
      image_permission_status: 'rights_not_cleared', needs_image: true, manual_upload_required: true,
    }).eq('sku', result.sku);
    if (update.error) throw new Error(`${result.sku}: ${update.error.message}`);
  }
  console.log(JSON.stringify({ public_query_count: query.data.length, start, processed: results.length, exact_model_candidates: eligible.length, blocked_model_match: results.filter((r) => r.status === 'model_not_confirmed_on_page').length, no_candidate: results.filter((r) => !r.candidate_image_url).length, manifest_entries: entries.length }));
})().catch((error) => { console.error(error.message); process.exit(1); });
