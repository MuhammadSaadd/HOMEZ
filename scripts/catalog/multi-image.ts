import fs from "node:fs/promises";
import path from "node:path";

type Row = Record<string, string>;

const ROOT = process.cwd();
const BATCHES_DIR = path.join(ROOT, "data", "import", "batches");
const AUDIT_DIR = path.join(ROOT, "data", "import", "audit");

const CLEAN_IN = path.join(BATCHES_DIR, "import_ready_final_clean.csv");
const REVIEW_IN = path.join(BATCHES_DIR, "import_ready_review.csv");
const CHECKUP_IN = path.join(AUDIT_DIR, "final_catalog_checkup.json");
const FINAL_OUT = path.join(BATCHES_DIR, "import_ready_final_multi_image.csv");
const REVIEW_OUT = path.join(BATCHES_DIR, "import_ready_multi_image_review.csv");
const CHECKUP_OUT = path.join(AUDIT_DIR, "multi_image_checkup.json");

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
  "specs_status",
  "activation_status",
];

const BAD_IMAGE_PATTERNS = [
  "placeholder",
  "placehold",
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
  "picsum",
  "blob:",
];

const GENERIC_SPEC_KEYS = new Set(["category_hint", "type"]);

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
  return (value || "").trim().toLowerCase();
}

function parseJsonArray(value: string): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return value
      .split(/[|;]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
}

function parseJsonObject(value: string): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function localImagePath(image: string): string {
  const clean = image.replace(/^\/+/, "").replace(/\//g, path.sep);
  if (clean.toLowerCase().startsWith(`product-images${path.sep}`)) return path.join(ROOT, "public", clean);
  return path.join(ROOT, clean);
}

async function localImageExists(image: string): Promise<boolean> {
  if (!image || /^https?:\/\//i.test(image)) return true;
  try {
    await fs.access(localImagePath(image));
    return true;
  } catch {
    return false;
  }
}

function imageFlags(value: string): string[] {
  const hay = normalize(value);
  return BAD_IMAGE_PATTERNS.filter((pattern) => hay.includes(pattern));
}

async function validImageCandidate(candidate: string): Promise<{ valid: boolean; flags: string[] }> {
  const flags = imageFlags(candidate);
  if (!candidate || flags.length > 0) return { valid: false, flags };
  if (!(await localImageExists(candidate))) return { valid: false, flags: ["missing_local_file"] };
  return { valid: true, flags };
}

function collectImageCandidates(row: Row): string[] {
  const candidates: string[] = [];
  const fields = Object.keys(row).filter((field) => field === "image" || field === "images" || field === "image_source_url" || /image/i.test(field));
  for (const field of fields) {
    if (field === "image_status" || field === "image_quality" || field === "image_flags" || field === "image_score") continue;
    if (field === "images") candidates.push(...parseJsonArray(row[field]));
    else if (row[field]) candidates.push(row[field]);
  }

  const deduped: string[] = [];
  for (const candidate of candidates.map((item) => item.trim()).filter(Boolean)) {
    if (!deduped.some((existing) => normalize(existing) === normalize(candidate))) deduped.push(candidate);
  }
  return deduped.slice(0, 8);
}

function meaningfulSpecKeys(specs: Record<string, unknown>): string[] {
  return Object.entries(specs)
    .filter(([key, value]) => !GENERIC_SPEC_KEYS.has(key) && value !== null && value !== undefined && String(value).trim() !== "")
    .map(([key]) => key);
}

function specsStatus(row: Row): "complete" | "partial" | "missing" {
  const specs = parseJsonObject(row.specifications);
  const keys = meaningfulSpecKeys(specs);
  const category = normalize(row.category);
  const subcategory = normalize(row.subcategory);
  const hasAny = (names: string[]) => names.some((name) => Boolean(specs[name]));

  if (row.category === "Spare Parts" && !row.compatibility) return keys.length ? "partial" : "missing";
  if (category === "coffee machines" && hasAny(["machine_type", "pressure_bar", "capsule_system", "milk_system"])) return "complete";
  if (subcategory.includes("air fryer") && hasAny(["capacity", "wattage", "control_type", "presets"])) return "complete";
  if (subcategory.includes("kettle") && hasAny(["capacity", "wattage", "material"])) return "complete";
  if (category === "coffee" && hasAny(["weight", "roast_level", "format", "intensity"])) return "complete";
  if (category === "personal care" && hasAny(["power_source", "attachments", "usage_type"])) return "complete";
  if (category === "health care" && hasAny(["measurement_type", "power_source", "included_accessories"])) return "complete";
  if (keys.length >= 3) return "complete";
  if (keys.length >= 1) return "partial";
  return "missing";
}

function isSimpleAccessoryOrCoffee(row: Row): boolean {
  return row.category === "Coffee" || /accessor|capsule|beverage|coffee/i.test(`${row.category} ${row.subcategory}`);
}

function hasWeakDescription(row: Row): boolean {
  return !row.description || row.description.trim().length < 40;
}

function activationStatus(row: Row, images: string[], status: "clean" | "needs_review" | "rejected", specs: "complete" | "partial" | "missing") {
  const features = parseJsonArray(row.key_features);
  const missingRequired = !row.name || !row.price || !row.image || images.length === 0;
  if (missingRequired || status === "rejected") return "do_not_activate";
  if (specs === "missing" && !isSimpleAccessoryOrCoffee(row)) return "do_not_activate";
  if (status === "needs_review" || specs === "partial" || hasWeakDescription(row)) return "review";
  if (row.category === "Spare Parts" && !row.compatibility) return "review";
  if (features.length < 3) return "review";
  if (specs === "complete" || isSimpleAccessoryOrCoffee(row)) return "ready";
  return "review";
}

async function processRow(source: Row): Promise<Row> {
  const row = { ...source };
  const validImages: string[] = [];
  const flags = new Set<string>(parseJsonArray(row.image_flags));

  for (const candidate of collectImageCandidates(row)) {
    const checked = await validImageCandidate(candidate);
    checked.flags.forEach((flag) => flags.add(flag));
    if (checked.valid && !validImages.some((image) => normalize(image) === normalize(candidate))) validImages.push(candidate);
    if (validImages.length >= 4) break;
  }

  if (validImages.length > 0 && row.image && normalize(validImages[0]) !== normalize(row.image)) {
    validImages.sort((a, b) => (normalize(a) === normalize(row.image) ? -1 : normalize(b) === normalize(row.image) ? 1 : 0));
  }

  const imageStatus: "clean" | "needs_review" | "rejected" =
    validImages.length === 0 || row.image_status === "rejected" ? "rejected" : flags.size > 0 ? "needs_review" : "clean";
  const quality = imageStatus === "clean" ? (validImages[0]?.startsWith("/product-images/") ? "high" : "medium") : validImages.length ? "low" : "unknown";
  const score = imageStatus === "clean" ? (quality === "high" ? 100 : 80) : imageStatus === "needs_review" ? 50 : 0;
  const specs = specsStatus(row);
  const activation = activationStatus(row, validImages, imageStatus, specs);

  row.images = JSON.stringify(validImages.slice(0, 4));
  row.image = validImages[0] || row.image || "";
  row.image_status = imageStatus;
  row.image_quality = quality;
  row.image_flags = JSON.stringify(Array.from(flags));
  row.image_score = String(score);
  row.specs_status = specs;
  row.activation_status = activation;
  row.needs_review = activation === "ready" ? "false" : "true";
  row.is_active = "false";
  row.is_featured = "false";
  row.is_offer = "false";
  row.stock = row.stock || "10";
  return row;
}

async function main() {
  await fs.mkdir(BATCHES_DIR, { recursive: true });
  await fs.mkdir(AUDIT_DIR, { recursive: true });

  try {
    await fs.readFile(CHECKUP_IN, "utf8");
  } catch {
    // Prior checkup is an input hint, but row processing can continue without it.
  }

  const cleanInput = parseCsv(await fs.readFile(CLEAN_IN, "utf8"));
  const reviewInput = parseCsv(await fs.readFile(REVIEW_IN, "utf8"));
  const input = [...cleanInput, ...reviewInput];
  const finalRows: Row[] = [];
  const reviewRows: Row[] = [];

  for (const row of input) {
    const processed = await processRow(row);
    if (processed.activation_status === "ready") finalRows.push(processed);
    else reviewRows.push(processed);
  }

  await writeCsv(FINAL_OUT, finalRows);
  await writeCsv(REVIEW_OUT, reviewRows);

  const allRows = [...finalRows, ...reviewRows];
  const statusCounts = {
    ready: allRows.filter((row) => row.activation_status === "ready").length,
    review: allRows.filter((row) => row.activation_status === "review").length,
    do_not_activate: allRows.filter((row) => row.activation_status === "do_not_activate").length,
  };
  const specsCounts = {
    complete: allRows.filter((row) => row.specs_status === "complete").length,
    partial: allRows.filter((row) => row.specs_status === "partial").length,
    missing: allRows.filter((row) => row.specs_status === "missing").length,
  };
  const categoryDistribution: Record<string, Record<string, number>> = {};
  for (const row of allRows) {
    const category = row.category || "(missing)";
    categoryDistribution[category] ||= { ready: 0, review: 0, do_not_activate: 0 };
    categoryDistribution[category][row.activation_status] += 1;
  }

  const checkup = {
    total_input_rows: input.length,
    multi_image_rows: allRows.length,
    single_image_rows: allRows.filter((row) => parseJsonArray(row.images).length === 1).length,
    rows_moved_to_review: cleanInput.length - finalRows.length,
    ready_rows: statusCounts.ready,
    review_rows: statusCounts.review,
    do_not_activate_rows: statusCounts.do_not_activate,
    specs_complete: specsCounts.complete,
    specs_partial: specsCounts.partial,
    specs_missing: specsCounts.missing,
    products_with_2_plus_images: allRows.filter((row) => parseJsonArray(row.images).length >= 2).length,
    products_with_3_plus_images: allRows.filter((row) => parseJsonArray(row.images).length >= 3).length,
    spare_parts_missing_compatibility: allRows.filter((row) => row.category === "Spare Parts" && !row.compatibility).length,
    category_distribution_by_activation_status: categoryDistribution,
  };

  await fs.writeFile(CHECKUP_OUT, JSON.stringify(checkup, null, 2), "utf8");
  console.log(JSON.stringify(checkup, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
