// CSV export/import planning: parsing, formula-injection guard, validation, matching rules and round trip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildExportCsv, buildTemplateCsv, CSV_COLUMNS, guardCell, parseCsv, parseMoney, planImport, toCsv, type DbProduct, type DbVariant } from '../src/lib/catalogImport';

const PREFIX = 'https://example.supabase.co/storage/v1/object/public/product-media/';
const cats = [
  { slug: 'kitchen-appliances', name_en: 'Kitchen Appliances', parent_slug: null, is_active: true },
  { slug: 'personal-care', name_en: 'Personal Care', parent_slug: null, is_active: true },
  { slug: 'personal-care--shavers', name_en: 'Shavers', parent_slug: 'personal-care', is_active: true },
];
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'published-catalog.json'), 'utf8')) as Record<string, unknown>[];
const products: DbProduct[] = fixture.slice(0, 30).map((r, i) => ({
  id: String(r.id),
  sku: String(r.sku ?? `SKU-${i}`),
  model: (r.model as string) ?? null,
  brand: (r.brand as string) ?? null,
  name_en: (r.name_en as string) ?? (r.name as string) ?? `Product ${i}`,
  name: (r.name as string) ?? null,
  name_ar: (r.name_ar as string) ?? null,
  category_slug: i % 2 ? 'kitchen-appliances' : 'personal-care',
  subcategory: (r.subcategory as string) ?? null,
  category: (r.category as string) ?? null,
  price: 1000 + i * 10,
  old_price_egp: null,
  stock: 15,
  stock_count: 15,
  is_active: true,
  client_approved: true,
  is_featured: false,
  featured_homepage: null,
  description_en: '=SUM(A1:A2) starts like a formula',
  description: null,
  description_ar: 'وصف',
  specifications: { 'Power|القدرة': '2200 W|2200 وات' },
  key_features: ['One', 'Two, with comma', 'Quote "x"'],
  images: [`${PREFIX}homex-final/${String(r.id)}/01_main.webp`, `${PREFIX}homex-final/${String(r.id)}/02_image.webp`],
  image: `${PREFIX}homex-final/${String(r.id)}/01_main.webp`,
  updated_at: '2026-11-01T00:00:00Z',
}));
const plan = (csv: string) => planImport(csv, products, cats, { imagePrefix: PREFIX });

let checks = 0;
const ok = (cond: unknown, msg: string) => {
  checks++;
  assert.ok(cond, msg);
};

// Parser
ok(JSON.stringify(parseCsv('a,b\r\n"x, y","he said ""hi""\nnext line"\n')) === JSON.stringify([['a', 'b'], ['x, y', 'he said "hi"\nnext line']]), 'RFC4180 quoted fields');
ok(parseCsv('﻿id\n1\n').length === 2 && parseCsv('﻿id\n1\n')[0][0] === 'id', 'BOM stripped');
ok(guardCell('=HYPERLINK("x")') === `'=HYPERLINK("x")` && guardCell('+1') === "'+1" && guardCell('@x') === "'@x" && guardCell('plain') === 'plain', 'formula guard');
ok(parseMoney('1,250.50') === 1250.5 && parseMoney('EGP ١٬٢٥٠') === 1250 && parseMoney('١٢٥٠ ج.م') === 1250 && Number.isNaN(parseMoney('12abc')) && Number.isNaN(parseMoney('-5')), 'money parsing');

// Export: formula guard on cells, every column present
const exported = buildExportCsv(products);
ok(exported.startsWith('﻿'), 'UTF-8 BOM for Excel');
ok(exported.includes(`"'=SUM(A1:A2) starts like a formula"`) || exported.includes(`'=SUM(A1:A2) starts like a formula`), 'description formula neutralised');
ok(parseCsv(exported)[0].join(',') === CSV_COLUMNS.join(','), 'header matches columns');
ok(!/service_role|password|phone|email|customer/i.test(parseCsv(exported)[0].join(',')), 'no customer/secret columns');

// Round trip: unchanged export imports as all-unchanged
const rt = plan(exported);
ok(rt.headerErrors.length === 0, `round trip header ok ${rt.headerErrors}`);
ok(rt.summary.unchanged === products.length && rt.summary.error === 0 && rt.ops.length === 0, `round trip unchanged: ${JSON.stringify(rt.summary)} ${JSON.stringify(rt.rows.find((r) => r.kind !== 'unchanged'))}`);

// Edit round trip: price, compare-at, stock, Arabic name
const table = parseCsv(exported);
const h = table[0];
const col = (c: string) => h.indexOf(c);
const edited = table.map((r) => [...r]);
edited[1][col('price_egp')] = '900';
edited[1][col('compare_at_price_egp')] = '1200';
edited[1][col('stock')] = '2';
edited[2][col('name_ar')] = 'اسم جديد';
const toText = (t: string[][]) => toCsv(t[0], t.slice(1).map((r) => Object.fromEntries(t[0].map((k, i) => [k, r[i] ?? '']))));
const ed = plan(toText(edited));
ok(ed.summary.update === 2 && ed.summary.error === 0 && ed.summary.stockChanges === 1, `edit summary ${JSON.stringify(ed.summary)}`);
const op1 = ed.ops.find((o) => o.id === products[0].id)!;
ok(op1.fields.price === 900 && op1.fields.old_price_egp === 1200 && op1.stock === 2 && Object.keys(op1.fields).length === 2, `price/compare/stock op ${JSON.stringify(op1)}`);
ok(ed.ops.find((o) => o.id === products[1].id)!.fields.name_ar === 'اسم جديد', 'Arabic name update');

// Validation errors are row-level and block the import
const bad = edited.map((r) => [...r]);
bad[1][col('compare_at_price_egp')] = '800'; // below price 900
bad[2][col('price_egp')] = '-5';
bad[3][col('stock')] = '1.5';
bad[4][col('category_slug')] = 'not-a-category';
bad[5][col('image_urls')] = 'https://evil.example.com/x.webp';
bad[6][col('specifications_json')] = '{bad json';
bad[7][col('sku')] = bad[8][col('sku')];
bad[9][col('id')] = '00000000-0000-4000-8000-000000000000';
bad[10][col('status')] = 'live';
bad[11][col('featured')] = 'maybe';
const bp = plan(toText(bad));
const errOn = (line: number, re: RegExp) => bp.rows.find((r) => r.line === line)?.errors.some((e) => re.test(e));
ok(errOn(2, /compare_at_price_egp must be greater/), 'compare-at must exceed price');
ok(errOn(3, /price_egp must be a positive/), 'negative price rejected');
ok(errOn(4, /stock must be a whole number/), 'fractional stock rejected');
ok(errOn(5, /Unknown category_slug/), 'unknown category');
ok(errOn(6, /uploaded store images/), 'external image URL rejected');
ok(errOn(7, /specifications_json/), 'bad JSON');
ok(errOn(8, /Duplicate SKU/) && errOn(9, /Duplicate SKU|already belongs/), 'duplicate SKU in file');
ok(errOn(10, /Product ID not found/), 'unknown id');
ok(errOn(11, /status must be/), 'bad status');
ok(errOn(12, /featured must be/), 'bad featured');
ok(bp.summary.error >= 10, 'errors counted');

// New products: matched by SKU only, never by name; created as drafts; repeated import is idempotent
const newRow = { ...Object.fromEntries(h.map((k) => [k, ''])), sku: 'NEW-SKU-1', name_en: products[0].name_en!, category_slug: 'kitchen-appliances', price_egp: '500', stock: '3', status: 'published' };
const np = plan(toCsv(h, [newRow]));
ok(np.summary.create === 1 && np.ops[0].op === 'insert', 'same name, new SKU -> create (no name matching)');
ok(np.rows[0].warnings.some((w) => /drafts/.test(w)), 'publish request on new row warns: drafts');
ok(!('is_active' in np.ops[0].fields), 'new rows never set is_active');
const existingBySku = { ...Object.fromEntries(h.map((k) => [k, ''])), sku: products[3].sku!, price_egp: String(products[3].price) };
const sp = plan(toCsv(['sku', 'price_egp'], [existingBySku]));
ok(sp.summary.unchanged === 1 && sp.rows[0].id === products[3].id, 'SKU matches existing product (no duplicate create)');
const tplPlan = plan(buildTemplateCsv());
ok(tplPlan.summary.create === 1 && tplPlan.summary.error === 0, `template row is valid ${JSON.stringify(tplPlan.rows[0]?.errors)}`);

// Partial columns: only provided columns change; missing columns are untouched
const partial = plan(toCsv(['id', 'stock'], [{ id: products[5].id, stock: '0' }]));
ok(partial.ops.length === 1 && Object.keys(partial.ops[0].fields).length === 0 && partial.ops[0].stock === 0, 'stock-only file');
ok(plan('id,image_urls\n' + products[5].id + ',\n').rows[0].errors.some((e) => /image_urls is empty/.test(e)), 'blank images cannot wipe gallery');
ok(plan('name\nfoo\n').headerErrors.length === 1, 'needs id or sku column');

// ---- Colors: parent_sku + color rows ----
const P = products[7];
const V_BLACK = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const V_RED = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const colored: DbProduct = { ...P, stock: 5, stock_count: 5, price: 900 };
const variants: DbVariant[] = [
  { id: V_BLACK, product_id: P.id, color: 'Black', variant_name: 'Black', color_ar: 'أسود', variant_name_ar: 'أسود', sku: 'CLR-BK', price: 900, stock: 2, images: [`${PREFIX}c/bk.webp`], image: null, sort_order: 0, updated_at: '2026-12-01T00:00:00Z' },
  { id: V_RED, product_id: P.id, color: 'Red', variant_name: 'Red', color_ar: 'أحمر', variant_name_ar: 'أحمر', sku: 'CLR-RD', price: 950, stock: 3, images: [], image: null, sort_order: 1, updated_at: '2026-12-01T00:00:00Z' },
];
const catalog = products.map((p) => (p.id === P.id ? colored : p));
const cplan = (csv: string) => planImport(csv, catalog, cats, { imagePrefix: PREFIX }, variants);
const colorCols = ['id', 'sku', 'parent_sku', 'color', 'color_ar', 'color_id', 'price_egp', 'stock', 'image_urls'];

const cexp = parseCsv(buildExportCsv([colored], variants));
const ch = cexp[0];
const cell = (row: string[], c: string) => row[ch.indexOf(c)];
ok(cexp.length === 4 && cell(cexp[2], 'parent_sku') === P.sku && cell(cexp[2], 'color') === 'Black' && cell(cexp[2], 'color_id') === V_BLACK && cell(cexp[3], 'price_egp') === '950', 'export lists each color under its product');
ok(cplan(buildExportCsv(catalog, variants)).summary.unchanged === catalog.length + 2, 'unchanged color export re-imports as no change');

let cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color_id: V_RED, color: 'Red', price_egp: '990', stock: '7' }]));
ok(cp.summary.update === 1 && cp.ops[0].op === 'color' && cp.ops[0].id === V_RED && cp.ops[0].fields.price === 990 && cp.ops[0].stock === 7, 'color price + stock update');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'red', stock: '4' }]));
ok(cp.ops[0]?.id === V_RED && cp.ops[0].stock === 4, 'color matched by name when color_id is empty (case-insensitive)');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Silver', color_ar: 'فضي', sku: 'CLR-SV', price_egp: '1000', stock: '1' }]));
ok(cp.summary.create === 1 && cp.ops[0].parent_id === P.id && cp.ops[0].fields.color === 'Silver' && cp.ops[0].fields.color_ar === 'فضي' && cp.ops[0].stock === 1, 'new color for an existing product');
const plainP = products[8];
cp = cplan(toCsv(colorCols, [{ parent_sku: plainP.sku!, color: 'White', stock: '2' }]));
ok(cp.rows[0].warnings.some((w) => /First color/.test(w)), 'first color warns that product stock/price will come from colors');
cp = cplan(toCsv(['sku', 'stock'], [{ sku: P.sku!, stock: '9' }]));
ok(cp.rows[0].errors.some((e) => /sold in colors/.test(e)), 'product-level stock refused when sold in colors');
cp = cplan(toCsv(['sku', 'price_egp'], [{ sku: P.sku!, price_egp: '800' }]));
ok(cp.rows[0].errors.some((e) => /sold in colors/.test(e)), 'product-level price refused when sold in colors');
cp = cplan(toCsv([...colorCols], [{ sku: plainP.sku!, stock: '20' }, { parent_sku: plainP.sku!, color: 'White', stock: '1' }]));
ok(cp.rows[0].errors.some((e) => /sold in colors/.test(e)), 'stock refused on a product getting its first colors in the same file');

// A new product and its colors in one file, color rows first: the product is created before its colors.
const newCsv = toCsv(['sku', 'name_en', 'category_slug', 'price_egp', 'parent_sku', 'color', 'stock'], [
  { parent_sku: 'NEW-KETTLE', color: 'Black', sku: 'NEW-KETTLE-BK', price_egp: '1200', stock: '3' },
  { sku: 'NEW-KETTLE', name_en: 'New kettle', category_slug: 'kitchen-appliances', price_egp: '1200' },
  { parent_sku: 'NEW-KETTLE', color: 'Red', sku: 'NEW-KETTLE-RD', stock: '2' },
]);
cp = cplan(newCsv);
ok(cp.summary.error === 0 && cp.ops.length === 3 && cp.ops[0].op === 'insert' && cp.ops[1].op === 'color' && cp.ops[1].parent_sku === 'NEW-KETTLE' && cp.ops[2].stock === 2, `new product + colors ${JSON.stringify(cp.rows.flatMap((r) => r.errors))}`);
ok(cp.rows.map((r) => r.line).join() === '2,3,4', 'preview rows stay in file order');

cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Blue' }, { parent_sku: P.sku!, color: 'blue' }]));
ok(cp.rows[1].errors.some((e) => /more than once/.test(e)), 'duplicate color in file');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color_id: V_RED, color: 'Black' }]));
ok(cp.rows[0].errors.some((e) => /already has a color named/.test(e)), 'renaming a color onto another color refused');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Green', sku: products[2].sku! }]));
ok(cp.rows[0].errors.some((e) => /another product's SKU/.test(e)), 'color SKU may not be another product\'s SKU');

// After a merge the surviving product's own color keeps the product's SKU: export -> re-import must still work.
const mergedVariants = variants.map((v) => (v.id === V_BLACK ? { ...v, sku: P.sku } : v));
const mergedPlan = (csv: string) => planImport(csv, catalog, cats, { imagePrefix: PREFIX }, mergedVariants);
const mergedCsv = buildExportCsv(catalog, mergedVariants);
cp = mergedPlan(mergedCsv);
ok(cp.summary.error === 0 && cp.summary.unchanged === catalog.length + 2, `merged product (color shares the product SKU) re-imports unchanged ${JSON.stringify(cp.rows.flatMap((r) => r.errors))}`);
const mergedRows = parseCsv(mergedCsv);
const bkRow = mergedRows.findIndex((r, i) => i > 0 && cell(r, 'color_id') === V_BLACK);
mergedRows[bkRow][mergedRows[0].indexOf('stock')] = '7';
cp = mergedPlan(mergedRows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n'));
ok(cp.summary.error === 0 && cp.ops.length === 1 && cp.ops[0].op === 'color' && cp.ops[0].stock === 7, 'stock of that color can be changed by CSV');
cp = mergedPlan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Green', sku: P.sku! }, { parent_sku: P.sku!, color: 'Blue', sku: P.sku! }]));
ok(cp.rows[1].errors.some((e) => /Duplicate SKU/.test(e)), 'two color rows with the same SKU are still refused');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Green', sku: 'CLR-BK' }]));
ok(cp.rows[0].errors.some((e) => /another color/.test(e)), 'color SKU may not belong to another color');
cp = cplan(toCsv(colorCols, [{ parent_sku: 'NOPE-123', color: 'Green' }]));
ok(cp.rows[0].errors.some((e) => /not an existing product/.test(e)), 'unknown parent');
cp = cplan(toCsv(colorCols, [{ parent_sku: plainP.sku!, color_id: V_BLACK, color: 'Black' }]));
ok(cp.rows[0].errors.some((e) => /belongs to another product/.test(e)), 'color_id of another product refused');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: '' , stock: '1' }]));
ok(cp.rows[0].errors.some((e) => /color is required/.test(e)), 'color name required');
cp = cplan(toCsv(colorCols, [{ parent_sku: P.sku!, color: 'Green', image_urls: 'https://evil.example/x.webp' }]));
ok(cp.rows[0].errors.some((e) => /store images/.test(e)), 'color images must be store images');

// ---- A color's own previous price (compare_at_price_egp on a color row) ----
const wasVariants = variants.map((v) => (v.id === V_RED ? { ...v, old_price_egp: 1050 } : v));
const wasPlan = (csv: string) => planImport(csv, catalog, cats, { imagePrefix: PREFIX }, wasVariants);
const wasExp = parseCsv(buildExportCsv([colored], wasVariants));
ok(cell(wasExp[3], 'compare_at_price_egp') === '1050' && cell(wasExp[2], 'compare_at_price_egp') === '', 'export writes each color\'s previous price');
cp = wasPlan(buildExportCsv(catalog, wasVariants));
ok(cp.summary.error === 0 && cp.summary.unchanged === catalog.length + 2, 'color previous prices re-import unchanged');
const wasCols = [...colorCols, 'compare_at_price_egp'];
cp = wasPlan(toCsv(wasCols, [{ parent_sku: P.sku!, color_id: V_BLACK, color: 'Black', compare_at_price_egp: '1000' }]));
ok(cp.summary.error === 0 && cp.ops[0]?.fields.old_price_egp === 1000, 'set a color previous price');
cp = wasPlan(toCsv(wasCols, [{ parent_sku: P.sku!, color_id: V_RED, color: 'Red', compare_at_price_egp: '' }]));
ok(cp.summary.error === 0 && cp.ops[0]?.fields.old_price_egp === null, 'empty clears a color previous price');
cp = wasPlan(toCsv(wasCols, [{ parent_sku: P.sku!, color_id: V_BLACK, color: 'Black', compare_at_price_egp: '900' }]));
ok(cp.rows[0].errors.some((e) => /greater than this color's selling price/.test(e)), 'color previous price must be above that color\'s price');
cp = wasPlan(toCsv(wasCols, [{ parent_sku: P.sku!, color_id: V_RED, color: 'Red', price_egp: '1100', compare_at_price_egp: '1050' }]));
ok(cp.rows[0].errors.some((e) => /greater than this color's selling price/.test(e)), 'checked against the new color price in the same row');
cp = wasPlan(toCsv(['sku', 'compare_at_price_egp'], [{ sku: P.sku!, compare_at_price_egp: '2000' }]));
ok(cp.rows[0].errors.some((e) => /set compare_at_price_egp on each color row/.test(e)), 'product-level previous price refused on a product sold in colors');

console.log(`catalog import: ${checks} checks passed`);
