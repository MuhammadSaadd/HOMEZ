// Every admin/upload API route must refuse requests that carry no (or a forged) staff session, for every HTTP method.
//   BASE=http://localhost:3111 node tests/live/verify-admin-unauth.mjs
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE;
if (!BASE) { console.error('Set BASE'); process.exit(2); }
const root = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'api');
const routes = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'route.ts') routes.push(p);
  }
})(root);
const toUrl = (f) => '/api/' + path.relative(root, path.dirname(f)).split(path.sep).join('/').replace(/\[[^\]]+\]/g, '00000000-0000-0000-0000-000000000000');
const adminRoutes = routes.filter((f) => /[\/]api[\/](admin|admin-product-image-upload|admin-session)/.test(f) || /admin/.test(f));
const PUBLIC_OK = /\/api\/admin-(login|logout)$/;
let pass = 0, fail = 0;
for (const f of adminRoutes) {
  const url = toUrl(f);
  const methods = (fs.readFileSync(f, 'utf8').match(/export async function (GET|POST|PUT|PATCH|DELETE)/g) || []).map((m) => m.split(' ').pop());
  for (const method of methods) {
    for (const headers of [{}, { cookie: 'imzone_admin_session=forged.value.here', 'x-imzone-csrf': 'forged' }]) {
      const r = await fetch(BASE + url, { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'GET' ? undefined : '{}' });
      const bad = r.status < 400 && !PUBLIC_OK.test(url);
      bad ? fail++ : pass++;
      if (bad || process.env.VERBOSE) console.log(bad ? 'FAIL' : 'ok  ', method, url, r.status);
    }
  }
}
console.log(`${adminRoutes.length} admin routes probed: ${pass} refused, ${fail} accepted without a session`);
process.exit(fail ? 1 : 0);
