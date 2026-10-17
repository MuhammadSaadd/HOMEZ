/**
 * Elalfy → Supabase (dry-run default; --apply persists). Images → Storage `products/elalfy-import/…`
 *
 * npx tsx scripts/import-elalfy-products.ts --category grinders --limit 10
 * npx tsx scripts/import-elalfy-products.ts --category grinders --apply
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { downloadImage } from '@/lib/import/raya/images';
import { uploadBufferElalfyImport } from '@/lib/import/raya/images';
import {
  canonicalizeElalfyProductUrl,
  classifyElalfyProduct,
  normalizeNameForDedupe,
  productStorageKey,
} from '@/lib/import/elalfy/normalize';
import type { ElalfyCategorySlug } from '@/lib/import/elalfy/types';
import { scrapeElalfyCategory, fetchHtml, parseElalfyProductPageImages } from '@/lib/import/elalfy/scrape';
import { slugifyCatalogSegment } from '@/lib/catalog/categoryNormalizer';

type Row = Record<string, unknown>;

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

function filterPayload(payload: Record<string, unknown>, columns: Set<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (columns.has(k)) out[k] = v;
  }
  return out;
}

function parseArgs(): { apply: boolean; category: ElalfyCategorySlug; limit: number | null } {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  let category = 'grinders' as ElalfyCategorySlug;
  let limit: number | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--category' && argv[i + 1]) {
      category = argv[i + 1] as ElalfyCategorySlug;
      i += 1;
    } else if (argv[i] === '--limit' && argv[i + 1]) {
      limit = Math.max(0, parseInt(argv[i + 1], 10) || 0);
      i += 1;
    }
  }
  if (!(['grinders', 'kitchen-appliances', 'espresso-machines'] as const).includes(category)) {
    throw new Error('Invalid --category');
  }
  return { apply, category, limit: limit && limit > 0 ? limit : null };
}

async function probeProductColumns(supabase: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await supabase.from('products').select('*').limit(1);
  if (error) throw error;
  const row = data?.[0] as Row | undefined;
  if (!row) return new Set();
  return new Set(Object.keys(row));
}

type PiProbe = { ok: false } | { ok: true; columns: Set<string> };

async function probeProductImages(supabase: SupabaseClient): Promise<PiProbe> {
  const { error, data } = await supabase.from('product_images').select('*').limit(1);
  if (error) return { ok: false };
  const row = data?.[0] as Row | undefined;
  if (!row) return { ok: true, columns: new Set() };
  return { ok: true, columns: new Set(Object.keys(row)) };
}

function isProtectedLegacy(row: Row): boolean {
  const rs = String(row.reference_source ?? '').toLowerCase();
  const ru = String(row.reference_url ?? '').toLowerCase();
  if (rs.includes('raya')) return true;
  if (ru.includes('rayashop') || ru.includes('raya') || ru.includes('fastly.net/graphql')) return true;
  if (rs.includes('cafelax') || ru.includes('cafelax')) return true;
  return false;
}

function primaryImageNeedsFill(row: Row): boolean {
  const u = String(row.image_url ?? row.image ?? '').trim();
  if (!u) return true;
  if (/placeholder|no[-_]?image|woocommerce-placeholder/i.test(u)) return true;
  return false;
}

async function insertGalleryUrls(
  supabase: SupabaseClient,
  probe: PiProbe,
  productId: string,
  urls: string[],
  summary: { gallerySaved: number },
): Promise<void> {
  if (!probe.ok || !urls.length) return;
  const cols = probe.columns;
  const urlField = cols.has('image_url') ? 'image_url' : cols.has('url') ? 'url' : null;
  if (!urlField || !cols.has('product_id')) return;
  let sort = 1;
  for (const publicUrl of urls) {
    const row: Record<string, unknown> = { product_id: productId, [urlField]: publicUrl };
    if (cols.has('sort_order')) row.sort_order = sort;
    const { error } = await supabase.from('product_images').insert(row);
    if (!error) summary.gallerySaved += 1;
    sort += 1;
  }
}

async function findDuplicateRow(supabase: SupabaseClient, cols: Set<string>, c: ReturnType<typeof classifyElalfyProduct>): Promise<Row | null> {
  const url = c.canonicalUrl;
  if (cols.has('reference_url')) {
    const { data } = await supabase.from('products').select('*').eq('reference_url', url).maybeSingle();
    if (data) return data as Row;
  }
  if (cols.has('product_page_url')) {
    const { data } = await supabase.from('products').select('*').eq('product_page_url', url).maybeSingle();
    if (data) return data as Row;
  }
  const sig = normalizeNameForDedupe(c.title);
  const price = c.priceEgp ?? 0;
  const bandLow = Math.max(10, Math.round(price - 5));
  const bandHigh = Math.round(price + 5);
  const { data: pool } = await supabase
    .from('products')
    .select('*')
    .eq('category_parent', c.categoryParent)
    .gte('price', bandLow)
    .lte('price', bandHigh)
    .limit(120);

  for (const row of pool ?? []) {
    const r = row as Row;
    const n = normalizeNameForDedupe(String(r.name_en ?? r.name ?? ''));
    if (sig && n && n === sig) return r;
  }

  return null;
}

async function main(): Promise<void> {
  parseEnvLocal();
  const { apply, category, limit } = parseArgs();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey ?? anonKey;
  if (!supabaseUrl || !key) throw new Error('Missing Supabase URL / key (.env.local)');

  const supabase = createClient(supabaseUrl, key);
  const cols = await probeProductColumns(supabase);
  const piProbe = await probeProductImages(supabase);

  const scraped = await scrapeElalfyCategory(category, {
    maxProducts: limit ?? undefined,
  });

  const summary = {
    category,
    apply,
    pages: scraped.pages,
    rowsParsed: scraped.rows.length,
    importable: 0,
    skippedClassification: 0,
    skippedProtected: 0,
    inserted: 0,
    updated: 0,
    imagesUploaded: 0,
    gallerySaved: 0,
    galleryExtraFromPdp: 0,
    errors: [] as string[],
  };

  for (const listing of scraped.rows) {
    const classified = classifyElalfyProduct(listing, category);
    if (classified.skip) {
      summary.skippedClassification += 1;
      continue;
    }
    summary.importable += 1;

    let gallerySrc: string[] = [];
    if (apply && classified.productUrl) {
      try {
        const pdpHtml = await fetchHtml(classified.productUrl);
        const origin = new URL(classified.productUrl).origin;
        gallerySrc = parseElalfyProductPageImages(pdpHtml, origin);
        summary.galleryExtraFromPdp += gallerySrc.length;
      } catch {
        /* listing image only */
      }
    }
    if (!gallerySrc.length && classified.imageUrl) gallerySrc = [classified.imageUrl];

    const folderKey = productStorageKey(classified);
    const primaryUploaded: string[] = [];
    let uploadFailure = false;
    if (!apply) {
      /* dry-run skips network image upload */
      void folderKey;
    } else if (gallerySrc.length) {
      for (let i = 0; i < gallerySrc.length; i += 1) {
        try {
          const { buffer, contentType } = await downloadImage(gallerySrc[i]!);
          const pub = await uploadBufferElalfyImport(supabase, buffer, contentType, folderKey, i);
          primaryUploaded.push(pub);
          summary.imagesUploaded += 1;
        } catch {
          uploadFailure = true;
        }
      }
    }

    const imagePrimary = primaryUploaded[0] ?? null;
    const galleryRest = primaryUploaded.slice(1);

    const dup = await findDuplicateRow(supabase, cols, classified);
    if (dup && isProtectedLegacy(dup)) {
      summary.skippedProtected += 1;
      continue;
    }

    const nameClean = classified.title.trim();
    const slug = slugifyCatalogSegment(`${classified.categorySlug}-${slugifyCatalogSegment(folderKey)}`.slice(0, 140));

    const basePayload: Row = {
      name_en: nameClean,
      name_ar: nameClean,
      category: classified.categoryDisplay,
      subcategory: classified.subcategory,
      category_parent: classified.categoryParent,
      category_slug: classified.categorySlug,
      price: classified.priceEgp,
      brand: classified.inferredBrand,
      image: imagePrimary,
      image_url: imagePrimary,
      is_active: true,
    };

    if (cols.has('name')) basePayload.name = nameClean;
    if (cols.has('slug')) basePayload.slug = slug;
    if (cols.has('stock_count')) basePayload.stock_count = 8;
    if (cols.has('stock')) basePayload.stock = 8;

    /* Internal lineage only — never surfaced on storefront UX */
    if (cols.has('reference_source')) basePayload.reference_source = 'supplier_feed';
    if (cols.has('reference_url')) basePayload.reference_url = classified.canonicalUrl;
    if (cols.has('product_page_url')) basePayload.product_page_url = canonicalizeElalfyProductUrl(classified.productUrl);

    /* Optional operational flags — match Raya-ish conservatism for review queue */
    if (cols.has('needs_review')) basePayload.needs_review = true;
    if (cols.has('needs_image')) basePayload.needs_image = !imagePrimary;
    if (cols.has('needs_price')) basePayload.needs_price = classified.priceEgp == null;

    /* Market cross — keep Elalfy list as soft reference when column exists */
    if (cols.has('market_lowest_price_egp')) basePayload.market_lowest_price_egp = classified.priceEgp;
    if (cols.has('competitor_name')) basePayload.competitor_name = null;

    const filteredInsert = filterPayload(basePayload, cols);

    if (!apply) {
      if (dup) summary.updated += 1;
      else summary.inserted += 1;
      continue;
    }

    if (dup?.id != null) {
      const existing = dup;
      const id = String(existing.id);
      const patch: Row = { ...filteredInsert };

      if (primaryImageNeedsFill(existing) && imagePrimary) {
        if (cols.has('image')) patch.image = imagePrimary;
        if (cols.has('image_url')) patch.image_url = imagePrimary;
      } else if (uploadFailure || !imagePrimary) {
        delete patch.image;
        delete patch.image_url;
      }

      /* Price merge — never downgrade real retail arbitrarily */
      const exPrice = Number(existing.price ?? 0);
      const nextPrice =
        classified.priceEgp != null ? (exPrice > 10 ? Math.min(exPrice, classified.priceEgp) : classified.priceEgp) : exPrice;

      patch.price = nextPrice;

      if (cols.has('market_price') || cols.has('old_price_egp')) {
        const high = Math.max(exPrice || 0, classified.priceEgp ?? 0, Number(existing.market_price ?? 0));
        if (cols.has('market_price')) patch.market_price = high > nextPrice ? high : Number(existing.market_price ?? 0) || classified.priceEgp;

        if (cols.has('old_price_egp') && high > nextPrice * 1.02) patch.old_price_egp = high;
      }

      const filteredUpdate = filterPayload(patch, cols);
      const { error } = await supabase.from('products').update(filteredUpdate).eq('id', id);
      if (error) summary.errors.push(`${id}: ${error.message}`);
      else {
        summary.updated += 1;
        if (galleryRest.length && piProbe.ok) {
          await insertGalleryUrls(supabase, piProbe, id, galleryRest, summary);
        }
      }
    } else {
      const filtered = filterPayload(
        uploadFailure ? { ...filteredInsert, image: null, image_url: null } : filteredInsert,
        cols,
      );
      const { data, error } = await supabase.from('products').insert(filtered).select('id').maybeSingle();
      if (error) summary.errors.push(`${classified.canonicalUrl}: ${error.message}`);
      else {
        summary.inserted += 1;
        const nid =
          data && typeof data === 'object' ? String((data as { id?: string }).id ?? '') : '';
        if (nid && primaryUploaded.length > 1 && piProbe.ok) {
          await insertGalleryUrls(supabase, piProbe, nid, primaryUploaded.slice(1), summary);
        }
      }
    }
  }

  console.log(JSON.stringify({ ...summary, product_images: piProbe.ok }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
