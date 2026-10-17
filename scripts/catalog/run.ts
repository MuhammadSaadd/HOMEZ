import fs from "node:fs/promises";
import path from "node:path";
import {
  AUDIT_DIR,
  AuditRecord,
  BATCHES_DIR,
  CatalogInput,
  CategoryCoverage,
  IMAGES_DIR,
  IMPORT_DIR,
  INPUT_FILE,
  NormalizedProduct,
  PriceReference,
  RAW_DIR,
} from "./config";
import { exportProducts, exportProductsToFile, exportRowsToFile } from "./export";
import { extractProducts } from "./extract";
import { downloadProductImage, writeAudit } from "./images";
import { normalizeProduct } from "./normalize";

type ExtractedWithInput = {
  inputKey: string;
  input: CatalogInput;
  product: NormalizedProduct;
};

type PricingAudit = {
  product_key: string;
  name: string;
  source_prices: PriceReference[];
  lowest_price: string;
  selected_price: string;
  warning?: string;
};

type DuplicateAudit = {
  product_key: string;
  master_name: string;
  merged_count: number;
  references: PriceReference[];
};

const BRAND_ALIASES: Record<string, string> = {
  "بلاك اند ديكر": "black and decker",
  "بلاك آند ديكر": "black and decker",
  "فيليبس": "philips",
  "فريش": "fresh",
  "كينوود": "kenwood",
  "براون": "braun",
  "تيفال": "tefal",
  "مولينكس": "moulinex",
  "ديلونجي": "delonghi",
  "بوش": "bosch",
  "تورنيدو": "tornado",
  "شارب": "sharp",
};

async function ensureFolders() {
  await Promise.all([
    fs.mkdir(IMPORT_DIR, { recursive: true }),
    fs.mkdir(RAW_DIR, { recursive: true }),
    fs.mkdir(AUDIT_DIR, { recursive: true }),
    fs.mkdir(path.join(AUDIT_DIR, "failed_pages"), { recursive: true }),
    fs.mkdir(BATCHES_DIR, { recursive: true }),
    fs.mkdir(IMAGES_DIR, { recursive: true }),
  ]);
}

async function readInputs(): Promise<CatalogInput[]> {
  const raw = await fs.readFile(INPUT_FILE, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("input.json must be an array");
  return parsed.filter((input) => input.source !== "Ehab Center");
}

function cleanText(value: string | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

function normalizeBrand(value: string): string {
  const lower = cleanText(value).toLowerCase();
  return BRAND_ALIASES[lower] || lower.replace(/&/g, "and").replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
}

function normalizeName(value: string): string {
  return cleanText(value)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .replace(/\b(egp|جنيه|black and decker)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "").replace(/\.(html?|aspx?)$/i, "").toLowerCase();
  } catch {
    return "";
  }
}

function productKey(product: NormalizedProduct): string {
  const brand = normalizeBrand(product.brand);
  const model = normalizeName(product.model);
  if (brand && model) return `brand-model:${brand}:${model}`;
  const slug = slugFromUrl(product.reference_url);
  if (slug) return `slug:${slug}`;
  return `name:${normalizeName(product.name)}`;
}

function numericPrice(value: string): number | null {
  const numeric = Number(cleanText(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function betterImageCandidate(current: NormalizedProduct, candidate: NormalizedProduct): NormalizedProduct {
  const currentRejectedSource =
    current.reference_source === "Ehab Center" ||
    current.reference_source === "Modyhan" ||
    current.image_source_url.includes("ehabcenter.com") ||
    current.image_source_url.includes("modyhan.com");
  const candidateCleanSource =
    candidate.reference_source !== "Ehab Center" &&
    candidate.reference_source !== "Modyhan" &&
    !candidate.image_source_url.includes("ehabcenter.com") &&
    !candidate.image_source_url.includes("modyhan.com");
  if (currentRejectedSource && candidateCleanSource) return candidate;
  if (!current.image_source_url && candidate.image_source_url) return candidate;
  if (current.name_audit_reason && !candidate.name_audit_reason) return candidate;
  return current;
}

function mergeProduct(existing: NormalizedProduct, incoming: NormalizedProduct): NormalizedProduct {
  const priceReferences = [...(existing.price_references || []), ...(incoming.price_references || [])].filter(
    (ref, index, refs) => refs.findIndex((item) => item.source === ref.source && item.url === ref.url && item.price === ref.price) === index,
  );
  const allReferenceUrls = [...(existing.all_reference_urls || []), ...(incoming.all_reference_urls || [])].filter(
    (url, index, urls) => urls.indexOf(url) === index,
  );
  const imageOwner = betterImageCandidate(existing, incoming);
  const originalEhabImageUrl = existing.original_ehab_image_url || incoming.original_ehab_image_url;
  const originalModyhanImageUrl = existing.original_modyhan_image_url || incoming.original_modyhan_image_url;
  const hasCleanImageSource = Boolean(
    imageOwner.image_source_url &&
      !imageOwner.image_source_url.includes("ehabcenter.com") &&
      !imageOwner.image_source_url.includes("modyhan.com") &&
      imageOwner.reference_source !== "Ehab Center" &&
      imageOwner.reference_source !== "Modyhan",
  );

  return {
    ...existing,
    brand: existing.brand || incoming.brand,
    model: existing.model || incoming.model,
    price_references: priceReferences,
    all_reference_urls: allReferenceUrls,
    reference_url: allReferenceUrls[0] || existing.reference_url,
    reference_source:
      ["Ehab Center", "Modyhan"].includes(existing.reference_source) && !["Ehab Center", "Modyhan"].includes(incoming.reference_source)
        ? incoming.reference_source
        : existing.reference_source,
    image_source_url: imageOwner.image_source_url,
    original_ehab_image_url: originalEhabImageUrl,
    original_modyhan_image_url: originalModyhanImageUrl,
    final_image_source: hasCleanImageSource ? imageOwner.reference_source : "",
    image_replacement_needed: Boolean((originalEhabImageUrl || originalModyhanImageUrl) && !hasCleanImageSource),
  };
}

function applyPricing(product: NormalizedProduct, key: string): { product: NormalizedProduct; audit: PricingAudit } {
  const refs = (product.price_references || []).filter((ref) => numericPrice(ref.price) !== null);
  const prices = refs.map((ref) => numericPrice(ref.price) as number);
  let warning = "";
    if (!prices.length) {
      warning = "no price";
  } else {
    const min = Math.min.apply(null, prices);
    const max = Math.max.apply(null, prices);
    if (min > 0 && (max - min) / min > 0.1) warning = "source prices conflict";
    if (min < 20 || min > 300000) warning = warning ? `${warning}; price unusually low/high` : "price unusually low/high";
  }

  const lowest = prices.length ? String(Math.min.apply(null, prices)) : "";
  product.market_price = lowest;
  product.price = lowest;
  product.price_strategy = refs.length > 1 ? (warning ? "needs_manual_check" : "lowest_observed_multi_source") : refs.length === 1 ? "single_source" : "needs_manual_check";
  product.pricing_warning = Boolean(warning);
  product.price_warning = warning || undefined;

  return {
    product,
    audit: {
      product_key: key,
      name: product.name,
      source_prices: product.price_references || [],
      lowest_price: lowest,
      selected_price: lowest,
      warning: warning || undefined,
    },
  };
}

function inputKey(input: CatalogInput): string {
  return `${input.source || "B.TECH"}|${input.subcategory}|${input.url}`;
}

async function main() {
  await ensureFolders();
  const inputs = await readInputs();
  const audit: AuditRecord[] = [];
  const coverageSeeds = new Map<string, CategoryCoverage>();
  const extractedRows: ExtractedWithInput[] = [];

  for (const input of inputs) {
    const key = inputKey(input);
    coverageSeeds.set(key, {
      source: input.source || "B.TECH",
      category: input.category,
      subcategory: input.subcategory,
      url: input.url,
      products_found: 0,
      products_exported: 0,
      duplicates_removed: 0,
      images_downloaded: 0,
      images_rejected: 0,
      bad_name_count: 0,
      missing_image_count: 0,
      status: "failed",
    });

    try {
      const extracted = await extractProducts(input);
      coverageSeeds.get(key)!.products_found = extracted.length;
      for (const product of extracted) {
        extractedRows.push({ inputKey: key, input, product: normalizeProduct(product) });
      }
    } catch (error) {
      coverageSeeds.get(key)!.failure_reason = error instanceof Error ? error.message : "category scrape failed";
      audit.push({
        status: "failed",
        source: input.source || "B.TECH",
        url: input.url,
        reason: coverageSeeds.get(key)!.failure_reason,
      });
    }
  }

  const merged = new Map<string, NormalizedProduct>();
  const membership = new Map<string, Set<string>>();
  const duplicateGroups = new Map<string, NormalizedProduct[]>();
  for (const row of extractedRows) {
    const key = productKey(row.product);
    if (!duplicateGroups.has(key)) duplicateGroups.set(key, []);
    duplicateGroups.get(key)!.push(row.product);
    merged.set(key, merged.has(key) ? mergeProduct(merged.get(key)!, row.product) : row.product);
    if (!membership.has(key)) membership.set(key, new Set<string>());
    membership.get(key)!.add(row.inputKey);
  }

  const pricingAudit: PricingAudit[] = [];
  const duplicateAudit: DuplicateAudit[] = [];
  const products: NormalizedProduct[] = [];
  for (const entry of Array.from(merged.entries())) {
    const priced = applyPricing(entry[1], entry[0]);
    pricingAudit.push(priced.audit);
    products.push(priced.product);
    const group = duplicateGroups.get(entry[0]) || [];
    if (group.length > 1) {
      duplicateAudit.push({
        product_key: entry[0],
        master_name: priced.product.name,
        merged_count: group.length,
        references: group.flatMap((item) => item.price_references || []),
      });
    }
  }

  for (const product of products) {
    const hasEhabReference = Boolean(product.price_references?.some((reference) => reference.source === "Ehab Center"));
    const hasModyhanReference = Boolean(product.price_references?.some((reference) => reference.source === "Modyhan"));
    const image = await downloadProductImage(product);
    const reasons = [];
    if (product.name_audit_reason) reasons.push(`bad name: ${product.name_audit_reason}`);
    if (product.price_warning) reasons.push(`price: ${product.price_warning}`);

    if (image.ok && image.imagePath) {
      product.image = image.imagePath;
      product.image_status = "ready";
      product.image_quality = "clean_source_image";
      product.image_rejection_reason = "";
      product.final_image_source = product.reference_source;
      product.image_replacement_needed = Boolean((hasEhabReference || hasModyhanReference) && ["Ehab Center", "Modyhan"].includes(product.final_image_source));
      audit.push({
        status: "accepted",
        source: product.reference_source,
        url: product.reference_url,
        name: product.name,
        imageSourceUrl: product.image_source_url,
        imagePath: product.image,
        reason: reasons.join("; ") || undefined,
        priceReferences: product.price_references,
        originalEhabImageUrl: product.original_ehab_image_url,
        originalModyhanImageUrl: product.original_modyhan_image_url,
        finalImageSource: product.final_image_source,
        imageReplacementNeeded: product.image_replacement_needed,
      });
    } else {
      reasons.push(`image: ${image.reason || "image rejected"}`);
      product.image_status =
        image.reason === "missing image url" || image.reason === "ehab_source_image_rejected_watermark_risk" || image.reason === "modyhan_watermark"
          ? "missing"
          : "rejected";
      product.image_quality = "";
      product.image_rejection_reason =
        hasEhabReference && (product.reference_source === "Ehab Center" || product.image_source_url.includes("ehabcenter.com") || !product.image_source_url)
          ? "ehab_source_image_rejected_watermark_risk"
          : hasModyhanReference && (product.reference_source === "Modyhan" || product.image_source_url.includes("modyhan.com") || !product.image_source_url)
            ? "modyhan_watermark"
          : image.reason || "image rejected";
      product.final_image_source = "";
      product.image_replacement_needed = hasEhabReference || hasModyhanReference;
      audit.push({
        status: "rejected",
        source: product.reference_source,
        url: product.reference_url,
        name: product.name,
        imageSourceUrl: product.image_source_url,
        reason: reasons.join("; "),
        priceReferences: product.price_references,
        originalEhabImageUrl: product.original_ehab_image_url,
        originalModyhanImageUrl: product.original_modyhan_image_url,
        finalImageSource: product.final_image_source,
        imageReplacementNeeded: product.image_replacement_needed,
      });
    }
    const validName = !product.name_audit_reason && product.name.length >= 8;
    const validScope = Boolean(product.category && product.subcategory);
    product.needs_review = !(validName && validScope && product.price && product.image_status === "ready" && !product.pricing_warning);
  }

  const coverage = Array.from(coverageSeeds.entries()).map(([key, seed]) => {
    const productKeys = Array.from(membership.entries())
      .filter((entry) => entry[1].has(key))
      .map((entry) => entry[0]);
    const items = productKeys.map((productKeyValue) => merged.get(productKeyValue)!).filter(Boolean);
    const productsExported = items.length;
    const imagesDownloaded = items.filter((product) => Boolean(product.image)).length;
    const badNameCount = items.filter((product) => Boolean(product.name_audit_reason)).length;
    const imagesRejected = items.filter((product) => !product.image).length;
    const duplicatesRemoved = Math.max(0, seed.products_found - productsExported);
    const failureReason = seed.failure_reason || (seed.products_found === 0 ? "no products extracted" : undefined);
    const status: CategoryCoverage["status"] =
      seed.products_found === 0 || productsExported === 0
        ? "failed"
        : badNameCount > 0 || imagesDownloaded === 0 || imagesRejected > productsExported * 0.75
          ? "weak"
          : "ok";

    return {
      ...seed,
      products_exported: productsExported,
      duplicates_removed: duplicatesRemoved,
      images_downloaded: imagesDownloaded,
      images_rejected: imagesRejected,
      bad_name_count: badNameCount,
      missing_image_count: imagesRejected,
      status,
      failure_reason: status === "failed" ? failureReason : undefined,
    };
  });

  await exportProducts(products);
  await writeAudit(audit);
  await fs.writeFile(path.join(AUDIT_DIR, "category_coverage.json"), JSON.stringify(coverage, null, 2));
  await fs.writeFile(path.join(AUDIT_DIR, "pricing_audit.json"), JSON.stringify(pricingAudit, null, 2));
  await fs.writeFile(path.join(AUDIT_DIR, "duplicates.json"), JSON.stringify(duplicateAudit, null, 2));

  const readyProducts = products.filter((product) => product.image_status === "ready" && !product.needs_review);
  const missingImages = products.filter((product) => product.image_status === "missing");
  const needsReview = products.filter((product) => product.needs_review);
  const pricingWarningRows = products.filter((product) => product.pricing_warning);
  await exportProductsToFile(path.join(BATCHES_DIR, "all_products_ready.csv"), readyProducts);
  await exportProductsToFile(path.join(BATCHES_DIR, "all_products_missing_images.csv"), missingImages);
  await exportProductsToFile(path.join(BATCHES_DIR, "all_products_needs_review.csv"), needsReview);
  await exportProductsToFile(path.join(BATCHES_DIR, "pricing_warnings.csv"), pricingWarningRows);
  await fs.writeFile(
    path.join(AUDIT_DIR, "import_readiness_summary.json"),
    JSON.stringify(
      {
        total_products_extracted_raw: extractedRows.length,
        total_products_exported_after_dedupe: products.length,
        ready_products_with_images: readyProducts.length,
        products_missing_images: missingImages.length,
        needs_review_products: needsReview.length,
        duplicates_removed: Math.max(0, extractedRows.length - products.length),
        pricing_warnings_count: pricingWarningRows.length,
        ehab_products_found: products.filter((product) => product.price_references?.some((reference) => reference.source === "Ehab Center")).length,
        ehab_products_with_clean_replacement_images: products.filter(
          (product) =>
            product.price_references?.some((reference) => reference.source === "Ehab Center") &&
            product.image_status === "ready" &&
            product.final_image_source &&
            product.final_image_source !== "Ehab Center",
        ).length,
        ehab_products_missing_images: products.filter(
          (product) => product.price_references?.some((reference) => reference.source === "Ehab Center") && product.image_status === "missing",
        ).length,
      },
      null,
      2,
    ),
  );

  const duplicateCount = Math.max(0, extractedRows.length - products.length);
  const pricingWarnings = pricingWarningRows.length;
  const imageRejections = audit.filter((record) => record.status === "rejected").length;
  console.log(`Catalog run complete: ${products.length} products exported, ${audit.length} audit records.`);
  console.log(`Raw extracted: ${extractedRows.length}`);
  console.log(`Ready products with images: ${readyProducts.length}`);
  console.log(`Missing images: ${missingImages.length}`);
  console.log(`Duplicates removed: ${duplicateCount}`);
  console.log(`Pricing warnings count: ${pricingWarnings}`);
  console.log(`Image rejection count: ${imageRejections}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
