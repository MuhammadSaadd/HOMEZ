import fs from "node:fs/promises";
import path from "node:path";

type Row = Record<string, string>;
type Category =
  | "Coffee"
  | "Coffee Machines"
  | "Small Appliances"
  | "Personal Care"
  | "Health Care"
  | "Spare Parts";

const ROOT = process.cwd();
const BATCHES_DIR = path.join(ROOT, "data", "import", "batches");
const FINAL_DIR = path.join(ROOT, "data", "import", "final");
const REVIEW_DIR = path.join(FINAL_DIR, "review");
const REJECTED_DIR = path.join(FINAL_DIR, "rejected");

const CATEGORIES: Category[] = ["Coffee", "Coffee Machines", "Small Appliances", "Personal Care", "Health Care", "Spare Parts"];
const WARRANTY_NOTE = "Warranty coverage depends on supplier or brand terms and will be confirmed before fulfillment.";

const OUTPUT_COLUMNS = [
  "name",
  "brand",
  "model",
  "category",
  "subcategory",
  "price",
  "market_price",
  "image",
  "images",
  "image_background_mode",
  "description",
  "specifications",
  "key_features",
  "warranty_note",
  "compatibility",
  "stock",
  "is_active",
  "is_featured",
  "is_offer",
  "needs_review",
  "activation_status",
  "specs_status",
  "pricing_status",
  "price_strategy",
  "pricing_warning",
  "image_status",
  "image_quality",
  "image_flags",
  "image_score",
  "reference_source",
  "reference_url",
  "image_source_url",
];

const BAD_IMAGE_TERMS = [
  "watermark",
  "logo",
  "badge",
  "warranty",
  "promo",
  "banner",
  "lifestyle",
  "person",
  "people",
  "hand",
  "scene",
  "thumbnail",
  "thumb",
  "low-res",
  "lowres",
  "placeholder",
  "placehold",
  "picsum",
  "blob:",
  "modyhan.com",
  "ehabcenter.com",
];

const KNOWN_BRANDS: Record<Category, string[]> = {
  Coffee: [
    "1883",
    "ahmad tea",
    "lavazza",
    "illy",
    "kimbo",
    "nescafe",
    "nespresso",
    "starbucks",
    "davidoff",
    "gimoka",
    "monin",
    "okf",
    "lipton",
    "twinings",
    "red bull",
    "giffard",
    "caykur",
  ],
  "Coffee Machines": ["delonghi", "de'longhi", "de’longhi", "illy", "nespresso", "hibrew", "arzum", "okka", "kenwood", "briva", "sage", "beko"],
  "Small Appliances": [
    "kenwood",
    "tefal",
    "black + decker",
    "black and decker",
    "moulinex",
    "philips",
    "braun",
    "mienta",
    "tornado",
    "fresh",
    "panasonic",
    "hoover",
    "castle",
    "sonai",
    "touch",
  ],
  "Personal Care": ["philips", "braun", "panasonic", "remington", "oral-b"],
  "Health Care": ["beurer", "omron", "rossmax", "microlife"],
  "Spare Parts": ["tank", "panasonic", "kenwood", "moulinex", "philips"],
};

const BRAND_DISPLAY_NAMES: Record<string, string> = {
  "1883": "1883",
  "ahmad tea": "Ahmad Tea",
  arzum: "Arzum",
  beko: "Beko",
  bialetti: "Bialetti",
  "black + decker": "Black + Decker",
  "black and decker": "Black + Decker",
  boncafé: "Boncafe",
  borbone: "Borbone",
  bosch: "Bosch",
  braun: "Braun",
  bristot: "Bristot",
  briva: "Briva",
  cafelax: "Cafelax",
  castle: "Castle",
  davidoff: "Davidoff",
  delonghi: "Delonghi",
  "de'longhi": "Delonghi",
  "de’longhi": "Delonghi",
  fresh: "Fresh",
  giffard: "Giffard",
  gimoka: "Gimoka",
  hibrew: "HiBrew",
  hoover: "Hoover",
  illy: "Illy",
  jacobs: "Jacobs",
  katzala: "Katzala",
  kenwood: "Kenwood",
  kimbo: "Kimbo",
  lavazza: "Lavazza",
  lipton: "Lipton",
  mienta: "Mienta",
  monin: "Monin",
  moulinex: "Moulinex",
  nescafe: "Nescafe",
  nespresso: "Nespresso",
  ninja: "Ninja",
  okf: "OKF",
  panasonic: "Panasonic",
  philips: "Philips",
  sage: "Sage",
  saquella: "Saquella",
  severin: "Severin",
  sonai: "Sonai",
  starbucks: "Starbucks",
  tank: "Tank",
  tefal: "Tefal",
  tornado: "Tornado",
  touch: "Touch",
  twinings: "Twinings",
  xiaomi: "Xiaomi",
};

const ALL_BRAND_KEYS = Array.from(new Set([...Object.values(KNOWN_BRANDS).flat(), ...Object.keys(BRAND_DISPLAY_NAMES)])).sort(
  (a, b) => b.length - a.length,
);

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

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

async function writeCsv(filePath: string, rows: Row[]) {
  const lines = [OUTPUT_COLUMNS.join(","), ...rows.map((row) => OUTPUT_COLUMNS.map((column) => csvCell(row[column])).join(","))];
  await fs.writeFile(filePath, `${lines.join("\n")}\n`, "utf8");
}

function normalize(value: string): string {
  return (value || "").trim().toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ");
}

function normalizedName(value: string): string {
  return normalize(value)
    .replace(/\b\d+(?:\.\d+)?\s*(?:w|watt|watts|l|liter|litre|ml|bar|cups?|capsules?)\b/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isBrandPolluted(brand: string): boolean {
  const normalized = normalize(brand);
  if (!normalized) return false;
  return (
    normalized.split(/\s+/).length > 3 ||
    /\b(watt|liter|litre|capsules?|machine|kettle|iron|blender|mixer|coffee|toaster|vacuum|fryer|processor|microwave|cartridge|filter)\b/.test(
      normalized,
    )
  );
}

function cleanBrand(row: Row): { brand: string; fixed: boolean } {
  const current = normalize(row.brand);
  const hay = normalize(`${row.brand} ${row.name} ${row.model}`);
  const matched = ALL_BRAND_KEYS.find((brand) => {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|\\b)${escaped}(\\b|$)`, "i").test(hay);
  });
  const display = matched ? BRAND_DISPLAY_NAMES[matched] || matched.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "";
  if (!current) return { brand: display, fixed: Boolean(display) };
  if (isBrandPolluted(row.brand)) return { brand: display, fixed: display !== row.brand };
  if (display && current.includes(normalize(display))) return { brand: display, fixed: display !== row.brand };
  return { brand: row.brand, fixed: false };
}

function priceNumber(row: Row): number | null {
  const numeric = Number((row.price || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function localImagePath(image: string): string {
  const clean = image.replace(/^\/+/, "").replace(/\//g, path.sep);
  if (clean.toLowerCase().startsWith(`product-images${path.sep}`)) return path.join(ROOT, "public", clean);
  return path.join(ROOT, clean);
}

async function imageExists(image: string): Promise<boolean> {
  if (!image) return false;
  if (/^https?:\/\//i.test(image)) return true;
  try {
    await fs.access(localImagePath(image));
    return true;
  } catch {
    return false;
  }
}

function parseArray(value: string): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return value.split(/[|;]/).map((item) => item.trim()).filter(Boolean);
  }
}

function parseObject(value: string): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function classify(row: Row): { category: Category; subcategory: string; uncertain: boolean; reason?: string } {
  const hay = normalize(`${row.name} ${row.brand} ${row.model} ${row.category} ${row.subcategory}`);
  const originalCategory = row.category as Category;

  if (
    (/cartridge|replacement|spare|filter cartridge|attachment|accessor|قطعة|بديل/.test(hay) ||
      row.category === "Spare Parts" ||
      /parts|accessories/i.test(row.subcategory || "")) &&
    !/coffee capsules|espresso coffee|coffee accessories|water filter|purifier/.test(hay)
  ) {
    return { category: "Spare Parts", subcategory: row.subcategory || "Spare Parts", uncertain: !row.compatibility, reason: !row.compatibility ? "spare_part_compatibility_required" : undefined };
  }
  if (/blood pressure|thermometer|oximeter|nebulizer|glucose|health care/.test(hay)) {
    return { category: "Health Care", subcategory: row.subcategory || "Health Care", uncertain: false };
  }
  if (/shaver|trimmer|hair dryer|straightener|epilator|oral care|toothbrush|grooming|personal care/.test(hay)) {
    return { category: "Personal Care", subcategory: row.subcategory || "Personal Care", uncertain: false };
  }
  if (/kettle|electric kettle/.test(hay)) {
    return { category: "Small Appliances", subcategory: "Electric Kettles", uncertain: false };
  }
  if (/espresso machine|coffee machine|capsule machine|turkish coffee maker|dolce gusto machine|nespresso machine|milk frother|coffee maker/.test(hay)) {
    return { category: "Coffee Machines", subcategory: /kettle/.test(hay) ? "Kettles & Coffee Makers" : "Coffee Machines", uncertain: false };
  }
  if (/\bcoffee\b|coffee capsule|capsules|coffee beans|whole beans coffee|beans coffee|espresso coffee|roast|ground coffee|instant coffee|tea|matcha|syrup|beverage|drink|nescafe|ahmad tea|lavazza|illy|kimbo|monin|okf/.test(hay) && !/steam iron|hair dryer|vacuum|microwave|kettle|toaster|blender|food processor|air fryer/.test(hay)) {
    return { category: "Coffee", subcategory: row.subcategory || "Coffee", uncertain: false };
  }
  if (/kettle|air fryer|fryer|blender|mixer|food processor|grinder|meat grinder|vacuum|iron|microwave|oven|toaster|sandwich|water cooler|water filter|kitchen machine/.test(hay)) {
    const subcategory = /kettle/.test(hay)
      ? "Electric Kettles"
      : /air fryer/.test(hay)
        ? "Air Fryers"
        : row.subcategory || "Small Appliances";
    return { category: "Small Appliances", subcategory, uncertain: false };
  }

  if (CATEGORIES.includes(originalCategory)) return { category: originalCategory, subcategory: row.subcategory || originalCategory, uncertain: true, reason: "classifier_uncertain" };
  return { category: "Small Appliances", subcategory: row.subcategory || "Small Appliances", uncertain: true, reason: "unknown_category" };
}

function pricingStatus(row: Row, category: Category, subcategory: string): "valid" | "suspicious" | "missing" | "corrupted" {
  const price = priceNumber(row);
  if (!price) return "missing";
  if (price <= 1) return "corrupted";
  if (price > 100000) return "corrupted";
  if (row.pricing_warning === "true" || row.price_strategy === "needs_manual_check") return "suspicious";
  const hay = normalize(`${row.name} ${subcategory}`);
  if (/kettle|toaster|sandwich|iron|cartridge|filter/.test(hay) && price > 50000) return "corrupted";
  if (category === "Coffee" && price > 50000) return "suspicious";
  return "valid";
}

function imageFlags(row: Row): string[] {
  const hay = normalize(`${row.image} ${row.images} ${row.image_source_url} ${row.image_flags} ${row.image_quality}`);
  return BAD_IMAGE_TERMS.filter((term) => hay.includes(term));
}

async function validImages(row: Row): Promise<string[]> {
  const candidates = [row.image, ...parseArray(row.images), row.image_source_url].filter(Boolean);
  const result: string[] = [];
  for (const candidate of candidates) {
    if (imageFlags({ ...row, image: candidate, images: "", image_source_url: "" }).length) continue;
    if (!(await imageExists(candidate))) continue;
    if (!result.some((image) => normalize(image) === normalize(candidate))) result.push(candidate);
    if (result.length >= 4) break;
  }
  if (row.image && result.includes(row.image)) result.sort((a, b) => (a === row.image ? -1 : b === row.image ? 1 : 0));
  return result;
}

function imageBackgroundMode(row: Row, flags: string[]): string {
  if (!row.image || flags.length) return "reject";
  if (/cloudfront|_next\/image|product-images/i.test(`${row.image} ${row.image_source_url}`)) return "white_packshot";
  if (/transparent|png/i.test(row.image)) return "transparent_like";
  return "needs_cleanup";
}

function specsStatus(row: Row, category: Category): "complete" | "partial" | "missing" {
  const specs = parseObject(row.specifications);
  const keys = Object.entries(specs).filter(([key, value]) => key !== "type" && key !== "category_hint" && value !== null && value !== undefined && String(value).trim()).map(([key]) => key);
  if (category === "Spare Parts" && !row.compatibility) return "missing";
  if (keys.length >= 3) return "complete";
  if (keys.length >= 1) return "partial";
  return "missing";
}

function keyFeatures(row: Row): string[] {
  const existing = parseArray(row.key_features);
  const features = new Set(existing);
  if (row.brand) features.add(`Brand: ${row.brand}`);
  if (row.model) features.add(`Model: ${row.model}`);
  if (row.subcategory) features.add(`Type: ${row.subcategory}`);
  return Array.from(features).filter(Boolean).slice(0, 6);
}

function description(row: Row): string {
  if (row.description && row.description.trim().length >= 40) return row.description;
  const bits = [`${row.name} is listed under ${row.subcategory || row.category}.`];
  if (row.brand || row.model) bits.push(`Catalog reference: ${[row.brand, row.model].filter(Boolean).join(" ")}.`);
  return bits.join(" ");
}

function categoryBrandSuspicious(row: Row, category: Category): boolean {
  const brand = normalize(row.brand);
  if (!brand) return false;
  if (category === "Small Appliances" && /ahmad tea|lavazza|illy|kimbo|monin|okf|nescafe/.test(brand)) return true;
  return false;
}

function dedupeKey(row: Row, category: Category): string {
  const type = normalize(row.subcategory || category);
  const brand = normalize(row.brand);
  const model = normalize(row.model);
  if (brand && model) return `${category}|${brand}|${model}|${type}`;
  return `${category}|${normalizedName(row.name)}|${type}`;
}

function scoreRow(row: Row): number {
  return Number(row.price ? 10 : 0) + Number(row.image ? 10 : 0) + Number(row.description ? 5 : 0) + Number(parseArray(row.images).length) + Number(row.specifications && row.specifications !== "{}" ? 5 : 0);
}

async function loadInputRows(): Promise<Row[]> {
  const rows: Row[] = [];
  const preferred = [
    "import_ready_final_multi_image.csv",
    "import_ready_multi_image_review.csv",
    "master_small_appliances_all.csv",
    "master_coffee_all.csv",
    "master_coffee_machines_all.csv",
    "master_spare_parts_all.csv",
  ];
  const available = new Set((await fs.readdir(BATCHES_DIR)).filter((file) => file.endsWith(".csv")));
  const files = preferred.filter((file) => available.has(file));
  for (const file of files) {
    const parsed = parseCsv(await fs.readFile(path.join(BATCHES_DIR, file), "utf8"));
    for (const row of parsed) rows.push({ ...row, _source_file: file });
  }
  return rows;
}

async function main() {
  await fs.mkdir(FINAL_DIR, { recursive: true });
  await fs.mkdir(REVIEW_DIR, { recursive: true });
  await fs.mkdir(REJECTED_DIR, { recursive: true });

  let previousReadyTotal = 0;
  try {
    const previousSummary = JSON.parse(await fs.readFile(path.join(FINAL_DIR, "final_catalog_summary.json"), "utf8"));
    previousReadyTotal = Object.values(previousSummary.ready_rows_by_category || {}).reduce((sum: number, value) => sum + Number(value || 0), 0);
  } catch {
    previousReadyTotal = 0;
  }

  const inputRows = await loadInputRows();
  const candidates: Row[] = [];
  const rejected: Row[] = [];
  const badPricing: Row[] = [];
  const badImages: Row[] = [];
  const categoryMismatch: Row[] = [];
  let brandPollutionFixedCount = 0;

  for (const raw of inputRows) {
    const row = { ...raw };
    const cleanedBrand = cleanBrand(row);
    row.brand = cleanedBrand.brand;
    if (cleanedBrand.fixed) brandPollutionFixedCount += 1;
    const classified = classify(row);
    row.category = classified.category;
    row.subcategory = classified.subcategory;
    row.description = description(row);
    row.warranty_note = WARRANTY_NOTE;
    row.stock = row.stock || "10";
    row.is_active = "false";
    row.is_featured = "false";
    row.is_offer = "false";
    row.key_features = JSON.stringify(keyFeatures(row));

    const priceStatus = pricingStatus(row, classified.category, classified.subcategory);
    row.pricing_status = priceStatus;
    const flags = imageFlags(row);
    const images = await validImages(row);
    row.images = JSON.stringify(images);
    row.image = images[0] || row.image || "";
    row.image_flags = JSON.stringify(flags);
    row.image_status = flags.length || images.length === 0 ? "needs_review" : "clean";
    row.image_quality = images.length ? (row.image.startsWith("/product-images/") ? "high" : "medium") : "unknown";
    row.image_score = images.length && !flags.length ? "100" : images.length ? "50" : "0";
    row.image_background_mode = imageBackgroundMode(row, flags);
    row.specs_status = specsStatus(row, classified.category);

    const requiredMissing = !row.name || !row.price || !row.image || !row.reference_url;
    if (requiredMissing) {
      rejected.push({ ...row, rejection_reason: "missing_required_fields" });
      continue;
    }
    if (priceStatus === "missing" || priceStatus === "corrupted") {
      badPricing.push({ ...row, rejection_reason: priceStatus });
      continue;
    }
    if (flags.length || images.length === 0) {
      badImages.push({ ...row, rejection_reason: "image_quality_issue" });
      continue;
    }
    if (classified.uncertain || categoryBrandSuspicious(row, classified.category)) {
      categoryMismatch.push({ ...row, rejection_reason: classified.reason || "suspicious_brand_category_pair" });
      continue;
    }
    candidates.push(row);
  }

  const best = new Map<string, Row>();
  const duplicateRows: Row[] = [];
  for (const row of candidates) {
    const key = dedupeKey(row, row.category as Category);
    const existing = best.get(key);
    if (!existing) {
      best.set(key, row);
    } else if (scoreRow(row) > scoreRow(existing)) {
      duplicateRows.push({ ...existing, rejection_reason: "duplicate_lower_quality" });
      best.set(key, row);
    } else {
      duplicateRows.push({ ...row, rejection_reason: "duplicate_lower_quality" });
    }
  }

  const readyByCategory: Record<Category, Row[]> = {
    Coffee: [],
    "Coffee Machines": [],
    "Small Appliances": [],
    "Personal Care": [],
    "Health Care": [],
    "Spare Parts": [],
  };
  const reviewByCategory: Record<Category, Row[]> = {
    Coffee: [],
    "Coffee Machines": [],
    "Small Appliances": [],
    "Personal Care": [],
    "Health Care": [],
    "Spare Parts": [],
  };

  for (const row of Array.from(best.values())) {
    const category = row.category as Category;
    const features = parseArray(row.key_features);
    const specsAcceptable = row.specs_status === "complete" || row.specs_status === "partial";
    const ready =
      row.pricing_status === "valid" &&
      row.image_status === "clean" &&
      row.name &&
      row.price &&
      row.image &&
      row.description &&
      features.length >= 3 &&
      specsAcceptable &&
      !(category === "Spare Parts" && !row.compatibility);

    row.needs_review = ready ? "false" : "true";
    row.activation_status = ready ? "ready" : "review";
    if (ready) readyByCategory[category].push(row);
    else reviewByCategory[category].push(row);
  }

  const slugByCategory: Record<Category, string> = {
    Coffee: "coffee",
    "Coffee Machines": "coffee_machines",
    "Small Appliances": "small_appliances",
    "Personal Care": "personal_care",
    "Health Care": "health_care",
    "Spare Parts": "spare_parts",
  };

  for (const category of CATEGORIES) {
    await writeCsv(path.join(FINAL_DIR, `${slugByCategory[category]}_final_ready.csv`), readyByCategory[category]);
    await writeCsv(path.join(REVIEW_DIR, `${slugByCategory[category]}_review.csv`), reviewByCategory[category]);
  }

  await writeCsv(path.join(REJECTED_DIR, "final_rejected_rows.csv"), rejected);
  await writeCsv(path.join(REJECTED_DIR, "final_duplicates_removed.csv"), duplicateRows);
  await writeCsv(path.join(REJECTED_DIR, "final_bad_pricing.csv"), badPricing);
  await writeCsv(path.join(REJECTED_DIR, "final_bad_images.csv"), badImages);
  await writeCsv(path.join(REJECTED_DIR, "final_category_mismatch.csv"), categoryMismatch);

  const allReady = CATEGORIES.flatMap((category) => readyByCategory[category]);
  const allReview = CATEGORIES.flatMap((category) => reviewByCategory[category]);
  const topBrandsByCategory: Record<string, Record<string, number>> = {};
  for (const category of CATEGORIES) {
    topBrandsByCategory[category] = {};
    for (const row of readyByCategory[category]) {
      const brand = row.brand || "(missing)";
      topBrandsByCategory[category][brand] = (topBrandsByCategory[category][brand] || 0) + 1;
    }
  }

  const summary = {
    total_input_rows: inputRows.length,
    ready_rows_by_category: Object.fromEntries(CATEGORIES.map((category) => [category, readyByCategory[category].length])),
    review_rows_by_category: Object.fromEntries(CATEGORIES.map((category) => [category, reviewByCategory[category].length])),
    rejected_rows: rejected.length + duplicateRows.length + badPricing.length + badImages.length + categoryMismatch.length,
    duplicates_removed: duplicateRows.length,
    bad_pricing_rows: badPricing.length,
    bad_image_rows: badImages.length,
    category_mismatch_rows: categoryMismatch.length,
    brand_pollution_fixed_count: brandPollutionFixedCount,
    rows_moved_to_review: Math.max(0, previousReadyTotal - allReady.length),
    products_with_2_plus_images: allReady.filter((row) => parseArray(row.images).length >= 2).length,
    specs_complete: [...allReady, ...allReview].filter((row) => row.specs_status === "complete").length,
    specs_partial: [...allReady, ...allReview].filter((row) => row.specs_status === "partial").length,
    specs_missing: [...allReady, ...allReview].filter((row) => row.specs_status === "missing").length,
    top_brands_by_category: topBrandsByCategory,
    suspicious_brand_category_pairs: categoryMismatch.slice(0, 25).map((row) => ({
      name: row.name,
      brand: row.brand,
      category: row.category,
      subcategory: row.subcategory,
      reason: row.rejection_reason,
    })),
    recommended_first_import_order: ["Small Appliances", "Coffee Machines", "Coffee", "Personal Care", "Health Care", "Spare Parts"],
  };

  await fs.writeFile(path.join(FINAL_DIR, "final_catalog_summary.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
