import fs from "node:fs/promises";
import path from "node:path";
import { AUDIT_DIR, BATCHES_DIR, IMPORT_DIR, ROOT_DIR } from "./config";
import { exportRowsToFile } from "./export";

type Row = Record<string, string>;

const PRODUCTS_CSV = path.join(IMPORT_DIR, "products_import.csv");
const IMAGE_AUDIT_JSON = path.join(AUDIT_DIR, "image_audit.json");
const REPORT_JSON = path.join(AUDIT_DIR, "category_master_report.json");

const SMALL_APPLIANCE_SUBCATEGORIES = new Set([
  "Fryers",
  "Air Fryers",
  "Microwaves & Ovens",
  "Blenders & Mixers",
  "Hand Blenders",
  "Hand Mixers",
  "Food Processors",
  "Food Processors & Grinders",
  "Grinders",
  "Meat Grinders",
  "Kitchen Machines",
  "Kettles",
  "Toasters & Sandwich Makers",
  "Sandwich Makers",
  "Vacuum Cleaners",
  "Irons",
  "Water Coolers & Filters",
  "Specialty Appliances & Tools",
  "Home & Kitchen Tools",
]);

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

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (/^[a-z]{2,}$/i.test(word) ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word.toUpperCase()))
    .join(" ");
}

function localImagePath(image: string): string {
  const clean = image.replace(/^\/+/, "").replace(/\//g, path.sep);
  if (clean.toLowerCase().startsWith(`product-images${path.sep}`)) return path.join(ROOT_DIR, "public", clean);
  return path.join(ROOT_DIR, clean);
}

function numberValue(value: string): number | null {
  const numeric = Number((value || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function isBadName(name: string): boolean {
  const normalized = normalize(name);
  const compact = normalized.replace(/[^a-z0-9]/g, "");
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const uuidGroups = tokens.filter((token) => /^[a-f0-9]{4,12}$/i.test(token)).length;
  if (!normalized || normalized.length <= 8) return true;
  if (uuidGroups > 2) return true;
  if (/^[a-z0-9]{12,}$/i.test(compact) && !/(kitchen|machine|blender|mixer|fryer|iron|vacuum|toaster|sandwich|microwave|oven|juicer|processor|grinder|kettle|cooler|filter|tool)/i.test(normalized)) {
    return true;
  }
  return false;
}

function slugTitle(url: string): string {
  try {
    const parsed = new URL(url);
    const slug = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "");
    return titleCase(slug.replace(/\.(html?|aspx?)$/i, "").replace(/[-_+]+/g, " ").replace(/\b[0-9a-f]{16,}\b/gi, "").trim());
  } catch {
    return "";
  }
}

function imageFileTitle(image: string): string {
  const base = path.basename(image || "", path.extname(image || ""));
  return titleCase(base.replace(/[-_+]+/g, " ").trim());
}

function reconstructedName(row: Row, auditNameByUrl: Map<string, string>): { name: string; uncertain: boolean } {
  if (!isBadName(row.name)) return { name: row.name, uncertain: false };
  const candidates = [slugTitle(row.reference_url), auditNameByUrl.get(row.reference_url) || "", imageFileTitle(row.image)];
  const best = candidates.find((candidate) => candidate && !isBadName(candidate));
  if (best) return { name: best, uncertain: false };
  const fallback = candidates.find(Boolean);
  return { name: fallback || row.name, uncertain: true };
}

async function imageExists(row: Row): Promise<boolean> {
  if (!row.image || row.image_status !== "ready") return false;
  try {
    await fs.access(localImagePath(row.image));
    return true;
  } catch {
    return false;
  }
}

function increment(map: Record<string, number>, key: string) {
  map[key] = (map[key] || 0) + 1;
}

async function main() {
  await fs.mkdir(BATCHES_DIR, { recursive: true });
  await fs.mkdir(AUDIT_DIR, { recursive: true });

  const rows = parseCsv(await fs.readFile(PRODUCTS_CSV, "utf8"));
  const columns = Object.keys(rows[0] || {});
  const auditNameByUrl = new Map<string, string>();
  try {
    const audit = JSON.parse(await fs.readFile(IMAGE_AUDIT_JSON, "utf8"));
    for (const record of audit) {
      if (record.url && record.name) auditNameByUrl.set(record.url, record.name);
    }
  } catch {
    // Audit is helpful but not required.
  }

  const normalizedRows: Row[] = [];
  for (const sourceRow of rows) {
    const row = { ...sourceRow };
    if (row.category === "Small Appliances" && SMALL_APPLIANCE_SUBCATEGORIES.has(row.subcategory)) {
      const rebuilt = reconstructedName(row, auditNameByUrl);
      row.name = rebuilt.name;
      if (rebuilt.uncertain) row.needs_review = "true";
    }
    normalizedRows.push(row);
  }

  const smallAll = normalizedRows.filter((row) => row.category === "Small Appliances" && SMALL_APPLIANCE_SUBCATEGORIES.has(row.subcategory));
  const coffeeAll = normalizedRows.filter((row) => row.category === "Coffee");
  const coffeeMachinesAll = normalizedRows.filter((row) => row.category === "Coffee Machines");
  const sparePartsAll = normalizedRows.filter((row) => row.category === "Spare Parts");

  async function splitReadyNeedsReview(inputRows: Row[]) {
    const ready: Row[] = [];
    const needsReview: Row[] = [];
    const seenNames = new Set<string>();
    const seenBrandModels = new Set<string>();
    for (const sourceRow of inputRows) {
      const row = { ...sourceRow };
      const price = numberValue(row.price);
      const nameKey = normalize(row.name);
      const brandModelKey = `${normalize(row.brand)}|${normalize(row.model)}`;
      const hasBrandModel = Boolean(normalize(row.brand) && normalize(row.model));
      const duplicate = seenNames.has(nameKey) || (hasBrandModel && seenBrandModels.has(brandModelKey));
      const readyRow =
        !isBadName(row.name) &&
        Boolean(row.reference_url) &&
        Boolean(row.category) &&
        Boolean(row.subcategory) &&
        price !== null &&
        price >= 100 &&
        price <= 100000 &&
        row.pricing_warning !== "true" &&
        row.price_strategy !== "needs_manual_check" &&
        (await imageExists(row)) &&
        !duplicate;

      if (readyRow) {
        row.is_active = "false";
        row.needs_review = "false";
        ready.push(row);
        seenNames.add(nameKey);
        if (hasBrandModel) seenBrandModels.add(brandModelKey);
      } else {
        row.needs_review = "true";
        needsReview.push(row);
      }
    }
    return { ready, needsReview };
  }

  const small = await splitReadyNeedsReview(smallAll);
  const coffee = await splitReadyNeedsReview(coffeeAll);
  const coffeeMachines = await splitReadyNeedsReview(coffeeMachinesAll);
  const spareParts = await splitReadyNeedsReview(sparePartsAll);

  await exportRowsToFile(path.join(BATCHES_DIR, "master_small_appliances_all.csv"), columns, smallAll);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_small_appliances_ready.csv"), columns, small.ready);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_small_appliances_needs_review.csv"), columns, small.needsReview);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_coffee_all.csv"), columns, coffeeAll);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_coffee_ready.csv"), columns, coffee.ready);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_coffee_machines_all.csv"), columns, coffeeMachinesAll);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_coffee_machines_ready.csv"), columns, coffeeMachines.ready);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_spare_parts_all.csv"), columns, sparePartsAll);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_spare_parts_ready.csv"), columns, spareParts.ready);
  await exportRowsToFile(path.join(BATCHES_DIR, "master_spare_parts_needs_review.csv"), columns, spareParts.needsReview);

  const smallBySubcategory: Record<string, number> = {};
  for (const row of smallAll) increment(smallBySubcategory, row.subcategory);

  const report = {
    small_appliances_all_count: smallAll.length,
    small_appliances_ready_count: small.ready.length,
    small_appliances_needs_review_count: small.needsReview.length,
    small_appliances_by_subcategory: smallBySubcategory,
    coffee_all_count: coffeeAll.length,
    coffee_ready_count: coffee.ready.length,
    coffee_machines_all_count: coffeeMachinesAll.length,
    coffee_machines_ready_count: coffeeMachines.ready.length,
    spare_parts_all_count: sparePartsAll.length,
    spare_parts_ready_count: spareParts.ready.length,
    spare_parts_needs_review_count: spareParts.needsReview.length,
  };

  await fs.writeFile(REPORT_JSON, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
