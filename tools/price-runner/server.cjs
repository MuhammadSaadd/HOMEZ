#!/usr/bin/env node
/*
 * homeX manual price runner (owner's PC only).
 * - Listens on 127.0.0.1 only, on a random free port, and requires a random per-session token on every API call.
 * - Uses the Supabase service key from D:\Website\.env.local on the server side only; the browser never sees it.
 * - Writes a price only when the product still has no price (or the exact price the screen showed), so a second
 *   save or a concurrent edit can never overwrite a price silently. Every write is audit-logged.
 * - DRY RUN (default when started with --dry-run): validates and records progress but writes nothing.
 * Never changes stock, never creates or deletes products.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const req = require('node:module').createRequire(path.join(ROOT, 'package.json'));
const { createClient } = req('@supabase/supabase-js');
req('@next/env').loadEnvConfig(ROOT);

const DRY = process.argv.includes('--dry-run');
const DATA_DIR = process.env.HOMEX_RUNNER_DIR || 'D:/homeX_Price_Runner_Data';
fs.mkdirSync(DATA_DIR, { recursive: true });
const PROGRESS = path.join(DATA_DIR, `progress${DRY ? '-dry' : ''}.json`); // a rehearsal never marks the live queue
const LOG = path.join(DATA_DIR, `price-log${DRY ? '-dry' : ''}.csv`);
const TOKEN = crypto.randomBytes(24).toString('hex');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const readProgress = () => { try { return JSON.parse(fs.readFileSync(PROGRESS, 'utf8')); } catch { return { saved: {}, skipped: [], lastId: null }; } };
const writeProgress = (p) => { const tmp = PROGRESS + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(p, null, 1)); fs.renameSync(tmp, PROGRESS); };
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
if (!fs.existsSync(LOG)) fs.writeFileSync(LOG, 'time,sku,product_id,old_price,new_price,mode\n');

let ownerId = null;
async function owner() {
  if (ownerId) return ownerId;
  const { data } = await db.from('staff_profiles').select('user_id').eq('role', 'owner').eq('is_active', true).single();
  ownerId = data.user_id;
  return ownerId;
}

const FIELDS = 'id,sku,brand,model,name_en,name_ar,price,needs_price,price_strategy,stock_count,image,images,category_parent,subcategory,source_workbook,source_row,is_active,client_approved,updated_at';
async function missingPriceProducts() {
  const { data, error } = await db.from('products').select(FIELDS).is('deleted_at', null).order('brand').order('model').limit(2000);
  if (error) throw new Error(error.message);
  return data
    .filter((p) => !(Number(p.price) > 0) || p.needs_price || ['pending', 'contact', 'inquiry'].includes(String(p.price_strategy ?? '')))
    .map((p) => ({ ...p, published: Boolean(p.is_active && p.client_approved), image: p.image || (Array.isArray(p.images) ? p.images[0] : null) || null }));
}

/** Validates a price typed by the owner: positive, finite, at most 2 decimals, below a sanity ceiling. */
function parsePrice(v) {
  const s = String(v ?? '').trim().replace(/,/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n <= 5_000_000 ? n : null;
}

async function savePrice({ id, price, expected }) {
  const n = parsePrice(price);
  if (!n) return { ok: false, error: 'Enter a positive EGP amount (e.g. 2450 or 2450.50).' };
  const { data: p, error } = await db.from('products').select('id,sku,price,needs_price,price_strategy,deleted_at').eq('id', id).maybeSingle();
  if (error || !p || p.deleted_at) return { ok: false, error: 'Product not found.' };
  const cur = Number(p.price) > 0 ? Number(p.price) : null;
  const exp = expected === null || expected === undefined || expected === '' ? null : Number(expected);
  if (cur !== exp) return { ok: false, conflict: true, error: `Price changed elsewhere (now ${cur ?? 'none'}). Reload before saving.` };
  if (cur === n && !p.needs_price && p.price_strategy === 'fixed') return { ok: true, unchanged: true };
  const progress = readProgress();
  if (DRY) {
    fs.appendFileSync(LOG, [new Date().toISOString(), p.sku, p.id, cur ?? '', n, 'dry-run'].map(csvCell).join(',') + '\n');
    progress.saved[id] = { price: n, dry: true, at: new Date().toISOString() };
    progress.lastId = id; writeProgress(progress);
    return { ok: true, dry: true };
  }
  let q = db.from('products').update({ price: n, price_strategy: 'fixed', needs_price: false }).eq('id', id);
  q = cur === null ? q.or('price.is.null,price.lte.0') : q.eq('price', cur);
  const { data: upd, error: e1 } = await q.select('id');
  if (e1) return { ok: false, error: 'Could not save: ' + e1.message };
  if (!upd || !upd.length) return { ok: false, conflict: true, error: 'Price changed elsewhere. Reload before saving.' };
  await db.from('admin_audit_log').insert({ actor: await owner(), action: 'price.manual_runner', record_table: 'products', record_id: id,
    detail: { sku: p.sku, from: cur, to: n, tool: 'homeX price runner' } });
  fs.appendFileSync(LOG, [new Date().toISOString(), p.sku, p.id, cur ?? '', n, 'live'].map(csvCell).join(',') + '\n');
  progress.saved[id] = { price: n, at: new Date().toISOString() };
  progress.skipped = progress.skipped.filter((x) => x !== id);
  progress.lastId = id; writeProgress(progress);
  return { ok: true };
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'self'; img-src https: data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'" });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
const readBody = (r) => new Promise((ok, bad) => { let b = ''; r.on('data', (c) => { b += c; if (b.length > 2e6) { bad(new Error('too large')); r.destroy(); } }); r.on('end', () => ok(b)); });

let PORT = 0;
const server = http.createServer(async (rq, rs) => {
  try {
    const url = new URL(rq.url, 'http://127.0.0.1');
    if (rq.headers.host !== `127.0.0.1:${PORT}`) return send(rs, 421, { error: 'Wrong host' }); // blocks DNS-rebinding
    if (url.pathname === '/') return send(rs, 200, fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('__DRY__', DRY ? '1' : '0'), 'text/html; charset=utf-8');
    if (rq.headers['x-runner-token'] !== TOKEN) return send(rs, 401, { error: 'Unauthorized' });
    if (rq.method !== 'GET' && rq.headers.origin && rq.headers.origin !== `http://127.0.0.1:${PORT}`) return send(rs, 403, { error: 'Bad origin' });
    if (url.pathname === '/api/products' && rq.method === 'GET') return send(rs, 200, { dry: DRY, products: await missingPriceProducts(), progress: readProgress() });
    if (url.pathname === '/api/price' && rq.method === 'POST') return send(rs, 200, await savePrice(JSON.parse(await readBody(rq))));
    if (url.pathname === '/api/skip' && rq.method === 'POST') {
      const { id } = JSON.parse(await readBody(rq)); const p = readProgress();
      if (!p.skipped.includes(id)) p.skipped.push(id); p.lastId = id; writeProgress(p); return send(rs, 200, { ok: true });
    }
    if (url.pathname === '/api/export.csv' && rq.method === 'GET') {
      const rows = await missingPriceProducts();
      const csv = ['sku,brand,model,name_en,published,stock,price'].concat(rows.map((p) => [p.sku, p.brand, p.model, p.name_en, p.published ? 'yes' : 'no', p.stock_count ?? '', ''].map(csvCell).join(','))).join('\n');
      return send(rs, 200, csv, 'text/csv; charset=utf-8');
    }
    if (url.pathname === '/api/import' && rq.method === 'POST') {
      // CSV with columns sku,price. Returns a review list; apply=true writes each row through the same checks.
      const { csv, apply } = JSON.parse(await readBody(rq));
      const lines = String(csv || '').split(/\r?\n/).filter(Boolean);
      const head = lines.shift()?.toLowerCase().split(',').map((s) => s.replace(/"/g, '').trim()) || [];
      const si = head.indexOf('sku'), pi = head.indexOf('price');
      if (si < 0 || pi < 0) return send(rs, 400, { error: 'CSV needs "sku" and "price" columns.' });
      const products = await missingPriceProducts(); const bySku = new Map(products.map((p) => [p.sku, p]));
      const out = [];
      for (const line of lines) {
        const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim());
        const sku = cells[si], price = cells[pi];
        if (!price) continue;
        const p = bySku.get(sku);
        if (!p) { out.push({ sku, price, result: 'not a missing-price product' }); continue; }
        if (!parsePrice(price)) { out.push({ sku, price, result: 'invalid price' }); continue; }
        if (!apply) { out.push({ sku, price, result: 'ready' }); continue; }
        const r = await savePrice({ id: p.id, price, expected: Number(p.price) > 0 ? Number(p.price) : null });
        out.push({ sku, price, result: r.ok ? (r.dry ? 'dry-run ok' : 'saved') : r.error });
      }
      return send(rs, 200, { rows: out });
    }
    return send(rs, 404, { error: 'Not found' });
  } catch (e) {
    return send(rs, 500, { error: e instanceof Error ? e.message : 'Error' });
  }
});

server.listen(0, '127.0.0.1', () => {
  PORT = server.address().port;
  const link = `http://127.0.0.1:${PORT}/#t=${TOKEN}`;
  console.log(`homeX price runner ${DRY ? '(DRY RUN - nothing is written)' : '(LIVE - prices are saved to the store)'}`);
  console.log(`Open: ${link}`);
  console.log(`Progress and log: ${DATA_DIR}`);
  console.log('Close this window to stop the runner.');
  if (!process.argv.includes('--no-open') && process.platform === 'win32') execFile('cmd', ['/c', 'start', '', link]);
});
