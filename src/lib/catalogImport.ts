/**
 * Catalogue CSV export / import planning. Pure functions shared by the admin API routes and tests.
 *
 * Matching uses the stable product ID first, then the exact SKU; names are never used to match.
 * Only columns present in the uploaded header are applied, so deleting a column leaves that field unchanged.
 */

export const CSV_MAX_BYTES = 2 * 1024 * 1024;
export const CSV_MAX_ROWS = 2000;
const MAX_PRICE = 10_000_000;
const MAX_STOCK = 100_000;
const MAX_IMAGES = 60;

export const CSV_COLUMNS = [
  'id',
  'sku',
  'model',
  'brand',
  'name_en',
  'name_ar',
  'category_slug',
  'subcategory',
  'price_egp',
  'compare_at_price_egp',
  'stock',
  'availability',
  'status',
  'featured',
  'description_en',
  'description_ar',
  'specifications_json',
  'key_features_json',
  'image_urls',
  'updated_at',
] as const;
export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** Exported for reference only; ignored on import. */
const READ_ONLY_COLUMNS = new Set<string>(['availability', 'updated_at']);

export type DbProduct = {
  id: string;
  sku: string | null;
  model: string | null;
  brand: string | null;
  name_en: string | null;
  name: string | null;
  name_ar: string | null;
  category_slug: string | null;
  subcategory: string | null;
  category: string | null;
  price: number | string | null;
  old_price_egp: number | string | null;
  stock: number | null;
  stock_count: number | null;
  is_active: boolean | null;
  client_approved: boolean | null;
  is_featured: boolean | null;
  featured_homepage: boolean | null;
  description_en: string | null;
  description: string | null;
  description_ar: string | null;
  specifications: unknown;
  key_features: unknown;
  images: unknown;
  image: string | null;
  updated_at: string | null;
};

export const DB_PRODUCT_COLUMNS =
  'id,sku,model,brand,name_en,name,name_ar,category_slug,subcategory,category,price,old_price_egp,stock,stock_count,is_active,client_approved,is_featured,featured_homepage,description_en,description,description_ar,specifications,key_features,images,image,updated_at';

export type CategoryRef = { slug: string; name_en: string | null; parent_slug: string | null; is_active: boolean | null };

// ---------------------------------------------------------------------------
// CSV text <-> cells
// ---------------------------------------------------------------------------

/** RFC 4180 parser: quoted fields may contain commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else inQuotes = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === '') inQuotes = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (inQuotes) throw new Error('Unclosed quoted field');
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutralise spreadsheet formulas: a leading = + - @ tab or CR is prefixed with an apostrophe. */
export function guardCell(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

/** Reverse of guardCell for values that came back from a spreadsheet. */
function unguard(value: string): string {
  return value.length > 1 && value[0] === "'" && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;
}

function quote(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(header: readonly string[], rows: Record<string, string>[]): string {
  const lines = [header.map(quote).join(',')];
  for (const r of rows) lines.push(header.map((h) => quote(guardCell(r[h] ?? ''))).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

function westernDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => ARABIC_DIGITS[d] ?? d).replace(/٫/g, '.').replace(/٬/g, ',');
}

/** "1,250.50", "EGP 1250", "١٢٥٠ ج.م" -> 1250.5. Returns NaN for anything else. */
export function parseMoney(raw: string): number {
  const s = westernDigits(raw).replace(/EGP|LE|ج\.?م\.?|جنيه/gi, '').replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Number(s);
}

function parseIntStrict(raw: string): number {
  const s = westernDigits(raw).replace(/[\s,]/g, '');
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

function imagesOf(p: DbProduct): string[] {
  const list = Array.isArray(p.images) ? p.images.filter((u): u is string => typeof u === 'string' && !!u.trim()) : [];
  if (list.length) return list;
  return p.image ? [p.image] : [];
}

function stockOf(p: DbProduct): number {
  return Math.max(0, Number(p.stock_count ?? p.stock ?? 0) || 0);
}

function stableJson(v: unknown): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.length ? JSON.stringify(v) : '';
  if (typeof v === 'object') return Object.keys(v as object).length ? JSON.stringify(v) : '';
  return '';
}

export function statusOf(p: Pick<DbProduct, 'is_active' | 'client_approved'>): 'published' | 'draft' {
  return p.is_active && p.client_approved ? 'published' : 'draft';
}

function availabilityOf(stock: number): string {
  return stock <= 0 ? 'sold_out' : stock === 1 ? 'last_one' : 'in_stock';
}

export function exportRow(p: DbProduct): Record<CsvColumn, string> {
  const price = num(p.price);
  const compare = num(p.old_price_egp);
  const stock = stockOf(p);
  return {
    id: p.id,
    sku: str(p.sku),
    model: str(p.model),
    brand: str(p.brand),
    name_en: str(p.name_en || p.name),
    name_ar: str(p.name_ar),
    category_slug: str(p.category_slug),
    subcategory: str(p.subcategory || p.category),
    price_egp: price == null ? '' : String(price),
    compare_at_price_egp: compare == null ? '' : String(compare),
    stock: String(stock),
    availability: availabilityOf(stock),
    status: statusOf(p),
    featured: p.is_featured || p.featured_homepage ? 'yes' : 'no',
    description_en: str(p.description_en || p.description),
    description_ar: str(p.description_ar),
    specifications_json: stableJson(p.specifications),
    key_features_json: stableJson(p.key_features),
    image_urls: imagesOf(p).join(' | '),
    updated_at: str(p.updated_at),
  };
}

export function buildExportCsv(products: DbProduct[]): string {
  return toCsv(CSV_COLUMNS, products.map(exportRow));
}

export function buildTemplateCsv(): string {
  return toCsv(CSV_COLUMNS, [
    {
      id: '',
      sku: 'BRAND-MODEL123',
      model: 'MODEL123',
      brand: 'Brand',
      name_en: 'Product name in English',
      name_ar: 'اسم المنتج بالعربية',
      category_slug: 'kitchen-appliances',
      subcategory: 'Kettles',
      price_egp: '1500',
      compare_at_price_egp: '',
      stock: '5',
      availability: '',
      status: 'draft',
      featured: 'no',
      description_en: 'Short factual description.',
      description_ar: 'وصف مختصر.',
      specifications_json: '{"Power|القدرة":"2200 W|2200 وات"}',
      key_features_json: '["Feature one"]',
      image_urls: '',
      updated_at: '',
    },
  ]);
}

// ---------------------------------------------------------------------------
// Import planning
// ---------------------------------------------------------------------------

export type FieldChange = { field: string; from: string; to: string };
export type PlannedRow = {
  line: number;
  kind: 'create' | 'update' | 'unchanged' | 'error';
  id: string | null;
  sku: string;
  name: string;
  changes: FieldChange[];
  errors: string[];
  warnings: string[];
};
export type ImportOp = { op: 'insert' | 'update'; id?: string; fields: Record<string, unknown>; stock?: number };
export type ImportPlan = {
  rows: PlannedRow[];
  ops: ImportOp[];
  headerErrors: string[];
  ignoredColumns: string[];
  summary: { total: number; create: number; update: number; unchanged: number; error: number; stockChanges: number };
};

export type PlanOptions = {
  /** Public storage prefix every image URL must start with, e.g. https://x.supabase.co/storage/v1/object/public/product-media/ */
  imagePrefix: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._\-/]{1,79}$/;

function normModel(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseBool(raw: string): boolean | null {
  const s = raw.trim().toLowerCase();
  if (['yes', 'true', '1', 'y', 'نعم'].includes(s)) return true;
  if (['no', 'false', '0', 'n', 'لا', ''].includes(s)) return false;
  return null;
}

function validImageUrl(u: string, prefix: string): boolean {
  if (!prefix || !u.startsWith(prefix)) return false;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && !url.search && !url.hash && /^[A-Za-z0-9/_.\-%]+$/.test(url.pathname) && !url.pathname.includes('..');
  } catch {
    return false;
  }
}

export function planImport(text: string, current: DbProduct[], categories: CategoryRef[], opts: PlanOptions): ImportPlan {
  const plan: ImportPlan = {
    rows: [],
    ops: [],
    headerErrors: [],
    ignoredColumns: [],
    summary: { total: 0, create: 0, update: 0, unchanged: 0, error: 0, stockChanges: 0 },
  };
  let table: string[][];
  try {
    table = parseCsv(text);
  } catch (e) {
    plan.headerErrors.push(e instanceof Error ? e.message : 'Could not read the CSV file.');
    return plan;
  }
  if (table.length < 2) {
    plan.headerErrors.push('The file has no data rows.');
    return plan;
  }
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const known = new Set<string>(CSV_COLUMNS);
  const seenHeader = new Set<string>();
  for (const h of header) {
    if (seenHeader.has(h)) plan.headerErrors.push(`Column "${h}" appears more than once.`);
    seenHeader.add(h);
    if (!known.has(h) && h) plan.ignoredColumns.push(h);
  }
  if (!header.includes('sku') && !header.includes('id')) plan.headerErrors.push('The file needs an "id" or "sku" column.');
  if (table.length - 1 > CSV_MAX_ROWS) plan.headerErrors.push(`Too many rows (max ${CSV_MAX_ROWS}).`);
  if (plan.headerErrors.length) return plan;

  const has = (c: CsvColumn) => header.includes(c) && !READ_ONLY_COLUMNS.has(c);
  const byId = new Map(current.map((p) => [p.id.toLowerCase(), p]));
  const bySku = new Map<string, DbProduct>();
  for (const p of current) if (p.sku) bySku.set(p.sku.trim().toUpperCase(), p);
  const topCats = new Map(
    categories.filter((c) => !c.parent_slug).map((c) => [c.slug, c]),
  );

  // First pass: duplicates inside the file.
  const records = table.slice(1).map((cells, i) => {
    const rec: Record<string, string> = {};
    header.forEach((h, j) => {
      rec[h] = unguard((cells[j] ?? '').replace(/\r\n?/g, '\n').trim());
    });
    return { line: i + 2, rec };
  });
  const skuCount = new Map<string, number>();
  const idCount = new Map<string, number>();
  const modelSkus = new Map<string, Set<string>>();
  for (const { rec } of records) {
    const sku = (rec.sku ?? '').toUpperCase();
    if (sku) skuCount.set(sku, (skuCount.get(sku) ?? 0) + 1);
    const id = (rec.id ?? '').toLowerCase();
    if (id) idCount.set(id, (idCount.get(id) ?? 0) + 1);
    const m = normModel(rec.model ?? '');
    if (m.length >= 3 && sku) {
      if (!modelSkus.has(m)) modelSkus.set(m, new Set());
      modelSkus.get(m)!.add(sku);
    }
  }

  for (const { line, rec } of records) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const changes: FieldChange[] = [];
    const fields: Record<string, unknown> = {};
    const idRaw = (rec.id ?? '').trim();
    const skuRaw = (rec.sku ?? '').trim();
    const skuKey = skuRaw.toUpperCase();

    let existing: DbProduct | undefined;
    if (idRaw) {
      if (!UUID_RE.test(idRaw)) errors.push('Product ID is not a valid ID. Leave it empty for new products.');
      else {
        existing = byId.get(idRaw.toLowerCase());
        if (!existing) errors.push('Product ID not found. Leave it empty to add a new product.');
      }
      if ((idCount.get(idRaw.toLowerCase()) ?? 0) > 1) errors.push('The same product ID appears on more than one row.');
    } else if (skuKey) {
      existing = bySku.get(skuKey);
    }
    if (skuKey) {
      if (!SKU_RE.test(skuRaw)) errors.push('SKU may contain only letters, numbers and . _ - / (2-80 characters).');
      if ((skuCount.get(skuKey) ?? 0) > 1) errors.push(`Duplicate SKU in file: ${skuRaw}.`);
      const owner = bySku.get(skuKey);
      if (owner && existing && owner.id !== existing.id) errors.push(`SKU ${skuRaw} already belongs to another product (${owner.name_en || owner.id}).`);
    }
    const isCreate = !existing;
    if (isCreate && !skuKey) errors.push('New products need a SKU.');

    const cur = existing ? exportRow(existing) : null;
    const set = (field: string, csvCol: CsvColumn, dbVal: unknown, display: string) => {
      const before = cur ? cur[csvCol] : '';
      if (isCreate || before !== display) {
        fields[field] = dbVal;
        if (!isCreate || display) changes.push({ field: csvCol, from: before, to: display });
      }
    };

    if (existing && has('sku') && skuKey && existing.sku?.toUpperCase() !== skuKey) {
      warnings.push(`SKU changes from ${existing.sku ?? '(none)'} to ${skuRaw}.`);
    }
    if (has('sku') && skuRaw) set('sku', 'sku', skuRaw, skuRaw);

    const text = (col: CsvColumn, field: string, max: number, required = false) => {
      if (!has(col) && !isCreate) return;
      const v = rec[col] ?? '';
      if (required && !v) {
        errors.push(`${col} is required.`);
        return;
      }
      if (v.length > max) {
        errors.push(`${col} is longer than ${max} characters.`);
        return;
      }
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) {
        errors.push(`${col} contains control characters.`);
        return;
      }
      set(field, col, v, v);
    };
    text('name_en', 'name_en', 300, true);
    text('name_ar', 'name_ar', 300);
    text('brand', 'brand', 80);
    text('model', 'model', 120);
    text('subcategory', 'subcategory', 120);
    text('description_en', 'description_en', 20000);
    text('description_ar', 'description_ar', 20000);

    // Category
    if (has('category_slug') || isCreate) {
      const slug = (rec.category_slug ?? '').trim();
      const cat = topCats.get(slug);
      if (!slug) errors.push('category_slug is required.');
      else if (!cat) errors.push(`Unknown category_slug "${slug}". Use one of: ${Array.from(topCats.keys()).join(', ')}.`);
      else {
        const before = cur?.category_slug ?? '';
        if (isCreate || before !== slug) {
          fields.category_slug = slug;
          fields.category_parent = cat.name_en ?? slug;
          changes.push({ field: 'category_slug', from: before, to: slug });
        }
      }
    }

    // Prices (empty price = unchanged; prices are never cleared by import).
    const curPrice = existing ? num(existing.price) : null;
    let newPrice = curPrice;
    if (has('price_egp')) {
      const raw = rec.price_egp ?? '';
      if (raw) {
        const p = parseMoney(raw);
        if (!Number.isFinite(p) || p <= 0 || p >= MAX_PRICE) errors.push('price_egp must be a positive EGP amount (max 2 decimals).');
        else {
          newPrice = p;
          if (curPrice !== p) {
            fields.price = p;
            changes.push({ field: 'price_egp', from: curPrice == null ? '' : String(curPrice), to: String(p) });
          }
        }
      } else if (isCreate) newPrice = null;
    }
    let newCompare = existing ? num(existing.old_price_egp) : null;
    if (has('compare_at_price_egp')) {
      const raw = rec.compare_at_price_egp ?? '';
      const before = existing ? num(existing.old_price_egp) : null;
      let c: number | null = null;
      if (raw) {
        c = parseMoney(raw);
        if (!Number.isFinite(c) || c <= 0 || c >= MAX_PRICE) {
          errors.push('compare_at_price_egp must be a positive EGP amount or empty.');
          c = before;
        }
      }
      newCompare = c;
      if (before !== c) {
        fields.old_price_egp = c;
        changes.push({ field: 'compare_at_price_egp', from: before == null ? '' : String(before), to: c == null ? '' : String(c) });
      }
    }
    if (newCompare != null && (newPrice == null || !(newCompare > newPrice))) {
      errors.push('compare_at_price_egp must be greater than the selling price (leave it empty for no discount).');
    }

    // Stock (empty = unchanged)
    let stockTarget: number | undefined;
    if (has('stock') && (rec.stock ?? '') !== '') {
      const s = parseIntStrict(rec.stock);
      if (!Number.isFinite(s) || s < 0 || s > MAX_STOCK) errors.push(`stock must be a whole number from 0 to ${MAX_STOCK}.`);
      else if (isCreate ? s > 0 : s !== stockOf(existing!)) {
        stockTarget = s;
        changes.push({ field: 'stock', from: existing ? String(stockOf(existing)) : '', to: String(s) });
      }
    }

    // Status / featured
    if (has('status') && (rec.status ?? '') !== '') {
      const s = rec.status.trim().toLowerCase();
      if (s !== 'published' && s !== 'draft') errors.push('status must be "published" or "draft".');
      else if (isCreate) {
        if (s === 'published') warnings.push('New products are imported as drafts; publish them after review.');
      } else if (s !== statusOf(existing!)) {
        if (s === 'published') {
          fields.is_active = true;
          fields.client_approved = true;
        } else fields.is_active = false;
        changes.push({ field: 'status', from: statusOf(existing!), to: s });
      }
    }
    if (has('featured')) {
      const b = parseBool(rec.featured ?? '');
      if (b === null) errors.push('featured must be yes or no.');
      else set('is_featured', 'featured', b, b ? 'yes' : 'no');
    }

    // JSON fields
    if (has('specifications_json')) {
      const raw = rec.specifications_json ?? '';
      if (!raw) set('specifications', 'specifications_json', {}, '');
      else {
        try {
          const v = JSON.parse(raw) as unknown;
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
          const entries = Object.entries(v as Record<string, unknown>);
          if (entries.length > 80 || entries.some(([k, x]) => typeof x !== 'string' || k.length > 120 || (x as string).length > 500)) throw new Error();
          set('specifications', 'specifications_json', v, stableJson(v));
        } catch {
          errors.push('specifications_json must be a JSON object of text values, e.g. {"Power":"2200 W"}.');
        }
      }
    }
    if (has('key_features_json')) {
      const raw = rec.key_features_json ?? '';
      if (!raw) set('key_features', 'key_features_json', [], '');
      else {
        try {
          const v = JSON.parse(raw) as unknown;
          if (!Array.isArray(v) || v.length > 40 || v.some((x) => typeof x !== 'string' || x.length > 300)) throw new Error();
          set('key_features', 'key_features_json', v, stableJson(v));
        } catch {
          errors.push('key_features_json must be a JSON list of text, e.g. ["1000 W motor"].');
        }
      }
    }

    // Images: only files already in the store's product-media bucket.
    let imagesAfter = existing ? imagesOf(existing) : [];
    if (has('image_urls')) {
      const list = (rec.image_urls ?? '').split(/\s*\|\s*|\n/).map((u) => u.trim()).filter(Boolean);
      const bad = list.filter((u) => !validImageUrl(u, opts.imagePrefix));
      if (bad.length) errors.push(`Image URLs must be uploaded store images (${bad.length} not allowed).`);
      else if (list.length > MAX_IMAGES) errors.push(`At most ${MAX_IMAGES} images per product.`);
      else if (!list.length && existing && imagesOf(existing).length) errors.push('image_urls is empty. Remove the column to keep images unchanged.');
      else if (new Set(list).size !== list.length) errors.push('image_urls contains the same image twice.');
      else {
        imagesAfter = list;
        set('images', 'image_urls', list, list.join(' | '));
      }
    }

    // Publishing an existing product needs a price and an image.
    if (fields.is_active === true && (!(Number(newPrice) > 0) || !imagesAfter.length)) {
      errors.push('A product needs a selling price and at least one image before it can be published.');
    }

    // Model conflicts: same model on another SKU (in the file or in the catalogue).
    const m = normModel(rec.model ?? (existing?.model ?? ''));
    const modelTouched = isCreate || changes.some((c) => c.field === 'model' || c.field === 'sku');
    if (m.length >= 3 && modelTouched) {
      if ((modelSkus.get(m)?.size ?? 0) > 1) warnings.push(`Model ${rec.model} appears with different SKUs in this file.`);
      const clash = current.find((p) => p.id !== existing?.id && p.model && normModel(p.model) === m);
      if (clash) warnings.push(`Another product already uses model ${clash.model} (SKU ${clash.sku ?? '—'}). Check this is not a duplicate or variant.`);
    }

    const name = rec.name_en || existing?.name_en || existing?.name || '';
    const kind: PlannedRow['kind'] = errors.length
      ? 'error'
      : isCreate
        ? 'create'
        : changes.length
          ? 'update'
          : 'unchanged';
    plan.rows.push({ line, kind, id: existing?.id ?? null, sku: skuRaw || existing?.sku || '', name, changes, errors, warnings });
    if (kind === 'create' || kind === 'update') {
      const op: ImportOp = isCreate ? { op: 'insert', fields } : { op: 'update', id: existing!.id, fields };
      if (stockTarget !== undefined) op.stock = stockTarget;
      plan.ops.push(op);
      if (stockTarget !== undefined) plan.summary.stockChanges += 1;
    }
  }
  for (const r of plan.rows) plan.summary[r.kind] += 1;
  plan.summary.total = plan.rows.length;
  return plan;
}
