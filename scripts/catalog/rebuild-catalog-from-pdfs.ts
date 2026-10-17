/**
 * IM ZONE Catalog Rebuild — PDF Primary Source
 *
 * Usage:  npx ts-node scripts/catalog/rebuild-catalog-from-pdfs.ts
 *
 * Sources (PRIMARY):
 *   scripts/specialist_catalog.txt   — coffee, personal care, health, spare parts
 *   scripts/small_appliances_catalog.txt — air fryers, microwaves, kettles, etc.
 *
 * Source (FALLBACK — images only, not for prices):
 *   data/import/batches/*.csv        — btech.com image URLs for matching models
 */

import fs   from 'fs';
import path from 'path';

import type { Category, ProductInput, ProductRow, CatalogSummary, ContaminationReport } from './catalog-types';
import {
  OUTPUT_PATHS,
  WARRANTY_NOTE,
  BRAND_ALLOWLIST,
  VALID_SUBCATEGORIES,
  REJECTION_KEYWORDS_BY_CATEGORY,
  PRICE_RANGES,
  validatePrice,
  isPriceCorrupted,
  isModelSuspicious,
  detectImageFlags,
  scoreImage,
  qualifyActivationStatus,
  qualifySpecsStatus,
  isApprovedImageSource,
  CATEGORY_EXCLUSIONS,
} from './catalog-rules';

// ─── CSV HELPERS ──────────────────────────────────────────────────────────────

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return '""';
  const s = String(val);
  // Always quote; escape inner quotes
  return `"${s.replace(/"/g, '""')}"`;
}

export const CSV_COLUMNS: (keyof ProductRow)[] = [
  'name', 'brand', 'model', 'category', 'subcategory',
  'price', 'market_price',
  'image', 'images', 'image_background_mode',
  'description', 'specifications', 'key_features',
  'warranty_note', 'compatibility',
  'stock', 'is_active', 'is_featured', 'is_offer', 'needs_review',
  'activation_status', 'specs_status', 'pricing_status',
  'image_status', 'image_quality', 'image_flags', 'image_score',
  'reference_source', 'reference_url', 'image_source_url',
  'product_page_url',
  'missing_image_url', 'has_product_page_url', 'missing_price', 'needs_manual_image_extraction',
  'needs_price', 'needs_image', 'needs_client_approval', 'client_approved',
  'source_confidence', 'source_notes',
  'expected_local_filename', 'manual_upload_required', 'manual_image_status',
];

export function rowToCsv(row: ProductRow): string {
  return CSV_COLUMNS.map(col => csvEscape(row[col])).join(',');
}

export function writeCSV(filePath: string, rows: ProductRow[]): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const header = CSV_COLUMNS.join(',');
  const lines  = [header, ...rows.map(rowToCsv)];
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
}

export function writeSummary(summary: CatalogSummary): void {
  fs.mkdirSync(path.dirname(OUTPUT_PATHS.summary), { recursive: true });
  fs.writeFileSync(OUTPUT_PATHS.summary, JSON.stringify(summary, null, 2), 'utf8');
}

// ─── IMAGE HELPERS ────────────────────────────────────────────────────────────

function buildImagesArray(localPath: string, externalUrl: string): string {
  const arr: string[] = [];
  if (localPath) arr.push(localPath);
  if (externalUrl && externalUrl !== localPath) arr.push(externalUrl);
  return JSON.stringify(arr);
}

function localImagePath(category: Category, subcategory: string, model: string): string {
  const catSlug = category.toLowerCase().replace(/\s+/g, '-');
  const subSlug = subcategory.toLowerCase().replace(/[\s&/]+/g, '-').replace(/-+/g, '-');
  const mSlug   = model.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-');
  return `/product-images/${catSlug}/${subSlug}/${mSlug}.webp`;
}

function localCoffeeMachineAssetFilename(brand: string, model: string): string {
  const brandSlug = brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const modelSlug = model.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `${brandSlug}-${modelSlug}.webp`;
}

function expectedLocalAssetFilename(brand: string, model: string): string {
  const brandSlug = brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const modelSlug = model.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `${brandSlug}-${modelSlug}.webp`;
}

// ─── PRODUCT BUILDER ──────────────────────────────────────────────────────────

export function buildProductRow(input: ProductInput): ProductRow {
  const { name, brand, model, category, subcategory, price_egp,
          specs, key_features, description, compatibility,
          image_url, image_source, product_page_url } = input;

  // Local verified asset fallback for Coffee Machines only.
  const localAssetFile = localCoffeeMachineAssetFilename(brand, model);
  const localAssetDiskPath = path.resolve(
    process.cwd(),
    'public',
    'catalog',
    'coffee-machines',
    localAssetFile,
  );
  const localAssetPublicPath = `/catalog/coffee-machines/${localAssetFile}`;
  const hasLocalAsset = category === 'Coffee Machines' && fs.existsSync(localAssetDiskPath);
  const resolvedImageUrl = image_url && image_url.trim()
    ? image_url
    : hasLocalAsset
      ? localAssetPublicPath
      : '';
  const resolvedImageSource = image_source && image_source.trim()
    ? image_source
    : hasLocalAsset
      ? 'Local Verified Asset'
      : '';

  // --- price ---
  const priceNum = price_egp ?? null;
  let pricingStatus = validatePrice(priceNum, subcategory);
  if (priceNum !== null && isPriceCorrupted(priceNum, model, subcategory)) {
    pricingStatus = 'reject';
  }
  const priceVal = (priceNum !== null && pricingStatus !== 'reject') ? priceNum : '';

  // --- image ---
  const imgFlags  = resolvedImageUrl ? detectImageFlags(resolvedImageUrl) : [];
  const imgScore  = resolvedImageUrl ? scoreImage(resolvedImageUrl, resolvedImageSource, imgFlags) : 0;
  const imgStatus = !resolvedImageUrl
    ? 'review'
    : imgFlags.length > 0
      ? 'review'
      : isApprovedImageSource(resolvedImageSource) || resolvedImageSource === 'Local Verified Asset'
        ? 'clean'
        : 'review';   // Cafelax/Shopify CDN = clean shot but not approved source
  const imgBgMode = resolvedImageUrl
    ? (resolvedImageUrl.includes('.png') ? 'transparent_like' : 'white_packshot')
    : 'needs_cleanup';
  const localImg  = resolvedImageUrl ? localImagePath(category, subcategory, model || name) : '';
  const hasProductPageUrl = Boolean(product_page_url && product_page_url.trim());
  const missingImageUrl   = !resolvedImageUrl;
  const missingPrice      = priceVal === '';
  const needsManualImageExtraction = missingImageUrl && hasProductPageUrl;
  const expectedLocalFilename = input.expected_local_filename || expectedLocalAssetFilename(brand, model);
  const needsPrice = input.needs_price ?? missingPrice;
  const needsImage = input.needs_image ?? missingImageUrl;
  const needsClientApproval = input.needs_client_approval ?? true;
  const clientApproved = input.client_approved ?? false;
  const sourceConfidence = input.source_confidence ?? (priceNum !== null ? 'medium' : 'low');
  const sourceNotes = input.source_notes ?? '';
  const manualUploadRequired = input.manual_upload_required ?? needsImage;
  const manualImageStatus = (input.manual_image_status ??
    (resolvedImageUrl
      ? 'ready'
      : hasLocalAsset
        ? 'local_pending'
        : 'missing')) as 'missing' | 'local_pending' | 'ready';

  // --- specs ---
  const specsStatus = qualifySpecsStatus(specs);

  // --- model suspicious? ---
  const modelNote = isModelSuspicious(model) ? ['suspicious_model_id'] : [];
  const allFlags  = [...imgFlags, ...modelNote];

  // --- features validation ---
  const validFeatures = key_features.filter(f => f && f.trim().length > 0).slice(0, 6);

  // --- assemble row ---
  const row: ProductRow = {
    name,
    brand,
    model,
    category,
    subcategory,
    price:               priceVal,
    market_price:        priceVal,
    image:               localImg,
    images:              buildImagesArray(localImg, resolvedImageUrl ?? ''),
    image_background_mode: imgBgMode,
    description,
    specifications:      JSON.stringify(specs),
    key_features:        JSON.stringify(validFeatures),
    warranty_note:       WARRANTY_NOTE,
    compatibility:       compatibility ?? '',
    stock:               10,
    is_active:           false,
    is_featured:         false,
    is_offer:            false,
    needs_review:        false,   // set after qualification
    activation_status:   'review', // set after qualification
    specs_status:        specsStatus,
    pricing_status:      pricingStatus,
    image_status:        imgStatus,
    image_quality:       imgScore >= 80 ? 'high' : imgScore >= 50 ? 'medium' : '',
    image_flags:         JSON.stringify(allFlags),
    image_score:         imgScore || '',
    reference_source:    resolvedImageSource || 'PDF Catalog',
    reference_url:       product_page_url ?? '',
    image_source_url:    resolvedImageUrl ?? '',
    product_page_url:    product_page_url ?? '',
    missing_image_url:   missingImageUrl,
    has_product_page_url: hasProductPageUrl,
    missing_price:       missingPrice,
    needs_manual_image_extraction: needsManualImageExtraction,
    needs_price:         needsPrice,
    needs_image:         needsImage,
    needs_client_approval: needsClientApproval,
    client_approved:     clientApproved,
    source_confidence:   sourceConfidence,
    source_notes:        sourceNotes,
    expected_local_filename: expectedLocalFilename,
    manual_upload_required: manualUploadRequired,
    manual_image_status: manualImageStatus,
  };

  // --- final activation ---
  const activation = qualifyActivationStatus({
    pricing_status: row.pricing_status,
    image_status:   row.image_status,
    description:    row.description,
    key_features:   row.key_features,
    brand:          row.brand,
    category:       row.category,
    client_approved: row.client_approved,
  });
  row.activation_status = activation;
  row.needs_review       = activation === 'review';

  return row;
}

// ─── CONTAMINATION FILTER ─────────────────────────────────────────────────────

export function isContaminated(name: string, category: Category): boolean {
  const patterns = REJECTION_KEYWORDS_BY_CATEGORY[category] ?? [];
  return patterns.some(re => re.test(name));
}

export function hasCategoryMismatch(name: string, category: Category): boolean {
  const exclusions = CATEGORY_EXCLUSIONS[category] ?? [];
  return exclusions.some(re => re.test(name));
}

// ─── CATALOG PROCESSOR ───────────────────────────────────────────────────────

export interface ProcessResult {
  ready: ProductRow[];
  review: ProductRow[];
  contamination: ContaminationReport;
}

export function processProducts(
  inputs: ProductInput[],
  category: Category,
): ProcessResult {
  const ready:   ProductRow[] = [];
  const review:  ProductRow[] = [];
  const contamination: ContaminationReport = {
    energy_drinks_removed:            0,
    candy_removed:                    0,
    syrups_removed:                   0,
    food_items_removed:               0,
    non_appliance_machines_removed:   0,
    corrupted_prices_fixed:           0,
    barcode_models_flagged:           0,
    wrong_category_moved:             0,
  };

  for (const input of inputs) {
    // Contamination check
    if (isContaminated(input.name, category)) {
      if (/syrup|monin|giffard/i.test(input.name)) contamination.syrups_removed++;
      else if (/energy|red bull|monster|prime|gatorade/i.test(input.name)) contamination.energy_drinks_removed++;
      else if (/candy|chupa|warhead/i.test(input.name)) contamination.candy_removed++;
      else if (/ice pop|slushi|frozen/i.test(input.name)) contamination.non_appliance_machines_removed++;
      else contamination.food_items_removed++;
      continue;
    }

    // Category mismatch check
    if (hasCategoryMismatch(input.name, category)) {
      contamination.wrong_category_moved++;
      continue;
    }

    // Build row
    const row = buildProductRow(input);

    // Track corruption patterns
    if (isModelSuspicious(input.model)) contamination.barcode_models_flagged++;
    if (
      input.price_egp !== null &&
      isPriceCorrupted(input.price_egp, input.model, input.subcategory)
    ) contamination.corrupted_prices_fixed++;

    if (row.activation_status === 'ready') ready.push(row);
    else                                   review.push(row);
  }

  return { ready, review, contamination };
}

// ─── SUMMARY BUILDER ──────────────────────────────────────────────────────────

export function buildSummary(
  byCategory: Record<Category, ProcessResult>,
  totalInput: number,
): CatalogSummary {
  const readyByCategory:  Record<string, number> = {};
  const reviewByCategory: Record<string, number> = {};
  const topBrands:        Record<string, string[]> = {};
  let missingImage = 0, missingPrice = 0;
  let missingImageUrlCount = 0;
  let hasProductPageUrlCount = 0;
  let missingPriceCount = 0;
  let needsManualImageExtractionCount = 0;
  let withProductPageButMissingImage = 0;
  let missingProductPageAndImage = 0;
  let coffeeProductsWithProductPageUrl = 0;
  let coffeeProductsStillNeedingImageSourcing = 0;
  let smallAppliancesMissingPrices = 0;
  let specsComplete = 0, specsPartial = 0, specsMissing = 0;
  let contamination: ContaminationReport = {
    energy_drinks_removed: 0, candy_removed: 0, syrups_removed: 0,
    food_items_removed: 0, non_appliance_machines_removed: 0,
    corrupted_prices_fixed: 0, barcode_models_flagged: 0, wrong_category_moved: 0,
  };

  for (const [cat, result] of Object.entries(byCategory) as [Category, ProcessResult][]) {
    readyByCategory[cat]  = result.ready.length;
    reviewByCategory[cat] = result.review.length;

    const all = [...result.ready, ...result.review];
    topBrands[cat] = Array.from(new Set(all.map(r => r.brand).filter(Boolean))).slice(0, 10);

    for (const row of all) {
      if (!row.image)                            missingImage++;
      if (row.price === '' || row.price === 0)   missingPrice++;
      if (row.missing_image_url)                 missingImageUrlCount++;
      if (row.has_product_page_url)              hasProductPageUrlCount++;
      if (row.missing_price)                     missingPriceCount++;
      if (row.needs_manual_image_extraction)     needsManualImageExtractionCount++;
      if (row.has_product_page_url && row.missing_image_url) withProductPageButMissingImage++;
      if (!row.has_product_page_url && row.missing_image_url) missingProductPageAndImage++;
      if (cat === 'Coffee Machines' && row.has_product_page_url) coffeeProductsWithProductPageUrl++;
      if (cat === 'Coffee Machines' && row.missing_image_url) coffeeProductsStillNeedingImageSourcing++;
      if (cat === 'Small Appliances' && row.missing_price) smallAppliancesMissingPrices++;
      if (row.specs_status === 'complete')        specsComplete++;
      else if (row.specs_status === 'partial')    specsPartial++;
      else                                        specsMissing++;
    }

    // Merge contamination counters
    for (const key of Object.keys(contamination) as (keyof ContaminationReport)[]) {
      (contamination[key] as number) += result.contamination[key] as number;
    }
  }

  return {
    build_date:               new Date().toISOString().slice(0, 10),
    total_input_rows:         totalInput,
    ready_rows_by_category:   readyByCategory,
    review_rows_by_category:  reviewByCategory,
    missing_image_count:      missingImage,
    missing_price_count:      missingPrice,
    specs_complete:           specsComplete,
    specs_partial:            specsPartial,
    specs_missing:            specsMissing,
    top_brands_by_category:   topBrands,
    contamination_removed:    contamination,
    review_reason_counts: {
      missing_image_url: missingImageUrlCount,
      has_product_page_url: hasProductPageUrlCount,
      missing_price: missingPriceCount,
      needs_manual_image_extraction: needsManualImageExtractionCount,
      with_product_page_but_missing_image: withProductPageButMissingImage,
      missing_product_page_and_image: missingProductPageAndImage,
    },
    coffee_products_with_product_page_url: coffeeProductsWithProductPageUrl,
    coffee_products_still_needing_image_sourcing: coffeeProductsStillNeedingImageSourcing,
    small_appliances_missing_prices: smallAppliancesMissingPrices,
    remaining_risks: [
      'Small Appliances: no EGP prices in PDF — all in review until manually verified',
      'Personal Care: no images sourced yet — image_status=review for all',
      'Health Care: no images sourced yet — image_status=review for all',
      'Spare Parts: price ranges only, no exact EGP prices — all in review',
      'Coffee Capsules: Cafelax prices may differ from btech/amazon market prices',
      'Coffee Machines: HiBrew/MaxxPresso not in specialist PDF — needs manual validation',
      'Models with barcode/EAN IDs must be corrected before activation',
    ],
    build_result: 'partial',
  };
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

export async function main(): Promise<void> {
  // Product datasets are imported from separate data files (next step)
  // Each dataset file exports: ProductInput[]
  const datasets: Record<Category, ProductInput[]> = {
    'Coffee':           (await import('./data/coffee-products')).default,
    'Coffee Machines':  (await import('./data/coffee-machines-products')).default,
    'Small Appliances': (await import('./data/small-appliances-products')).default,
    'Personal Care':    (await import('./data/personal-care-products')).default,
    'Health Care':      (await import('./data/health-care-products')).default,
    'Spare Parts':      (await import('./data/spare-parts-products')).default,
  };

  const totalInput = Object.values(datasets).reduce((s, d) => s + d.length, 0);
  const byCategory = {} as Record<Category, ProcessResult>;

  for (const [cat, inputs] of Object.entries(datasets) as [Category, ProductInput[]][]) {
    const result = processProducts(inputs, cat);
    byCategory[cat] = result;

    writeCSV(OUTPUT_PATHS.ready[categoryKey(cat)],  result.ready);
    writeCSV(OUTPUT_PATHS.review[categoryKey(cat)], result.review);
  }

  const summary = buildSummary(byCategory, totalInput);
  writeSummary(summary);

  // ── Print compact build report ──
  console.log('\n── IM ZONE Catalog Rebuild ──');
  console.log(`Date : ${summary.build_date}`);
  console.log(`Input: ${totalInput} products`);
  console.log('');
  console.log('READY  rows by category:');
  for (const [k, v] of Object.entries(summary.ready_rows_by_category))
    console.log(`  ${k.padEnd(20)} ${v}`);
  console.log('');
  console.log('REVIEW rows by category:');
  for (const [k, v] of Object.entries(summary.review_rows_by_category))
    console.log(`  ${k.padEnd(20)} ${v}`);
  console.log('');
  console.log('Contamination removed:');
  const c = summary.contamination_removed;
  console.log(`  Energy drinks  ${c.energy_drinks_removed}`);
  console.log(`  Candy/sweets   ${c.candy_removed}`);
  console.log(`  Syrups         ${c.syrups_removed}`);
  console.log(`  Food items     ${c.food_items_removed}`);
  console.log(`  Non-appliances ${c.non_appliance_machines_removed}`);
  console.log(`  Corrupted prices flagged  ${c.corrupted_prices_fixed}`);
  console.log(`  Barcode model IDs flagged ${c.barcode_models_flagged}`);
  console.log(`  Wrong-category moved      ${c.wrong_category_moved}`);
  console.log('');
  console.log(`Missing images : ${summary.missing_image_count}`);
  console.log(`Missing prices : ${summary.missing_price_count}`);
  console.log('');
  console.log('Review reason counts:');
  console.log(`  missing_image_url                 ${summary.review_reason_counts.missing_image_url}`);
  console.log(`  has_product_page_url              ${summary.review_reason_counts.has_product_page_url}`);
  console.log(`  missing_price                     ${summary.review_reason_counts.missing_price}`);
  console.log(`  needs_manual_image_extraction     ${summary.review_reason_counts.needs_manual_image_extraction}`);
  console.log(`  with_page_but_missing_image       ${summary.review_reason_counts.with_product_page_but_missing_image}`);
  console.log(`  missing_page_and_image            ${summary.review_reason_counts.missing_product_page_and_image}`);
  console.log('');
  console.log('Focused pipeline counters:');
  console.log(`  Coffee with product_page_url      ${summary.coffee_products_with_product_page_url}`);
  console.log(`  Coffee needing image sourcing     ${summary.coffee_products_still_needing_image_sourcing}`);
  console.log(`  Small appliances missing prices   ${summary.small_appliances_missing_prices}`);
  console.log('');
  console.log('Remaining risks:');
  summary.remaining_risks.forEach(r => console.log(`  ⚠ ${r}`));
  console.log('\nBuild result:', summary.build_result.toUpperCase());
}

// ─── UTILITY ─────────────────────────────────────────────────────────────────

type CategoryKey = 'coffee' | 'coffee_machines' | 'small_appliances' | 'personal_care' | 'health_care' | 'spare_parts';

function categoryKey(cat: Category): CategoryKey {
  return cat.toLowerCase().replace(/\s+/g, '_') as CategoryKey;
}

// Run if called directly
main().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
