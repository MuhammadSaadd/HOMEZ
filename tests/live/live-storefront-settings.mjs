// Homepage settings API: owner can read/save, moderator and anonymous are refused, bad input is rejected,
// and the saved announcement reaches the storefront. Local only (mints a local admin session).
//   BASE=http://localhost:3142 npx tsx --env-file=.env.local tests/live/live-storefront-settings.mjs
import { createClient } from '@supabase/supabase-js';
import * as adminAuth from '../../src/lib/adminAuth.ts';

const getAdminSessionToken = adminAuth.getAdminSessionToken ?? adminAuth.default.getAdminSessionToken;
const BASE = process.env.BASE || '';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('Local BASE only'); process.exit(2); }
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const cookieFor = (id) => `imzone_admin_session=${getAdminSessionToken(id, 900)}`;
const csrf = async (cookie) => (await (await fetch(`${BASE}/api/admin/csrf`, { headers: { cookie } })).json()).token;
const call = async (cookie, method, body) => {
  const headers = { cookie: cookie ?? '', 'content-type': 'application/json' };
  if (cookie && method !== 'GET') headers['x-imzone-csrf'] = await csrf(cookie);
  const r = await fetch(`${BASE}/api/admin/storefront-settings`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

const { data: staff } = await sb.from('staff_profiles').select('user_id,role').eq('is_active', true);
const owner = staff.find((s) => s.role === 'owner');
const mod = staff.find((s) => s.role !== 'owner');
const { data: before } = await sb.from('store_settings').select('value').eq('key', 'homepage').maybeSingle();

ok((await call(null, 'GET')).status === 401, 'anonymous GET refused');
ok((await call(null, 'PUT', {})).status >= 401, 'anonymous PUT refused');
if (mod) {
  ok((await call(cookieFor(mod.user_id), 'GET')).status === 403, 'moderator GET refused');
  ok((await call(cookieFor(mod.user_id), 'PUT', {})).status === 403, 'moderator PUT refused');
}
const oc = cookieFor(owner.user_id);
const g = await call(oc, 'GET');
ok(g.status === 200 && g.json.settings && Array.isArray(g.json.products), 'owner GET returns settings + eligible products');
ok(g.json.products.every((p) => Number(p.price) > 0 && Number(p.stock_count) > 0), 'featured candidates are priced and in stock');
const s = g.json.settings;
ok((await call(oc, 'PUT', { ...s, announcement: { ...s.announcement, href: 'https://evil.example' } })).status === 400, 'external link rejected');
ok((await call(oc, 'PUT', { ...s, featured_ids: ['not-a-uuid'] })).status === 400, 'bad product id rejected');
ok((await call(oc, 'PUT', { ...s, featured_ids: ['00000000-0000-0000-0000-000000000000'] })).status === 400, 'unpublished product rejected');
const marker = `homeX — A smarter way home • Cash on delivery • Explore our collection`;
const put = await call(oc, 'PUT', { ...s, announcement: { ...s.announcement, enabled: true, text_en: marker } });
ok(put.status === 200, 'owner save accepted');
const { data: audit } = await sb.from('admin_audit_log').select('action').eq('action', 'storefront.homepage_settings').order('created_at', { ascending: false }).limit(1);
ok(audit?.length === 1, 'save is audit-logged');
await new Promise((r) => setTimeout(r, 1500));
const html = await (await fetch(`${BASE}/`)).text();
ok(html.includes('hx-ticker-track') && html.includes('A smarter way home'), 'announcement rendered on storefront');
console.log(`${pass} passed, ${fail} failed`, before ? '(settings row existed before)' : '(settings row created with defaults)');
process.exit(fail ? 1 : 0);
