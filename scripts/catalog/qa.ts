import fs from "node:fs/promises";
import { Dirent } from "node:fs";
import path from "node:path";
import { AUDIT_DIR, BATCHES_DIR, IMPORT_DIR, ROOT_DIR } from "./config";
import { exportRowsToFile } from "./export";

type Row = Record<string, string>;

const READY_CSV = path.join(BATCHES_DIR, "all_products_ready.csv");
const PRODUCTS_CSV = path.join(IMPORT_DIR, "products_import.csv");
const CLEAN_CSV = path.join(BATCHES_DIR, "import_ready_clean.csv");
const FINAL_CSV = path.join(BATCHES_DIR, "import_ready_final.csv");
const BAD_NAMES_CSV = path.join(BATCHES_DIR, "bad_names.csv");
const PRICING_REVIEW_CSV = path.join(BATCHES_DIR, "pricing_review_required.csv");
const COFFEE_CSV = path.join(BATCHES_DIR, "coffee_import_ready.csv");
const SMALL_APPLIANCES_CSV = path.join(BATCHES_DIR, "small_appliances_import_ready.csv");
const COFFEE_MACHINES_CSV = path.join(BATCHES_DIR, "coffee_machines_import_ready.csv");
const SPARE_PARTS_CSV = path.join(BATCHES_DIR, "spare_parts_import_ready.csv");
const SPARE_PARTS_RECOVERED_READY_CSV = path.join(BATCHES_DIR, "spare_parts_recovered_ready.csv");
const SPARE_PARTS_NEEDS_REVIEW_CSV = path.join(BATCHES_DIR, "spare_parts_needs_review.csv");
const BALANCED_CSV = path.join(BATCHES_DIR, "import_ready_balanced.csv");
const QA_JSON = path.join(AUDIT_DIR, "final_catalog_qa.json");
const QA_MD = path.join(AUDIT_DIR, "final_catalog_qa.md");
const BALANCE_JSON = path.join(AUDIT_DIR, "final_import_balance.json");
const SPARE_PARTS_REPORT_JSON = path.join(AUDIT_DIR, "spare_parts_report.json");
const IMAGE_ROOT = path.join(ROOT_DIR, "public", "product-images");

const MEANINGFUL_PRODUCT_WORDS = [
  "air",
  "appliance",
  "bean",
  "beverage",
  "blender",
  "capsule",
  "capsules",
  "carafe",
  "cleaner",
  "coffee",
  "cooler",
  "drink",
  "dryer",
  "espresso",
  "filter",
  "food",
  "fryer",
  "grinder",
  "iron",
  "juicer",
  "kettle",
  "machine",
  "maker",
  "microwave",
  "mixer",
  "oven",
  "processor",
  "puree",
  "roast",
  "sandwich",
  "sauce",
  "shaver",
  "straightener",
  "syrup",
  "toaster",
  "vacuum",
  "water",
  "فلتر",
  "قطعة",
  "بديل",
  "ماكينة",
  "خلاط",
  "قهوة",
  "خرطوشة",
  "اكسسوار",
  "ملحق",
  "تنظيف",
];

function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && inQuotes && next === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(value);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (value.length || row.length) {
    row.push(value);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  const headers = rows.shift() || [];
  return rows.map((cells) =>
    headers.reduce<Row>((record, header, index) => {
      record[header] = cells[index] || "";
      return record;
    }, {}),
  );
}

function normalize(value: string): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function numberValue(value: string): number | null {
  const numeric = Number((value || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function hasMeaningfulProductWord(name: string): boolean {
  const normalized = normalize(name);
  return MEANINGFUL_PRODUCT_WORDS.some((word) =>
    /[\u0600-\u06ff]/.test(word) ? normalized.includes(word) : new RegExp(`\\b${word}\\b`, "i").test(normalized),
  );
}

function isBadProductName(name: string): boolean {
  const normalized = normalize(name);
  const compact = normalized.replace(/[^a-z0-9]/g, "");
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const uuidLikeGroups = tokens.filter((token) => /^[a-f0-9]{4,12}$/i.test(token)).length;
  const longHexChunks = tokens.filter((token) => /^[a-f0-9]{8,}$/i.test(token)).length;
  const alphaCount = (compact.match(/[a-z]/g) || []).length;
  const digitCount = (compact.match(/[0-9]/g) || []).length;
  const mostlyNumbers = compact.length > 0 && digitCount / compact.length > 0.55;
  const denseRandomSlug = /^[a-z0-9]{12,}$/i.test(compact) && !hasMeaningfulProductWord(normalized);

  if (!normalized || normalized.length <= 8) return true;
  if (uuidLikeGroups > 2) return true;
  if (longHexChunks > 0 && uuidLikeGroups > 1) return true;
  if (tokens.length <= 2 && mostlyNumbers) return true;
  if (denseRandomSlug && (digitCount > 3 || alphaCount > 6)) return true;
  if (!hasMeaningfulProductWord(normalized)) return true;
  return false;
}

function increment(map: Record<string, number>, key: string) {
  map[key] = (map[key] || 0) + 1;
}

async function listImageFiles(dir: string): Promise<string[]> {
  const output: string[] = [];
  async function walk(current: string) {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(fullPath);
      else output.push(fullPath);
    }
  }
  await walk(dir);
  return output;
}

function localImagePath(image: string): string {
  const clean = image.replace(/^\/+/, "").replace(/\//g, path.sep);
  if (clean.toLowerCase().startsWith(`product-images${path.sep}`)) {
    return path.join(ROOT_DIR, "public", clean);
  }
  return path.join(ROOT_DIR, clean);
}

async function main() {
  await fs.mkdir(AUDIT_DIR, { recursive: true });
  await fs.mkdir(BATCHES_DIR, { recursive: true });

  const readyRows = parseCsv(await fs.readFile(READY_CSV, "utf8"));
  const allRows = parseCsv(await fs.readFile(PRODUCTS_CSV, "utf8"));
  let modyhanRawFound = 0;
  try {
    const rawModyhan = JSON.parse(await fs.readFile(path.join(IMPORT_DIR, "raw", "modyhan-small-appliance-parts-accessories.json"), "utf8"));
    modyhanRawFound = Number(rawModyhan.found || 0);
  } catch {
    modyhanRawFound = 0;
  }
  const imageFiles = await listImageFiles(IMAGE_ROOT);
  const imageExtCounts: Record<string, number> = {};
  const imageFolders = new Set<string>();
  for (const file of imageFiles) {
    increment(imageExtCounts, path.extname(file).toLowerCase() || "(none)");
    imageFolders.add(path.dirname(file));
  }

  const nameCounts: Record<string, number> = {};
  const brandModelCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const subcategoryCounts: Record<string, number> = {};
  const brokenImageRows: Row[] = [];
  let missingBrands = 0;
  let missingModels = 0;
  let missingPrices = 0;
  let missingImages = 0;
  let suspiciousLowPrices = 0;
  let suspiciousHighPrices = 0;
  let rowsNeedingManualReview = 0;

  for (const row of allRows) {
    const nameKey = normalize(row.name);
    if (nameKey) increment(nameCounts, nameKey);
    const brandModelKey = `${normalize(row.brand)}|${normalize(row.model)}`;
    if (normalize(row.brand) && normalize(row.model)) increment(brandModelCounts, brandModelKey);
    if (row.category) increment(categoryCounts, row.category);
    if (row.subcategory) increment(subcategoryCounts, row.subcategory);
    if (!row.brand) missingBrands += 1;
    if (!row.model) missingModels += 1;
    if (!row.price) missingPrices += 1;
    if (!row.image) missingImages += 1;
    if (row.needs_review === "true") rowsNeedingManualReview += 1;
    const price = numberValue(row.price);
    if (price !== null && price < 50) suspiciousLowPrices += 1;
    if (price !== null && price > 100000) suspiciousHighPrices += 1;
    if (row.image) {
      try {
        await fs.access(localImagePath(row.image));
      } catch {
        brokenImageRows.push(row);
      }
    }
  }

  const duplicateNames = Object.entries(nameCounts).filter((entry) => entry[1] > 1);
  const duplicateBrandModels = Object.entries(brandModelCounts).filter((entry) => entry[1] > 1);
  const usedNames = new Set<string>();
  const usedBrandModels = new Set<string>();
  const cleanRows: Row[] = [];
  let duplicateRemoved = 0;

  for (const row of readyRows) {
    const nameKey = normalize(row.name);
    const brandModelKey = `${normalize(row.brand)}|${normalize(row.model)}`;
    const hasBrandModel = Boolean(normalize(row.brand) && normalize(row.model));
    const duplicateName = usedNames.has(nameKey);
    const duplicateBrandModel = hasBrandModel && usedBrandModels.has(brandModelKey);
    const imageExists = Boolean(row.image);
    const imagePath = imageExists ? localImagePath(row.image) : "";
    let localImageExists = false;
    if (imagePath) {
      try {
        await fs.access(imagePath);
        localImageExists = true;
      } catch {
        localImageExists = false;
      }
    }

    const isClean =
      localImageExists &&
      Boolean(row.price) &&
      (row.name || "").length > 8 &&
      Boolean(row.category) &&
      Boolean(row.subcategory) &&
      !duplicateName &&
      !duplicateBrandModel;

    if (isClean) {
      row.is_active = "false";
      row.needs_review = "false";
      cleanRows.push(row);
      usedNames.add(nameKey);
      if (hasBrandModel) usedBrandModels.add(brandModelKey);
    } else if (duplicateName || duplicateBrandModel) {
      duplicateRemoved += 1;
    }
  }

  await exportRowsToFile(CLEAN_CSV, Object.keys(readyRows[0] || {}), cleanRows);

  const finalRows: Row[] = [];
  const badNameRows: Row[] = [];
  const pricingReviewRows: Row[] = [];
  const finalUsedNames = new Set<string>();
  const finalUsedBrandModels = new Set<string>();
  const finalCategoryCounts: Record<string, number> = {};
  const finalSubcategoryCounts: Record<string, number> = {};

  for (const sourceRow of readyRows) {
    const row = { ...sourceRow };
    const nameKey = normalize(row.name);
    const brandModelKey = `${normalize(row.brand)}|${normalize(row.model)}`;
    const hasBrandModel = Boolean(normalize(row.brand) && normalize(row.model));
    const price = numberValue(row.price);
    const badName = isBadProductName(row.name);
    const priceIssue =
      price === null ||
      price < 100 ||
      price > 100000 ||
      row.pricing_warning === "true" ||
      row.price_strategy === "needs_manual_check";
    const imagePath = row.image ? localImagePath(row.image) : "";
    let localImageExists = false;
    if (imagePath) {
      try {
        await fs.access(imagePath);
        localImageExists = true;
      } catch {
        localImageExists = false;
      }
    }
    const duplicateName = finalUsedNames.has(nameKey);
    const duplicateBrandModel = hasBrandModel && finalUsedBrandModels.has(brandModelKey);

    if (badName) {
      row.needs_review = "true";
      badNameRows.push(row);
    }
    if (priceIssue) {
      row.needs_review = "true";
      pricingReviewRows.push(row);
    }

    const finalSafe =
      !badName &&
      !priceIssue &&
      Boolean(row.category) &&
      Boolean(row.subcategory) &&
      row.image_status === "ready" &&
      localImageExists &&
      !duplicateName &&
      !duplicateBrandModel;

    if (finalSafe) {
      row.is_active = "false";
      row.needs_review = "false";
      finalRows.push(row);
      finalUsedNames.add(nameKey);
      if (hasBrandModel) finalUsedBrandModels.add(brandModelKey);
      increment(finalCategoryCounts, row.category);
      increment(finalSubcategoryCounts, row.subcategory);
    }
  }

  const csvColumns = Object.keys(readyRows[0] || {});
  await exportRowsToFile(FINAL_CSV, csvColumns, finalRows);
  await exportRowsToFile(BAD_NAMES_CSV, csvColumns, badNameRows);
  await exportRowsToFile(PRICING_REVIEW_CSV, csvColumns, pricingReviewRows);
  await exportRowsToFile(COFFEE_CSV, csvColumns, finalRows.filter((row) => row.category === "Coffee"));
  await exportRowsToFile(SMALL_APPLIANCES_CSV, csvColumns, finalRows.filter((row) => row.category === "Small Appliances"));
  await exportRowsToFile(COFFEE_MACHINES_CSV, csvColumns, finalRows.filter((row) => row.category === "Coffee Machines"));
  await exportRowsToFile(SPARE_PARTS_CSV, csvColumns, finalRows.filter((row) => row.category === "Spare Parts"));

  const spareRows = allRows.filter((row) => row.category === "Spare Parts");
  const spareRecoveredReady: Row[] = [];
  const spareNeedsReview: Row[] = [];
  const spareSubcategoryCounts: Record<string, number> = {};
  for (const sourceRow of spareRows) {
    const row = { ...sourceRow };
    const price = numberValue(row.price);
    const imagePath = row.image ? localImagePath(row.image) : "";
    let localImageExists = false;
    if (imagePath) {
      try {
        await fs.access(imagePath);
        localImageExists = true;
      } catch {
        localImageExists = false;
      }
    }
    increment(spareSubcategoryCounts, row.subcategory || "Small Appliance Parts & Accessories");
    const validReady =
      !isBadProductName(row.name) &&
      price !== null &&
      row.image_status === "ready" &&
      localImageExists &&
      !row.image_source_url.includes("modyhan.com") &&
      row.reference_source !== "Modyhan";

    if (validReady) {
      row.is_active = "false";
      row.needs_review = "false";
      spareRecoveredReady.push(row);
    } else {
      row.needs_review = "true";
      spareNeedsReview.push(row);
    }
  }

  const balancedRows: Row[] = [];
  const balancedNames = new Set<string>();
  const balancedBrandModels = new Set<string>();
  for (const row of [...finalRows, ...spareRecoveredReady]) {
    const nameKey = normalize(row.name);
    const brandModelKey = `${normalize(row.brand)}|${normalize(row.model)}`;
    const hasBrandModel = Boolean(normalize(row.brand) && normalize(row.model));
    if (balancedNames.has(nameKey) || (hasBrandModel && balancedBrandModels.has(brandModelKey))) continue;
    balancedRows.push(row);
    balancedNames.add(nameKey);
    if (hasBrandModel) balancedBrandModels.add(brandModelKey);
  }

  await exportRowsToFile(SPARE_PARTS_RECOVERED_READY_CSV, csvColumns, spareRecoveredReady);
  await exportRowsToFile(SPARE_PARTS_NEEDS_REVIEW_CSV, csvColumns, spareNeedsReview);
  await exportRowsToFile(BALANCED_CSV, csvColumns, balancedRows);

  const sparePartsReport = {
    total_parts_extracted: modyhanRawFound || spareRows.length,
    deduped_spare_parts_rows: spareRows.length,
    parts_with_clean_image: spareRecoveredReady.length,
    parts_missing_image: spareRows.filter((row) => !row.image || row.image_status !== "ready").length,
    parts_needing_review: spareNeedsReview.length,
    subcategory_distribution: spareSubcategoryCounts,
  };
  await fs.writeFile(SPARE_PARTS_REPORT_JSON, JSON.stringify(sparePartsReport, null, 2));

  const balance = {
    final_import_rows_total: finalRows.length,
    rows_per_category: finalCategoryCounts,
    rows_per_subcategory: finalSubcategoryCounts,
    rejected_bad_names_count: badNameRows.length,
    rejected_price_issues_count: pricingReviewRows.length,
    final_coffee_count: finalCategoryCounts.Coffee || 0,
    final_small_appliances_count: finalCategoryCounts["Small Appliances"] || 0,
    final_coffee_machines_count: finalCategoryCounts["Coffee Machines"] || 0,
    final_spare_parts_count: finalCategoryCounts["Spare Parts"] || 0,
    final_balanced_import_rows_total: balancedRows.length,
    final_balanced_spare_parts_count: balancedRows.filter((row) => row.category === "Spare Parts").length,
  };
  await fs.writeFile(BALANCE_JSON, JSON.stringify(balance, null, 2));

  const qa = {
    generated_at: new Date().toISOString(),
    total_rows: allRows.length,
    total_ready_rows: readyRows.length,
    clean_import_rows: cleanRows.length,
    duplicate_names: {
      duplicate_key_count: duplicateNames.length,
      duplicate_row_count: duplicateNames.reduce((sum, entry) => sum + entry[1] - 1, 0),
      examples: duplicateNames.slice(0, 25).map(([name, count]) => ({ name, count })),
    },
    duplicate_brand_model: {
      duplicate_key_count: duplicateBrandModels.length,
      duplicate_row_count: duplicateBrandModels.reduce((sum, entry) => sum + entry[1] - 1, 0),
      examples: duplicateBrandModels.slice(0, 25).map(([key, count]) => ({ key, count })),
    },
    missing_fields: {
      brands: missingBrands,
      models: missingModels,
      prices: missingPrices,
      images: missingImages,
      total: missingBrands + missingModels + missingPrices + missingImages,
    },
    broken_local_image_paths: {
      count: brokenImageRows.length,
      examples: brokenImageRows.slice(0, 25).map((row) => ({ name: row.name, image: row.image })),
    },
    suspicious_prices: {
      under_50_egp: suspiciousLowPrices,
      over_100000_egp: suspiciousHighPrices,
      total: suspiciousLowPrices + suspiciousHighPrices,
    },
    categories_count: Object.keys(categoryCounts).length,
    subcategories_count: Object.keys(subcategoryCounts).length,
    products_per_category: categoryCounts,
    products_per_subcategory: subcategoryCounts,
    image_folders_count: imageFolders.size,
    image_files_count: imageFiles.length,
    image_extensions: imageExtCounts,
    non_webp_png_images: imageFiles
      .filter((file) => ![".webp", ".png"].includes(path.extname(file).toLowerCase()))
      .map((file) => path.relative(ROOT_DIR, file)),
    rows_needing_manual_review: rowsNeedingManualReview,
    import_ready_clean: {
      rows: cleanRows.length,
      duplicate_count_removed: duplicateRemoved,
    },
    import_ready_final: balance,
  };

  await fs.writeFile(QA_JSON, JSON.stringify(qa, null, 2));
  await fs.writeFile(
    QA_MD,
    [
      "# Final Catalog QA",
      "",
      `- Total rows: ${qa.total_rows}`,
      `- Ready CSV rows: ${qa.total_ready_rows}`,
      `- Clean import rows: ${qa.clean_import_rows}`,
      `- Duplicate names: ${qa.duplicate_names.duplicate_row_count}`,
      `- Duplicate brand + model rows: ${qa.duplicate_brand_model.duplicate_row_count}`,
      `- Missing fields total: ${qa.missing_fields.total}`,
      `- Broken local image paths: ${qa.broken_local_image_paths.count}`,
      `- Suspicious prices: ${qa.suspicious_prices.total}`,
      `- Categories: ${qa.categories_count}`,
      `- Subcategories: ${qa.subcategories_count}`,
      `- Image folders: ${qa.image_folders_count}`,
      `- Rows needing manual review: ${qa.rows_needing_manual_review}`,
      "",
      "## Products Per Category",
      ...Object.entries(categoryCounts).map(([category, count]) => `- ${category}: ${count}`),
      "",
      "## Products Per Subcategory",
      ...Object.entries(subcategoryCounts).map(([subcategory, count]) => `- ${subcategory}: ${count}`),
      "",
    ].join("\n"),
  );

  console.log(JSON.stringify(qa, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
