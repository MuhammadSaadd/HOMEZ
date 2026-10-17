import fs from "node:fs/promises";
import path from "node:path";

type Row = Record<string, string>;

const ROOT = process.cwd();
const BATCHES_DIR = path.join(ROOT, "data", "import", "batches");
const AUDIT_DIR = path.join(ROOT, "data", "import", "audit");

const CLEAN_OUT = path.join(BATCHES_DIR, "import_ready_final_clean.csv");
const REVIEW_OUT = path.join(BATCHES_DIR, "import_ready_review.csv");
const REJECTED_OUT = path.join(AUDIT_DIR, "rejected_products.csv");
const CHECKUP_OUT = path.join(AUDIT_DIR, "final_catalog_checkup.json");

const OUTPUT_COLUMNS = [
  "name",
  "brand",
  "model",
  "category",
  "subcategory",
  "price",
  "market_price",
  "image",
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
  "reference_source",
  "reference_url",
  "image_source_url",
  "pricing_warning",
  "price_strategy",
  "image_status",
  "image_quality",
  "image_flags",
  "image_score",
];

const WARRANTY_NOTE =
  "Warranty coverage depends on supplier or brand terms and will be confirmed before fulfillment.";

const GENERATED_INPUT_EXCLUDES = new Set([
  "import_ready_final_clean.csv",
  "import_ready_review.csv",
]);

const BAD_TITLE_EXACT = new Set(["tefal kettle", "test product"]);
const BAD_IMAGE_TERMS = [
  "watermark",
  "logo",
  "badge",
  "banner",
  "warranty",
  "lifestyle",
  "person",
  "hand",
  "kitchen",
  "scene",
  "thumbnail",
  "low-res",
  "placeholder",
  "placehold",
  "picsum",
  "blob",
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

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

async function writeCsv(filePath: string, rows: Row[]) {
  const lines = [OUTPUT_COLUMNS.join(","), ...rows.map((row) => OUTPUT_COLUMNS.map((column) => csvCell(row[column])).join(","))];
  await fs.writeFile(filePath, `${lines.join("\n")}\n`, "utf8");
}

function normalize(value: string): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function numberValue(value: string): number | null {
  const numeric = Number((value || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function localImagePath(image: string): string {
  const clean = image.replace(/^\/+/, "").replace(/\//g, path.sep);
  if (clean.toLowerCase().startsWith(`product-images${path.sep}`)) return path.join(ROOT, "public", clean);
  return path.join(ROOT, clean);
}

async function localImageExists(image: string): Promise<boolean> {
  if (!image) return false;
  try {
    await fs.access(localImagePath(image));
    return true;
  } catch {
    return false;
  }
}

function isPlaceholderImage(row: Row): boolean {
  const hay = `${row.image} ${row.image_source_url}`.toLowerCase();
  return /placehold|placeholder|picsum|blob:/.test(hay);
}

function imageFlags(row: Row): string[] {
  const hay = `${row.image} ${row.image_source_url} ${row.image_quality} ${row.image_flags || ""} ${row.image_rejection_reason || ""}`.toLowerCase();
  return BAD_IMAGE_TERMS.filter((term) => hay.includes(term));
}

function isBadTitle(name: string): boolean {
  const value = normalize(name);
  if (BAD_TITLE_EXACT.has(value)) return true;
  if (/demo|test|sample|lorem|fake seed|im zone fake/i.test(value)) return true;
  if (/^[a-f0-9]{4,}(?:\s+[a-f0-9]{4,}){2,}$/i.test(value)) return true;
  return false;
}

function inferSpecifications(row: Row): Record<string, string> {
  const hay = `${row.name} ${row.model}`.replace(/,/g, " ");
  const specs: Record<string, string> = {};
  const sub = normalize(row.subcategory);
  const name = normalize(row.name);

  const capacityL = hay.match(/\b(\d+(?:\.\d+)?)\s*(?:l|liter|litre|liters)\b/i);
  const capacityMl = hay.match(/\b(\d{3,5})\s*ml\b/i);
  const wattage = hay.match(/\b(\d{3,5})\s*(?:w|watt|watts)\b/i);
  const pressure = hay.match(/\b(\d{1,2})\s*bar\b/i);

  if (/air fryers?|fryers?/.test(sub) || /air fryer/.test(name)) {
    if (capacityL) specs.capacity = `${capacityL[1]} L`;
    if (wattage) specs.wattage = `${wattage[1]} W`;
    if (/digital|touch/i.test(hay)) specs.control_type = /touch/i.test(hay) ? "Touch" : "Digital";
  } else if (/coffee machines?/.test(sub) || /espresso|capsule|coffee machine/.test(name)) {
    if (pressure) specs.pressure_bar = pressure[1];
    if (/capsule|nespresso|dolce gusto/i.test(hay)) specs.capsule_system = "Capsule";
    if (/espresso/i.test(hay)) specs.machine_type = "Espresso";
    if (/milk|frother|cappuccino/i.test(hay)) specs.milk_system = "Included or supported";
  } else if (/kettles?|kettles & coffee makers/.test(sub) || /kettle/.test(name)) {
    if (capacityL) specs.capacity = `${capacityL[1]} L`;
    if (wattage) specs.wattage = `${wattage[1]} W`;
    if (/stainless|steel|glass|plastic/i.test(hay)) {
      const material = hay.match(/\b(stainless steel|steel|glass|plastic)\b/i);
      if (material) specs.material = material[1].replace(/\b\w/g, (letter) => letter.toUpperCase());
    }
  } else if (/personal care|grooming|hair|oral|trimmer|shaver|dryer|straightener|epilator/.test(`${row.category} ${row.subcategory}`.toLowerCase())) {
    if (/cordless|rechargeable|battery/i.test(hay)) specs.power_source = /battery/i.test(hay) ? "Battery" : "Rechargeable";
    if (/attachment|comb|head/i.test(hay)) specs.attachments = "Mentioned in product title";
    if (/trimmer|shaver|dryer|straightener|epilator/i.test(hay)) {
      const usage = hay.match(/\b(trimmer|shaver|dryer|straightener|epilator)\b/i);
      if (usage) specs.usage_type = usage[1].toLowerCase();
    }
  } else {
    if (capacityL) specs.capacity = `${capacityL[1]} L`;
    if (capacityMl) specs.capacity = `${capacityMl[1]} ml`;
    if (wattage) specs.wattage = `${wattage[1]} W`;
  }

  return specs;
}

function keyFeatures(row: Row, specs: Record<string, string>): string[] {
  const features = new Set<string>();
  if (row.brand) features.add(`Brand: ${row.brand}`);
  if (row.model) features.add(`Model: ${row.model}`);
  if (row.subcategory) features.add(`Type: ${row.subcategory}`);
  if (specs.capacity) features.add(`Capacity: ${specs.capacity}`);
  if (specs.wattage) features.add(`Power: ${specs.wattage}`);
  if (specs.pressure_bar) features.add(`Pressure: ${specs.pressure_bar} bar`);
  return Array.from(features).slice(0, 6);
}

function description(row: Row, specs: Record<string, string>): string {
  const parts = [`${row.name} is listed under ${row.subcategory || row.category}.`];
  const details: string[] = [];
  if (row.brand) details.push(`brand ${row.brand}`);
  if (row.model) details.push(`model ${row.model}`);
  if (specs.capacity) details.push(`capacity ${specs.capacity}`);
  if (specs.wattage) details.push(`power ${specs.wattage}`);
  if (details.length) parts.push(`Catalog details include ${details.join(", ")}.`);
  return parts.join(" ");
}

function compatibility(row: Row): string {
  if (row.category !== "Spare Parts") return "";
  const hay = `${row.name} ${row.model}`.trim();
  const fit = hay.match(/\b(?:for|compatible with|fits)\s+(.{3,80})$/i);
  return fit ? fit[1].trim() : "";
}

function enrich(row: Row): Row {
  const out: Row = { ...row };
  const specs = inferSpecifications(out);
  out.description = description(out, specs);
  out.specifications = JSON.stringify(specs);
  out.key_features = JSON.stringify(keyFeatures(out, specs));
  out.warranty_note = WARRANTY_NOTE;
  out.compatibility = compatibility(out);
  out.stock = out.stock || "10";
  out.is_active = "false";
  out.is_featured = "false";
  out.is_offer = "false";
  out.market_price = out.market_price || out.price || "";
  out.image_flags = imageFlags(out).join("|");
  out.image_score = out.image_status === "ready" && !out.image_flags ? "100" : out.image_status === "ready" ? "70" : "0";
  out.pricing_warning = out.pricing_warning || "false";
  out.price_strategy = out.price_strategy || "single_source";
  out.image_quality = out.image_quality || "";
  return out;
}

async function loadInputs(): Promise<Row[]> {
  const files = (await fs.readdir(BATCHES_DIR))
    .filter((file) => file.endsWith(".csv") && !GENERATED_INPUT_EXCLUDES.has(file))
    .sort();
  const rows: Row[] = [];
  for (const file of files) {
    const parsed = parseCsv(await fs.readFile(path.join(BATCHES_DIR, file), "utf8"));
    for (const row of parsed) rows.push({ ...row, _input_file: file });
  }
  return rows;
}

async function main() {
  await fs.mkdir(BATCHES_DIR, { recursive: true });
  await fs.mkdir(AUDIT_DIR, { recursive: true });

  const inputRows = await loadInputs();
  const clean: Row[] = [];
  const review: Row[] = [];
  const rejected: Row[] = [];
  const seenNames = new Set<string>();
  let duplicatesRemoved = 0;
  let missingImageCount = 0;
  let badImageCount = 0;
  let missingDescriptionCount = 0;
  let missingSpecsCount = 0;
  let sparePartsMissingCompatibility = 0;

  for (const raw of inputRows) {
    const row = enrich(raw);
    const nameKey = normalize(row.name);
    const price = numberValue(row.price);
    const flags = imageFlags(row);
    const imageExists = await localImageExists(row.image);
    const placeholderImage = isPlaceholderImage(row);

    if (!row.name || !row.price || !row.image || placeholderImage || isBadTitle(row.name)) {
      if (!row.image) missingImageCount += 1;
      rejected.push({ ...row, rejection_reason: !row.image ? "missing_image" : placeholderImage ? "placeholder_image" : "bad_or_missing_required_field" });
      continue;
    }

    if (seenNames.has(nameKey)) {
      duplicatesRemoved += 1;
      rejected.push({ ...row, rejection_reason: "duplicate_normalized_name" });
      continue;
    }

    if (!price) {
      rejected.push({ ...row, rejection_reason: "missing_or_invalid_price" });
      continue;
    }

    if (row.image_status === "rejected" || flags.length > 0 || !imageExists) {
      if (flags.length > 0 || row.image_status === "rejected") badImageCount += 1;
      if (!imageExists) missingImageCount += 1;
      row.needs_review = "true";
      review.push({ ...row, review_reason: !imageExists ? "missing_or_broken_local_image" : `image_flags:${flags.join("|")}` });
      seenNames.add(nameKey);
      continue;
    }

    if (row.category === "Spare Parts" && !row.compatibility) {
      sparePartsMissingCompatibility += 1;
      row.needs_review = "true";
      review.push({ ...row, review_reason: "spare_part_missing_compatibility" });
      seenNames.add(nameKey);
      continue;
    }

    if (!row.description) missingDescriptionCount += 1;
    if (!row.specifications || row.specifications === "{}") missingSpecsCount += 1;

    row.needs_review = "false";
    clean.push(row);
    seenNames.add(nameKey);
  }

  await writeCsv(CLEAN_OUT, clean);
  await writeCsv(REVIEW_OUT, review);
  await writeCsv(REJECTED_OUT, rejected);

  const categoryDistribution: Record<string, number> = {};
  const brandDistribution: Record<string, number> = {};
  for (const row of clean) {
    categoryDistribution[row.category || "(missing)"] = (categoryDistribution[row.category || "(missing)"] || 0) + 1;
    brandDistribution[row.brand || "(missing)"] = (brandDistribution[row.brand || "(missing)"] || 0) + 1;
  }

  const checkup = {
    total_input_rows: inputRows.length,
    clean_rows: clean.length,
    review_rows: review.length,
    rejected_rows: rejected.length,
    duplicates_removed: duplicatesRemoved,
    missing_image_count: missingImageCount,
    bad_image_count: badImageCount,
    missing_description_count: missingDescriptionCount,
    missing_specs_count: missingSpecsCount,
    category_distribution: categoryDistribution,
    brand_distribution: brandDistribution,
    spare_parts_missing_compatibility: sparePartsMissingCompatibility,
    removed: {
      demo_test_sample_lorem_or_fake: rejected.filter((row) => /demo|test|sample|lorem|fake/i.test(`${row.name} ${row.rejection_reason}`)).length,
      duplicates: duplicatesRemoved,
      missing_required_fields_or_images: rejected.filter((row) => /missing/.test(row.rejection_reason || "")).length,
      placeholder_images: rejected.filter((row) => row.rejection_reason === "placeholder_image").length,
      bad_titles: rejected.filter((row) => row.rejection_reason === "bad_or_missing_required_field").length,
    },
  };

  await fs.writeFile(CHECKUP_OUT, JSON.stringify(checkup, null, 2), "utf8");
  console.log(JSON.stringify(checkup, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
