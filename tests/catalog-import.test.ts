// CSV export/import planning: parsing, formula-injection guard, validation, matching rules and round trip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildExportCsv, buildTemplateCsv, CSV_COLUMNS, guardCell, parseCsv, parseMoney, planImport, toCsv, type DbProduct } from '../src/lib/catalogImport';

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

console.log(`catalog import: ${checks} checks passed`);
