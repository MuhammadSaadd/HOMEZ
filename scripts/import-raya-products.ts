/**
 * Import Raya category listings via public GraphQL (reference only — copies images to Storage).
 *
 * Default: dry-run (no DB writes, no uploads). Requires --apply to persist.
 * Omit --limit to paginate the entire category.
 *
 *   npx tsx scripts/import-raya-products.ts --category small-appliances --limit 20
 *   npx tsx scripts/import-raya-products.ts --category kitchen-appliances --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RayaCategorySlug, RayaGraphqlProductNode } from '@/lib/import/raya/types';
import { fetchRayaProductDetail } from '@/lib/import/raya/detail';
import {
  DEFAULT_BUCKET,
  downloadImage,
  uploadBufferDeterministic,
} from '@/lib/import/raya/images';
import {
  displayCategoryFromSlug,
  normalizeProductKey,
  rewriteProductName,
  generateNeutralDescription,
  rayaProductPageUrl,
  resolveGalleryFileUrl,
  sanitizeFolderKey,
} from '@/lib/import/raya/normalize';

const RAYA_GQL = 'https://api-rayashop.global.ssl.fastly.net/graphql';

const CATEGORY_PATHS: Record<RayaCategorySlug, string[]> = {
  'small-appliances': ['small-appliances'],
  'kitchen-appliances': ['kitchen-appliances'],
  'health-and-beauty': ['health-and-beauty'],
  'hair-dryers': ['hair-dryers', 'health-and-beauty'],
  'hair-stylers': ['hair-stylers', 'health-and-beauty'],
  'hair-straighteners': ['hair-straighteners', 'health-and-beauty'],
  'for-men': ['for-men', 'health-and-beauty'],
  'for-women': ['for-women', 'health-and-beauty'],
};

const LIST_PAGE_SIZE = 36;

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  let category = 'small-appliances' as string;
  let explicitLimit = false;
  let maxProducts = Number.POSITIVE_INFINITY;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--category' && argv[i + 1]) {
      category = argv[i + 1];
      i += 1;
    } else if (a === '--limit' && argv[i + 1] !== undefined) {
      explicitLimit = true;
      maxProducts = Math.max(0, parseInt(argv[i + 1], 10) || 0);
      i += 1;
    }
  }
  if (
    !(
      [
        'small-appliances',
        'kitchen-appliances',
        'health-and-beauty',
        'hair-dryers',
        'hair-stylers',
        'hair-straighteners',
        'for-men',
        'for-women',
      ] as const
    ).includes(category as RayaCategorySlug)
  ) {
    throw new Error(
      'Invalid --category (use small-appliances | kitchen-appliances | health-and-beauty | hair-dryers | hair-stylers | hair-straighteners | for-men | for-women)',
    );
  }
  return {
    dryRun: !apply,
    category: category as RayaCategorySlug,
    maxProducts,
    explicitLimit,
  };
}

async function rayaFetch<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(RAYA_GQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as { errors?: { message?: string }[]; data?: T };
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join('; ') || 'GraphQL errors');
  }
  if (!json.data) throw new Error('Empty GraphQL data');
  return json.data;
}

async function fetchCategoryUid(urlPath: string): Promise<string> {
  const q = `
query CategoryUid($path: String!) {
  categories(filters: { url_path: { eq: $path } }) {
    items { uid id name url_path }
  }
}`;
  type R = {
    categories: { items: { uid: string }[] };
  };
  const data = await rayaFetch<R>(q, { path: urlPath });
  const uid = data.categories?.items?.[0]?.uid;
  if (!uid) throw new Error(`Category not found for url_path="${urlPath}"`);
  return uid;
}

async function resolveCategoryUid(urlPaths: string[]): Promise<{ uid: string; resolvedPath: string }> {
  let lastError = '';
  for (const urlPath of urlPaths) {
    try {
      const uid = await fetchCategoryUid(urlPath);
      return { uid, resolvedPath: urlPath };
    } catch (error) {
      lastError = String(error);
    }
  }
  throw new Error(lastError || `Category not found for url paths: ${urlPaths.join(', ')}`);
}

async function fetchProductPage(
  uid: string,
  page: number,
): Promise<{ totalCount: number; items: RayaGraphqlProductNode[] }> {
  const q = `
query RayaListing($filter: ProductAttributeFilterInput!, $page: Int!, $pageSize: Int!) {
  products(filter: $filter, currentPage: $page, pageSize: $pageSize) {
    total_count
    items {
      name
      sku
      url_key
      image { url }
      media_gallery_entries { file }
      price_range { minimum_price { final_price { value } } }
    }
  }
}`;
  type R = {
    products: {
      total_count?: number | null;
      items: RayaGraphqlProductNode[];
    };
  };
  const data = await rayaFetch<R>(q, {
    filter: { category_uid: { eq: uid } },
    page,
    pageSize: LIST_PAGE_SIZE,
  });
  return {
    totalCount: data.products.total_count ?? 0,
    items: data.products.items ?? [],
  };
}

function listingToGalleryUrls(row: RayaGraphqlProductNode): string[] {
  const primaryImageUrl = row.image?.url?.trim() || null;
  const files = (row.media_gallery_entries ?? []).map((e) => e.file).filter(Boolean);
  const urls: string[] = [];
  for (const f of files) {
    const abs = resolveGalleryFileUrl(primaryImageUrl, f);
    if (abs && !urls.includes(abs)) urls.push(abs);
  }
  return urls;
}

function filterPayload(
  payload: Record<string, unknown>,
  columns: Set<string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (columns.has(k)) out[k] = v;
  }
  return out;
}

async function probeProductColumns(supabase: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await supabase.from('products').select('*').limit(1);
  if (error) throw error;
  const row = data?.[0] as Record<string, unknown> | undefined;
  if (!row) return new Set<string>();
  return new Set(Object.keys(row));
}

type ProductImagesProbe = { ok: false } | { ok: true; columns: Set<string> };

async function probeProductImagesTable(supabase: SupabaseClient): Promise<ProductImagesProbe> {
  const { error, data } = await supabase.from('product_images').select('*').limit(1);
  if (error) return { ok: false };
  const row = data?.[0] as Record<string, unknown> | undefined;
  if (!row) return { ok: true, columns: new Set() };
  return { ok: true, columns: new Set(Object.keys(row)) };
}

async function findExistingProductId(
  supabase: SupabaseClient,
  columns: Set<string>,
  productUrl: string,
  categoryLabel: string,
  rewrittenName: string,
): Promise<string | null> {
  if (columns.has('reference_url')) {
    const { data } = await supabase.from('products').select('id').eq('reference_url', productUrl).limit(2);
    if (data?.[0]?.id) return String((data[0] as Record<string, unknown>).id);
  }
  const { data } = await supabase
    .from('products')
    .select('id')
    .eq('category', categoryLabel)
    .eq('name_en', rewrittenName)
    .limit(2);
  const id = data?.[0] ? String((data[0] as Record<string, unknown>).id) : null;
  return id;
}

async function insertGallerySupabaseUrls(
  supabase: SupabaseClient,
  probe: ProductImagesProbe,
  productId: string,
  galleryPublicUrls: string[],
  summary: { gallerySaved: number },
): Promise<void> {
  if (!probe.ok || galleryPublicUrls.length === 0) return;

  const cols = probe.columns;
  const urlField = cols.has('image_url') ? 'image_url' : cols.has('url') ? 'url' : null;
  if (!urlField || !cols.has('product_id')) return;

  let sort = 1;
  for (const publicUrl of galleryPublicUrls) {
    const row: Record<string, unknown> = { product_id: productId, [urlField]: publicUrl };
    if (cols.has('sort_order')) row.sort_order = sort;
    if (cols.has('position')) row.position = sort;
    const { error } = await supabase.from('product_images').insert(row);
    if (!error) summary.gallerySaved += 1;
    sort += 1;
  }
}

async function uploadUniqueImages(
  supabase: SupabaseClient,
  folderKey: string,
  uniqueUrls: string[],
): Promise<{ primaryUrl: string | null; galleryPublic: string[]; uploaded: number; failed: number }> {
  const galleryPublic: string[] = [];
  let uploaded = 0;
  let failed = 0;
  let primaryUrl: string | null = null;

  if (uniqueUrls.length === 0) {
    return { primaryUrl: null, galleryPublic: [], uploaded: 0, failed: 0 };
  }

  for (let i = 0; i < uniqueUrls.length; i += 1) {
    const src = uniqueUrls[i];
    try {
      const { buffer, contentType } = await downloadImage(src);
      const pub = await uploadBufferDeterministic(supabase, buffer, contentType, folderKey, i);
      uploaded += 1;
      if (!primaryUrl) primaryUrl = pub;
      else galleryPublic.push(pub);
    } catch {
      failed += 1;
    }
  }

  return { primaryUrl, galleryPublic, uploaded, failed };
}

async function main(): Promise<void> {
  parseEnvLocal();
  const { dryRun, category, maxProducts, explicitLimit } = parseArgs();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey || anonKey;
  if (!supabaseUrl || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }
  const supabase = createClient(supabaseUrl, key);

  const categoryPaths = CATEGORY_PATHS[category];
  const { uid: categoryUid, resolvedPath } = await resolveCategoryUid(categoryPaths);

  const summary = {
    category,
    resolvedPath,
    dryRun,
    fetchedListing: 0,
    fetchedDetails: 0,
    detailFailed: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    imagesFound: 0,
    imageUploaded: 0,
    imageFailed: 0,
    gallerySaved: 0,
    gallerySkipped: 0,
    namesRewritten: 0,
    descriptionsGenerated: 0,
    errors: 0,
    pagesFetched: 0,
    totalAvailable: null as number | null,
  };

  const samples: Record<string, unknown>[] = [];

  const productColumns = await probeProductColumns(supabase);
  const piProbe = await probeProductImagesTable(supabase);

  let page = 1;
  const fallbackParent = displayCategoryFromSlug(category);

  const underProductCap = () =>
    !Number.isFinite(maxProducts) || summary.fetchedListing < maxProducts;

  while (underProductCap()) {
    const { totalCount, items } = await fetchProductPage(categoryUid, page);
    summary.pagesFetched += 1;
    if (summary.totalAvailable === null) summary.totalAvailable = totalCount;

    if (!items.length) break;

    for (const node of items) {
      if (!underProductCap()) break;

      const urlKey = node.url_key?.trim() ?? '';
      const originalTitle = node.name?.trim() ?? '';
      if (!originalTitle || !urlKey) {
        summary.skipped += 1;
        summary.fetchedListing += 1;
        continue;
      }

      summary.fetchedListing += 1;

      const listingPriceVal = node.price_range?.minimum_price?.final_price?.value;
      const listingPrice =
        typeof listingPriceVal === 'number' && Number.isFinite(listingPriceVal)
          ? Math.round(listingPriceVal * 100) / 100
          : null;

      const detail = await fetchRayaProductDetail(urlKey, fallbackParent);
      let specs: Record<string, string> = {};
      let uniqueUrls: string[] = [];
      let priceFinal = listingPrice;
      let priceRegular: number | null = null;

      if (detail.ok) {
        summary.fetchedDetails += 1;
        specs = detail.specsFlat;
        priceFinal = detail.priceFinal ?? listingPrice;
        priceRegular = detail.priceRegular;
        uniqueUrls =
          detail.galleryAbsoluteUrls.length > 0 ? detail.galleryAbsoluteUrls : listingToGalleryUrls(node);
      } else {
        summary.detailFailed += 1;
        uniqueUrls = listingToGalleryUrls(node);
      }

      uniqueUrls = Array.from(new Set(uniqueUrls.filter(Boolean)));
      summary.imagesFound += uniqueUrls.length;

      const categoryForStore = detail.ok ? detail.cleanedCategory : fallbackParent;
      const rewritten = rewriteProductName(originalTitle, specs);
      if (rewritten.trim() && rewritten.trim() !== originalTitle.trim()) summary.namesRewritten += 1;

      const neutralDescription = generateNeutralDescription(specs);
      if (neutralDescription.trim()) summary.descriptionsGenerated += 1;

      const productUrl = rayaProductPageUrl(urlKey);
      const folderKey = sanitizeFolderKey(urlKey);

      if (samples.length < 3) {
        samples.push({
          originalTitle,
          rewrittenName: rewritten,
          productUrl,
          priceFinal,
          priceRegular,
          images: uniqueUrls.length,
          category: categoryForStore,
          fallbackParent,
          detailOk: detail.ok,
        });
      }

      const existingId = await findExistingProductId(
        supabase,
        productColumns,
        productUrl,
        categoryForStore,
        rewritten,
      );

      if (dryRun) {
        if (existingId) summary.updated += 1;
        else summary.inserted += 1;
        continue;
      }

      const { primaryUrl, galleryPublic, uploaded, failed } = await uploadUniqueImages(
        supabase,
        folderKey,
        uniqueUrls,
      );
      summary.imageUploaded += uploaded;
      summary.imageFailed += failed;

      let imageUrl = primaryUrl;
      if (!imageUrl && uniqueUrls.length && failed === uniqueUrls.length) {
        imageUrl = null;
      }

      const specsPayload =
        Object.keys(specs).length > 0 ? specs : null;

      const basePayload: Record<string, unknown> = {
        name_en: rewritten,
        name_ar: rewritten,
        category: categoryForStore,
        price: priceFinal,
        is_active: false,
        image: imageUrl,
        image_url: imageUrl,
      };

      if (productColumns.has('name')) basePayload.name = rewritten;
      if (productColumns.has('stock')) basePayload.stock = 0;
      if (productColumns.has('stock_count')) basePayload.stock_count = 0;

      if (productColumns.has('sku')) {
        basePayload.sku = (detail.ok ? detail.sku : null) || node.sku?.trim() || null;
      }

      if (neutralDescription) {
        if (productColumns.has('description_en')) basePayload.description_en = neutralDescription;
        if (productColumns.has('description_ar')) basePayload.description_ar = neutralDescription;
        if (productColumns.has('description')) basePayload.description = neutralDescription;
      }

      if (productColumns.has('specifications') && specsPayload) basePayload.specifications = specsPayload;

      if (productColumns.has('brand') && detail.ok && detail.brand) basePayload.brand = detail.brand;
      if (productColumns.has('model') && detail.ok && detail.model) basePayload.model = detail.model;

      if (productColumns.has('source_original_name')) basePayload.source_original_name = originalTitle;

      if (productColumns.has('client_approved')) basePayload.client_approved = false;
      if (productColumns.has('needs_review')) basePayload.needs_review = true;
      if (productColumns.has('needs_image')) basePayload.needs_image = !imageUrl;
      if (productColumns.has('needs_price')) basePayload.needs_price = priceFinal == null;
      if (productColumns.has('needs_client_approval')) basePayload.needs_client_approval = true;
      if (productColumns.has('manual_upload_required')) basePayload.manual_upload_required = !imageUrl;
      if (productColumns.has('image_status')) basePayload.image_status = 'needs_review';
      if (productColumns.has('review_status'))
        basePayload.review_status = 'pending_client_review';
      if (productColumns.has('reference_source')) basePayload.reference_source = 'Raya';
      if (productColumns.has('reference_url')) basePayload.reference_url = productUrl;
      if (productColumns.has('image_source_url') && uniqueUrls[0])
        basePayload.image_source_url = uniqueUrls[0];
      if (productColumns.has('market_price') && priceRegular != null)
        basePayload.market_price = priceRegular;
      if (productColumns.has('market_lowest_price_egp') && priceRegular != null)
        basePayload.market_lowest_price_egp = priceRegular;
      if (productColumns.has('old_price_egp') && priceRegular != null)
        basePayload.old_price_egp = priceRegular;
      if (productColumns.has('hidden')) basePayload.hidden = false;

      const filtered = filterPayload(basePayload, productColumns);

      if (existingId) {
        const { error } = await supabase.from('products').update(filtered).eq('id', existingId);
        if (error) {
          summary.errors += 1;
          console.error(`[update] ${existingId}: ${error.message}`);
        } else {
          summary.updated += 1;
          if (piProbe.ok && galleryPublic.length > 0) {
            await insertGallerySupabaseUrls(supabase, piProbe, existingId, galleryPublic, summary);
          } else if (!piProbe.ok && uniqueUrls.length > 1) summary.gallerySkipped += 1;
        }
      } else {
        const { data, error } = await supabase.from('products').insert(filtered).select('id').maybeSingle();
        if (error) {
          summary.errors += 1;
          console.error(`[insert] ${productUrl}: ${error.message}`);
        } else {
          summary.inserted += 1;
          const nid =
            data && typeof data === 'object' && data !== null
              ? String((data as { id?: string }).id ?? '')
              : '';
          if (nid) {
            if (piProbe.ok && galleryPublic.length > 0) {
              await insertGallerySupabaseUrls(supabase, piProbe, nid, galleryPublic, summary);
            } else if (!piProbe.ok && uniqueUrls.length > 1) summary.gallerySkipped += 1;
          }
        }
      }
    }

    const hasMore =
      items.length >= LIST_PAGE_SIZE &&
      (summary.totalAvailable == null || summary.fetchedListing < summary.totalAvailable);
    console.log(
      JSON.stringify({
        pagination: {
          currentPage: page,
          pageSize: LIST_PAGE_SIZE,
          totalFetched: summary.fetchedListing,
          batchItems: items.length,
          hasMore,
          totalAvailable: summary.totalAvailable,
        },
      }),
    );

    if (!underProductCap()) break;
    if (items.length < LIST_PAGE_SIZE) break;
    page += 1;
  }

  console.log(`
RAYA IMPORT SUMMARY
${JSON.stringify(
  {
    ...summary,
    explicitLimit,
    maxProducts: Number.isFinite(maxProducts) ? maxProducts : 'unbounded',
    storageBucket: DEFAULT_BUCKET,
    supabaseAuth: serviceKey ? 'service_role' : 'anon_key',
    product_images_table: piProbe.ok,
    duplicateKeyExample: normalizeProductKey('sample', displayCategoryFromSlug(category)),
  },
  null,
  2,
)}
`);
  if (dryRun && samples.length) {
    console.log('Dry-run sample rows:');
    console.log(JSON.stringify(samples, null, 2));
  }
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
