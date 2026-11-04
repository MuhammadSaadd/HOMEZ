// Live test for CSV import/export, banners and low-stock: role restrictions, CSRF, audited stock, transactional apply.
// The database allows one active owner and one active moderator, so this signs the existing staff accounts in with
// sessions minted from the LOCAL server's ADMIN_SESSION_SECRET (never against production). Creates TEST products
// (soft-deleted afterwards) and a disabled TEST banner (deleted); never prints secrets.
//   BASE=http://localhost:3111 npx tsx --env-file=.env.local tests/live/live-owner-tools.mjs
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import * as adminAuth from '../../src/lib/adminAuth';

const getAdminSessionToken = adminAuth.getAdminSessionToken ?? adminAuth.default.getAdminSessionToken;

if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(process.env.BASE || 'http://localhost')) {
  console.error('Run against a local production server only.');
  process.exit(2);
}

const BASE = process.env.BASE || 'http://localhost:3111';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', m); };
const tag = randomBytes(4).toString('hex');
const staffOf = async (role) => {
  const { data, error } = await sb.from('staff_profiles').select('user_id').eq('role', role).eq('is_active', true).single();
  if (error) throw new Error(`no active ${role}`);
  return { id: data.user_id };
};
const login = async (u) => `imzone_admin_session=${getAdminSessionToken(u.id, 900)}`;
const csrf = async (cookie) => (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { cookie } })).json()).token;
const call = async (cookie, method, path, body, { noCsrf = false, form } = {}) => {
  const h = { cookie };
  if (method !== 'GET' && !noCsrf) h['x-imzone-csrf'] = await csrf(cookie);
  if (body !== undefined) h['content-type'] = 'application/json';
  const r = await fetch(`${BASE}${path}`, { method, headers: h, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* csv */ }
  return { status: r.status, text, json };
};

const owner = await staffOf('owner'), mod = await staffOf('employee');
const testIds = [];
const uploaded = [];
const startedAt = new Date().toISOString();
try {
  const { data: p, error: pe } = await sb.from('products').insert({ sku: `TEST-CSV-${tag}`.toUpperCase(), name_en: 'TEST CSV PRODUCT', price: 100, stock: 4, stock_count: 4, in_stock: true, is_active: false, client_approved: false, category_slug: 'kitchen-appliances', category_parent: 'Kitchen Appliances' }).select('id,sku').single();
  if (pe) throw pe;
  testIds.push(p.id);
  const o = await login(owner), m = await login(mod);
  ok(o && m, 'owner and moderator signed in');

  // Moderator restrictions
  ok((await call(m, 'POST', '/api/admin/catalog-io/export', {})).status === 403, 'moderator: export 403');
  ok((await call(m, 'POST', '/api/admin/catalog-io/preview', { csv: 'sku\nX' })).status === 403, 'moderator: import preview 403');
  ok((await call(m, 'POST', '/api/admin/catalog-io/apply', { csv: 'sku\nX', fingerprint: 'x', confirm: true })).status === 403, 'moderator: import apply 403');
  ok((await call(m, 'GET', '/api/admin/banners')).status === 403, 'moderator: list banners 403');
  ok((await call(m, 'POST', '/api/admin/banners', { desktop_image: 'x' })).status === 403, 'moderator: create banner 403');
  ok((await call(m, 'POST', '/api/admin/banners/upload')).status === 403, 'moderator: banner upload 403');
  ok((await call(m, 'GET', '/api/admin/catalog/low-stock')).status === 200, 'moderator: low-stock view 200');
  ok((await call('', 'POST', '/api/admin/catalog-io/export', {})).status === 401, 'anonymous: export 401');
  ok((await call(o, 'POST', '/api/admin/catalog-io/export', {}, { noCsrf: true })).status === 403, 'owner without CSRF token: 403');

  // Export
  const all = await call(o, 'POST', '/api/admin/catalog-io/export', {});
  ok(all.status === 200 && /^﻿?id,sku,/.test(all.text) && all.text.includes(p.sku), 'owner: export all (CSV incl. test product)');
  const raw = await fetch(`${BASE}/api/admin/catalog-io/export`, { method: 'POST', headers: { cookie: o, 'content-type': 'application/json', 'x-imzone-csrf': await csrf(o) }, body: '{}' });
  const bytes = new Uint8Array(await raw.arrayBuffer());
  ok(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, 'export starts with UTF-8 BOM (Excel)');
  ok(!/service_role|customer|phone|email|password/i.test(all.text.split('\n')[0]), 'export has no customer/secret columns');
  const sel = await call(o, 'POST', '/api/admin/catalog-io/export', { ids: [p.id] });
  const selLines = sel.text.trim().split(/\r\n/);
  ok(sel.status === 200 && selLines.length === 2 && selLines[1].startsWith(p.id), 'owner: export selected (1 row)');

  // Edit -> preview -> apply
  const header = selLines[0].replace(/^﻿/, '').split(',');
  const row = Object.fromEntries(header.map((h) => [h, '']));
  Object.assign(row, { id: p.id, sku: p.sku, price_egp: '130', compare_at_price_egp: '150', stock: '2', name_ar: 'منتج اختبار' });
  const newSku = `TEST-CSV-NEW-${tag}`.toUpperCase();
  const csv = ['id,sku,name_en,name_ar,category_slug,price_egp,compare_at_price_egp,stock,status',
    `${p.id},${p.sku},TEST CSV PRODUCT,منتج اختبار,kitchen-appliances,130,150,2,draft`,
    `,${newSku},TEST CSV NEW PRODUCT,,kitchen-appliances,200,,3,published`].join('\r\n');
  const pv = await call(o, 'POST', '/api/admin/catalog-io/preview', { csv, filename: 'live-test.csv' });
  ok(pv.status === 200 && pv.json.summary.update === 1 && pv.json.summary.create === 1 && pv.json.summary.error === 0 && pv.json.fingerprint, `preview: 1 update + 1 draft create (${JSON.stringify(pv.json?.summary)})`);
  ok((await call(o, 'POST', '/api/admin/catalog-io/apply', { csv, filename: 'live-test.csv', fingerprint: 'stale', confirm: true })).status === 409, 'apply with stale fingerprint: 409, nothing written');
  ok((await call(o, 'POST', '/api/admin/catalog-io/apply', { csv, filename: 'live-test.csv', fingerprint: pv.json.fingerprint })).status === 400, 'apply without explicit confirm: 400');
  const before = await sb.from('products').select('price').eq('id', p.id).single();
  ok(Number(before.data.price) === 100, 'nothing changed before confirmation');
  const ap = await call(o, 'POST', '/api/admin/catalog-io/apply', { csv, filename: 'live-test.csv', fingerprint: pv.json.fingerprint, confirm: true });
  ok(ap.status === 200 && ap.json.result.updated === 1 && ap.json.result.inserted === 1, `apply: ${JSON.stringify(ap.json)}`);
  const { data: after } = await sb.from('products').select('price,old_price_egp,old_price,stock,stock_count,name_ar,is_active').eq('id', p.id).single();
  ok(Number(after.price) === 130 && Number(after.old_price_egp) === 150 && Number(after.old_price) === 150 && after.stock === 2 && after.stock_count === 2 && after.name_ar === 'منتج اختبار', 'existing product updated (price, compare-at, stock, Arabic name)');
  const { data: created } = await sb.from('products').select('id,is_active,client_approved,stock').eq('sku', newSku).single();
  if (created) testIds.push(created.id);
  ok(created && created.is_active === false && created.client_approved === false && created.stock === 3, 'new product created as draft with stock 3');
  const { data: mv } = await sb.from('inventory_movements').select('delta,actor,reason').eq('product_id', p.id);
  ok(mv.length === 1 && mv[0].delta === -2 && mv[0].actor === owner.id && mv[0].reason === 'adjustment', 'stock change recorded as audited movement by owner');
  const { data: au } = await sb.from('admin_audit_log').select('action,detail').eq('actor', owner.id).eq('action', 'catalog.csv_import').eq('detail->>file', 'live-test.csv').gte('created_at', startedAt);
  ok(au.length === 1 && au[0].detail.updated === 1, 'import summary written to audit log');
  const again = await call(o, 'POST', '/api/admin/catalog-io/preview', { csv, filename: 'live-test.csv' });
  ok(again.json.summary.create === 0 && again.json.rows[0].kind === 'unchanged' && again.json.rows[1].id === created?.id, 'repeat import: matched by SKU, no duplicate created');
  const bad = await call(o, 'POST', '/api/admin/catalog-io/preview', { csv: `id,price_egp,compare_at_price_egp\n${p.id},130,120`, filename: 'bad.csv' });
  ok(bad.json.summary.error === 1 && bad.json.fingerprint === null, 'invalid compare-at blocks import (no fingerprint)');
  const big = await call(o, 'POST', '/api/admin/catalog-io/preview', { csv: 'sku\n' + 'x'.repeat(2.1 * 1024 * 1024) });
  ok(big.status === 400 || big.status === 413, 'oversized CSV rejected');

  // Low stock reflects live DB values for published products (test product is a draft, so not listed)
  const ls = await call(o, 'GET', '/api/admin/catalog/low-stock');
  ok(ls.status === 200 && Array.isArray(ls.json.items) && !ls.json.items.some((i) => i.id === p.id), 'low-stock: published products only, live counts');

  // Banners
  ok((await call(o, 'POST', '/api/admin/banners', { desktop_image: 'https://evil.example.com/a.webp' })).status === 400, 'banner: foreign image rejected');
  const png = await sharp({ create: { width: 1600, height: 600, channels: 3, background: '#243F42' } }).png().toBuffer();
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), 'test.png');
  fd.append('kind', 'desktop');
  const up = await call(o, 'POST', '/api/admin/banners/upload', undefined, { form: fd });
  ok(up.status === 200 && /\/product-media\/banners\/.+-desktop\.webp$/.test(up.json.url), 'banner: upload re-encoded to WebP in banners/');
  if (up.json?.url) uploaded.push(up.json.url.split('/product-media/')[1]);
  const svg = new FormData();
  svg.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: 'image/png' }), 'x.png');
  ok((await call(o, 'POST', '/api/admin/banners/upload', undefined, { form: svg })).status === 400, 'banner: disguised SVG rejected');
  ok((await call(o, 'POST', '/api/admin/banners', { desktop_image: up.json.url, cta_href: 'javascript:alert(1)' })).status === 400, 'banner: javascript: link rejected');
  ok((await call(o, 'POST', '/api/admin/banners', { desktop_image: up.json.url, cta_href: 'https://evil.example.com' })).status === 400, 'banner: external link rejected');
  const cb = await call(o, 'POST', '/api/admin/banners', { desktop_image: up.json.url, title_en: 'TEST BANNER', title_ar: 'اختبار', cta_label_en: 'Shop', cta_href: '/offers', is_active: false });
  ok(cb.status === 200 && cb.json.banner.is_active === false, 'banner: created (disabled, not public)');
  const id = cb.json?.banner?.id;
  const anonRead = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/homepage_banners?select=id&id=eq.${id}`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY } }).then((r) => r.json());
  ok(Array.isArray(anonRead) && anonRead.length === 0, 'RLS: disabled banner not readable publicly');
  ok((await call(o, 'PATCH', `/api/admin/banners/${id}`, { sort_order: 5, ends_at: '2020-01-01T00:00:00Z', starts_at: '2021-01-01T00:00:00Z' })).status === 400, 'banner: end before start rejected');
  ok((await call(o, 'PATCH', `/api/admin/banners/${id}`, { sort_order: 7 })).status === 200, 'banner: reorder');
  ok((await call(o, 'DELETE', `/api/admin/banners/${id}`)).status === 200, 'banner: delete');
} finally {
  for (const pid of testIds) await sb.from('products').update({ deleted_at: new Date().toISOString(), is_active: false }).eq('id', pid);
  if (uploaded.length) await sb.storage.from('product-media').remove(uploaded);
}
console.log(`\n${pass} passed, ${fail} failed (test products soft-deleted, test banner deleted)`);
process.exit(fail ? 1 : 0);
