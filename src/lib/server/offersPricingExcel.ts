import ExcelJS from 'exceljs';
import { MAX_EDITS, OFFER_TYPE_LABEL, parseOfferType, type ColorPriceRow, type PricingEdit, type PricingRow } from '@/lib/offersPricing';
import { UUID_RE } from '@/lib/adminSessionTokenShared';

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const SHEET = 'Prices & Offers';

/** Column layout. `edit` columns are unlocked and yellow; the rest are read-only (grey) and ignored on import. */
const COLS = [
  { key: 'id', header: 'Product ID (do not edit)', width: 38, edit: false },
  { key: 'sku', header: 'SKU', width: 22, edit: false },
  { key: 'brand', header: 'Brand', width: 12, edit: false },
  { key: 'model', header: 'Model', width: 20, edit: false },
  { key: 'name', header: 'Product name', width: 40, edit: false },
  { key: 'published', header: 'Published', width: 10, edit: false },
  { key: 'shown', header: 'Shown to customers now', width: 20, edit: false },
  { key: 'price', header: 'homeX selling price (EGP)', width: 16, edit: true },
  { key: 'type', header: 'Offer type', width: 18, edit: true },
  { key: 'enabled', header: 'Offer enabled (Yes/No)', width: 14, edit: true },
  { key: 'market_price', header: 'Market reference price (EGP)', width: 16, edit: true },
  { key: 'retailer', header: 'External retailer', width: 16, edit: true },
  { key: 'url', header: 'Evidence URL', width: 45, edit: true },
  { key: 'observed_date', header: 'Observation date (YYYY-MM-DD)', width: 16, edit: true },
  { key: 'previous_price', header: 'Previous homeX price (EGP)', width: 16, edit: true },
  { key: 'discount_since', header: 'Previous price since (YYYY-MM-DD)', width: 16, edit: true },
  { key: 'discount_evidence', header: 'Previous price evidence', width: 30, edit: true },
  { key: 'savings', header: 'Customer saving (EGP)', width: 12, edit: false },
  { key: 'percent', header: 'Saving %', width: 9, edit: false },
  { key: 'version', header: 'Row version (do not edit)', width: 12, edit: false },
  // Added for products sold in colors. Optional on upload, so files exported before colors existed still work.
  { key: 'variant_id', header: 'Color ID (do not edit)', width: 38, edit: false },
  { key: 'color', header: 'Color', width: 16, edit: false },
] as const;
type ColKey = (typeof COLS)[number]['key'];
const colIndex = (k: ColKey) => COLS.findIndex((c) => c.key === k) + 1;
const OPTIONAL_COLS = new Set<ColKey>(['variant_id', 'color']);
/** Offer cells: on a product sold in colors they belong to each color row; the product row's are locked and blank. */
const OFFER_KEYS: ColKey[] = ['type', 'enabled', 'market_price', 'retailer', 'url', 'observed_date', 'previous_price', 'discount_since', 'discount_evidence'];

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('text' in v && typeof v.text === 'string') return v.text; // hyperlink
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue); // formula
    if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if ('hyperlink' in v && typeof v.hyperlink === 'string') return v.hyperlink;
    return '';
  }
  return String(v).trim();
}

export async function buildPricingWorkbook(rows: PricingRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'homeX Admin';
  wb.created = new Date();

  const info = wb.addWorksheet('Instructions');
  info.columns = [{ width: 110 }];
  [
    'homeX — Prices & Offers workbook',
    `Exported ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC · ${rows.length} products`,
    '',
    'Products sold in colors: the product row is followed by one row per color (with "Color ID" and "Color" filled in). Each color has its own selling price, market comparison and homeX discount: edit them on the color\'s row. The product row is a read-only summary (customers see "From" the cheapest color in stock).',
    '',
    'Edit only the YELLOW columns on the "Prices & Offers" sheet. Grey columns are read-only and ignored on upload.',
    'Rows are matched by Product ID (column A), never by row order or name. Do not edit Product ID, SKU, Model or Row version.',
    'BLANK cell = keep the current value. To delete a value write CLEAR (reference price → removes the market comparison; previous homeX price → removes the homeX discount).',
    'Offer type: "Market comparison" (a current price seen at an external Egyptian retailer, with URL + date), "homeX discount" (a documented previous homeX selling price, with date + evidence) or "None".',
    'Offer enabled: Yes / No. Only one offer is shown per product (or per color); enabling one type disables the other.',
    'Customers only see an offer when homeX is at least 5% cheaper. Never enter a retailer price as a previous homeX price.',
    'Stock, photos, product identity, publication and orders are never changed by this file.',
    'Upload the file in Admin → Offers & Pricing → Upload Excel. You will see every change and every error before anything is saved.',
    'If a product was changed in Admin after this export, its row is rejected; download a fresh copy for those rows.',
  ].forEach((t, i) => { const r = info.addRow([t]); if (i === 0) r.font = { bold: true, size: 14 }; r.alignment = { wrapText: true }; });

  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', xSplit: 4, ySplit: 1 }] });
  ws.columns = COLS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const lockedCells: { row: number; key: ColKey }[] = [];
  const offerCells = (o: PricingRow | ColorPriceRow) => ({
    shown: o.shown === 'NONE' ? (o.hidden_reason ? `None (${o.hidden_reason})` : 'None') : OFFER_TYPE_LABEL[o.shown],
    price: o.price ?? '', type: OFFER_TYPE_LABEL[o.type], enabled: o.enabled ? 'Yes' : 'No',
    market_price: o.market?.price ?? '', retailer: o.market?.retailer ?? '', url: o.market?.url ?? '', observed_date: o.market?.observed_date ?? '',
    previous_price: o.discount?.regular ?? '', discount_since: o.discount?.since ?? '', discount_evidence: o.discount?.evidence ?? '',
    savings: o.savings || '', percent: o.percent ? o.percent / 100 : '', version: o.version,
  });
  const summaryRows = new Set<number>();
  for (const r of rows) {
    const base = { id: r.id, sku: r.sku, brand: r.brand, model: r.model, name: r.name, published: r.published ? 'Yes' : 'No' };
    if (!r.colors?.length) { ws.addRow({ ...base, ...offerCells(r) }); continue; }
    // Summary row: what customers see on cards ("From" the cheapest color in stock). Nothing on it is editable.
    const productRow = ws.addRow({ ...base, shown: offerCells(r).shown, price: r.price ?? '', savings: r.savings || '', percent: r.percent ? r.percent / 100 : '', version: r.version });
    summaryRows.add(productRow.number);
    for (const key of ['price', ...OFFER_KEYS] as ColKey[]) lockedCells.push({ row: productRow.number, key });
    for (const c of r.colors) {
      ws.addRow({ ...base, sku: c.sku || r.sku, name: `${r.name} — ${c.color}`, ...offerCells(c), variant_id: c.variant_id, color: c.color });
    }
  }
  const header = ws.getRow(1);
  header.height = 42;
  COLS.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.font = { bold: true, color: { argb: c.edit ? 'FF182B2D' : 'FF555555' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.edit ? 'FFFFE08A' : 'FFD9D9D9' } };
    cell.alignment = { wrapText: true, vertical: 'middle' };
    const col = ws.getColumn(i + 1);
    if (c.edit) {
      col.eachCell({ includeEmpty: true }, (cell2, rowNo) => {
        if (rowNo === 1) return;
        cell2.protection = { locked: false };
        cell2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7D6' } };
      });
    } else {
      col.eachCell((cell2, rowNo) => { if (rowNo > 1) cell2.font = { color: { argb: 'FF666666' } }; });
    }
  });
  // Cells that do not apply to that row (the summary row of a product sold in colors).
  for (const { row, key } of lockedCells) {
    const cell = ws.getCell(row, colIndex(key));
    cell.protection = { locked: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E5E5' } };
    cell.font = { color: { argb: 'FF888888' } };
  }
  ws.getColumn(colIndex('percent')).numFmt = '0%';
  for (const k of ['observed_date', 'discount_since'] as const) ws.getColumn(colIndex(k)).numFmt = '@';
  const last = rows.length + 1;
  for (let r = 2; r <= last; r++) {
    if (summaryRows.has(r)) continue;
    ws.getCell(r, colIndex('type')).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Market comparison,homeX discount,None"'] };
    ws.getCell(r, colIndex('enabled')).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Yes,No"'] };
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLS.length } };
  // Protection without a password: prevents accidental edits of read-only columns (Review → Unprotect lifts it).
  await ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, autoFilter: true, sort: false, formatColumns: true });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export class ParseError extends Error {}

/** Reads the Admin workbook: rows matched by Product ID; blank = keep, CLEAR = clear. Throws ParseError for unusable files. */
export async function parsePricingWorkbook(buf: Buffer): Promise<{ edits: PricingEdit[]; rowErrors: { row: number; error: string }[] }> {
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new ParseError('This is not an .xlsx file (CSV is not accepted).');
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw new ParseError('Could not read the workbook.'); }
  const ws = wb.getWorksheet(SHEET);
  if (!ws) throw new ParseError(`Sheet "${SHEET}" not found — use the workbook downloaded from Admin.`);
  const head = COLS.map((_, i) => cellText(ws.getRow(1).getCell(i + 1).value));
  const hasColorCols = head[colIndex('variant_id') - 1] === 'Color ID (do not edit)';
  const missing = COLS.filter((c, i) => head[i] !== c.header && !(OPTIONAL_COLS.has(c.key) && !hasColorCols && !head[i])).map((c) => c.header);
  if (missing.length) throw new ParseError(`Columns were moved or renamed: ${missing.slice(0, 3).join(', ')}. Use a fresh export.`);
  if (ws.rowCount > MAX_EDITS + 1) throw new ParseError(`Too many rows (max ${MAX_EDITS}).`);

  const edits: PricingEdit[] = [];
  const rowErrors: { row: number; error: string }[] = [];
  const isClear = (s: string) => s.toUpperCase() === 'CLEAR';
  const numOrClear = (s: string): number | null | undefined => {
    if (!s) return undefined;
    if (isClear(s)) return null;
    const n = Number(s.replace(/[,\s]|EGP|ج\.?م/gi, ''));
    return Number.isFinite(n) ? n : NaN;
  };
  const textOrClear = (s: string) => (!s ? undefined : isClear(s) ? null : s);
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const g = (k: ColKey) => cellText(row.getCell(colIndex(k)).value);
    const id = g('id');
    if (!id && COLS.every((_, i) => !cellText(row.getCell(i + 1).value))) continue;
    if (!UUID_RE.test(id)) { rowErrors.push({ row: r, error: 'Missing or invalid Product ID.' }); continue; }
    const variantId = hasColorCols ? g('variant_id') : '';
    if (variantId && !UUID_RE.test(variantId)) { rowErrors.push({ row: r, error: 'Invalid Color ID (do not edit that column).' }); continue; }
    const typeText = g('type');
    const type = parseOfferType(typeText);
    if (typeText && !type) { rowErrors.push({ row: r, error: `Unknown offer type "${typeText}".` }); continue; }
    const en = g('enabled').toLowerCase();
    if (en && !['yes', 'no', 'y', 'n', 'true', 'false'].includes(en)) { rowErrors.push({ row: r, error: `Offer enabled must be Yes or No (got "${g('enabled')}").` }); continue; }
    const price = numOrClear(g('price'));
    const market = numOrClear(g('market_price'));
    const prev = numOrClear(g('previous_price'));
    if ([price, market, prev].some((v) => typeof v === 'number' && Number.isNaN(v))) { rowErrors.push({ row: r, error: 'A price cell is not a number.' }); continue; }
    edits.push({
      id, row: r, version: g('version'), sku: g('sku'), model: g('model'),
      ...(variantId ? { variant_id: variantId } : {}),
      price, type, enabled: en ? ['yes', 'y', 'true'].includes(en) : undefined,
      market_price: market, retailer: textOrClear(g('retailer')), url: textOrClear(g('url')), observed_date: textOrClear(g('observed_date')),
      previous_price: prev, discount_since: textOrClear(g('discount_since')), discount_evidence: textOrClear(g('discount_evidence')),
    });
  }
  return { edits, rowErrors };
}
