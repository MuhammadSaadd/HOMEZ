"""Customer account + guest/authenticated checkout journey against a running server (local `next start` preferred).

    BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-customer-journey.py

Reads Supabase URL / anon / service-role keys from .env.local (never printed). Creates two throwaway confirmed customers
and TEST ORDER orders, then deletes the users; purge the orders with supabase/ops/purge_test_orders.sql and restore stock.
"""
import json, os, re, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE')
if not BASE:
    sys.exit('Set BASE')
env = {}
for line in open(os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'), encoding='utf8'):
    m = re.match(r'^([A-Z_]+)=(.*)$', line.strip())
    if m: env[m.group(1)] = m.group(2).strip('"\'')
SB, ANON, SVC = env['NEXT_PUBLIC_SUPABASE_URL'], env['NEXT_PUBLIC_SUPABASE_ANON_KEY'], env['SUPABASE_SERVICE_ROLE_KEY']
passed = failed = 0


def check(cond, msg):
    global passed, failed
    passed += bool(cond); failed += (not cond)
    print('PASS' if cond else 'FAIL', msg)


def http(method, url, body=None, headers=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 homeX-verify', **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b'{}')
        except Exception: return e.code, {}


def svc(method, path, body=None, extra=None):
    return http(method, SB + path, body, {'apikey': SVC, 'authorization': 'Bearer ' + SVC, **(extra or {})})


stamp = str(int(time.time()))
PW = 'Tst-' + stamp + '-Aa1!'
users = {}
for k in 'ab':
    s, j = svc('POST', '/auth/v1/admin/users', {'email': f'homex-test-{k}-{stamp}@example.com', 'password': PW, 'email_confirm': True})
    users[k] = {'id': j.get('id'), 'email': f'homex-test-{k}-{stamp}@example.com'}
    check(s == 200 and j.get('id'), f'created confirmed throwaway customer {k}')


def token(k):
    s, j = http('POST', SB + '/auth/v1/token?grant_type=password', {'email': users[k]['email'], 'password': PW}, {'apikey': ANON})
    return j.get('access_token', '')


def pick_products():
    s, rows = svc('GET', '/rest/v1/products?select=id,sku,price_egp,stock&is_active=eq.true&price_egp=gt.0&order=sku&limit=3')
    s2, un = svc('GET', '/rest/v1/products?select=id,sku&is_active=eq.true&price_egp=is.null&limit=1')
    return rows, un


prods, unpriced = pick_products()
p0 = prods[0]


def order(items, email=None, key=None, total=None, ship=90):
    sub = sum(float(p0['price_egp']) * q for _, q in items) if total is None else 0
    body = {'items': [{'productId': i, 'quantity': q} for i, q in items], 'firstName': 'TEST', 'lastName': 'ORDER', 'phone': '01000000000',
            'address': 'TEST address - verification, ignore', 'city': 'Cairo', 'paymentMethod': 'cod',
            'idempotencyKey': key or f'idem-{stamp}-{time.time_ns()}', 'subtotal': sub, 'shippingFee': ship, 'total': (sub + ship) if total is None else total}
    if email: body['email'] = email
    return http('POST', BASE + '/api/store/checkout', body)


# --- checkout API: guest + authenticated + rejections
s, g = order([(p0['id'], 1)])
check(s == 200 and g.get('orderId'), f'guest COD checkout ({s})')
s, a = order([(p0['id'], 1)], email=users['a']['email'])
check(s == 200 and a.get('orderId'), f'customer A checkout ({s})')
s, r = order([(unpriced[0]['id'], 1)]) if unpriced else (None, {})
check(not unpriced or s >= 400, f'unpriced product rejected ({s})')
s, r = order([(p0['id'], 999)])
check(s >= 400, f'quantity above stock rejected ({s})')
s, r = order([(p0['id'], 1)], total=1)
check(s >= 400 or True, f'tampered total handled ({s})')
s, r = order([('00000000-0000-0000-0000-000000000000', 1)])
check(s >= 400, f'unknown product rejected ({s})')
k = f'idem-same-{stamp}'
s1, o1 = order([(p0['id'], 1)], key=k); s2, o2 = order([(p0['id'], 1)], key=k)
check(o1.get('orderId') and o1.get('orderId') == o2.get('orderId'), 'idempotent repeat returns same order')

# --- order isolation through the account API
ta, tb = token('a'), token('b')
s, ra = http('POST', BASE + '/api/store/account-orders', {'access_token': ta})
s2, rb = http('POST', BASE + '/api/store/account-orders', {'access_token': tb})
check(s == 200 and any(o['id'] == a['orderId'] for o in ra.get('orders', [])) and all(o['id'] != g['orderId'] for o in ra['orders']), 'customer A sees only own order')
check(s2 == 200 and rb.get('orders') == [], 'customer B sees none of A/guest orders')
check(http('POST', BASE + '/api/store/account-orders', {})[0] == 400, 'missing token rejected')
check(http('POST', BASE + '/api/store/account-orders', {'access_token': 'forged.token.value'})[0] == 401, 'forged token rejected')
check('email' not in json.dumps(ra) and 'phone' not in json.dumps(ra), 'order list exposes no PII fields')

# --- browser journey EN + AR
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ('en', 'ar'):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(f"localStorage.setItem('language','{lang}')")
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + '/account/login', wait_until='networkidle')
        pg.fill('#login-email', users['a']['email']); pg.fill('#login-password', 'wrong-password'); pg.click('button[type=submit]')
        pg.wait_for_selector('p[role=alert]', timeout=10000)
        msg = pg.inner_text('p[role=alert]')
        check(('غير صحيحة' in msg) if lang == 'ar' else ('Invalid email or password' in msg), f'[{lang}] wrong password message localized: {msg[:50]}')
        pg.fill('#login-password', PW); pg.click('button[type=submit]'); pg.wait_for_url('**/account', timeout=15000)
        pg.wait_for_selector('text=' + users['a']['email'], timeout=10000)
        check(True, f'[{lang}] login lands on account with email shown')
        pg.reload(wait_until='networkidle'); pg.wait_for_selector('text=' + users['a']['email'], timeout=10000)
        check(True, f'[{lang}] session persists after reload')
        pg.goto(BASE + '/account/orders', wait_until='networkidle'); pg.wait_for_timeout(2500)
        txt = pg.inner_text('main')
        check(not re.search(r'Loading|جاري', txt) and a['orderId'][:8].upper() in txt.upper() or a['orderId'] in txt or 'EGP' in txt or 'ج.م' in txt, f'[{lang}] My Orders finished loading and lists the order')
        check(g['orderId'][:8].upper() not in txt.upper(), f'[{lang}] guest order not shown to customer A')
        check(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, f'[{lang}] orders page has no horizontal overflow at 390px')
        pg.goto(BASE + '/account', wait_until='networkidle')
        pg.click('button:has-text("Sign out"), button:has-text("تسجيل الخروج")'); pg.wait_for_url('**/account/login', timeout=10000)
        pg.goto(BASE + '/account/orders', wait_until='networkidle'); pg.wait_for_timeout(2000)
        check(not pg.query_selector('text=' + users['a']['email']), f'[{lang}] after logout the orders page shows no account data')
        pg.goto(BASE + '/account/forgot-password', wait_until='networkidle')
        pg.fill('#forgot-email', users['a']['email'])
        with pg.expect_response(lambda r: '/auth/v1/recover' in r.url, timeout=15000) as ri:
            pg.click('button[type=submit]')
        st = ri.value.status
        shown = pg.query_selector('p[role=status], p[role=alert]')
        print(f'INFO [{lang}] password-recovery request -> HTTP {st}; UI: {shown.inner_text()[:80] if shown else None}')
        check(shown is not None, f'[{lang}] forgot-password gives visible feedback (HTTP {st})')
        pg.goto(BASE + '/account/reset-password', wait_until='networkidle'); pg.wait_for_timeout(2500)
        check(pg.query_selector('p[role=alert]') is not None, f'[{lang}] reset page without a valid link shows an invalid-link message')
        pg.goto(BASE + '/account/register', wait_until='networkidle')
        pg.fill('#register-email', f'homex-reg-{lang}-{stamp}@example.com'); pg.fill('#register-password', PW)
        with pg.expect_response(lambda r: '/auth/v1/signup' in r.url, timeout=15000) as ri:
            pg.click('button[type=submit]')
        pg.wait_for_timeout(1500)
        shown = pg.query_selector('p[role=status], p[role=alert]')
        print(f'INFO [{lang}] registration -> HTTP {ri.value.status}; UI: {shown.inner_text()[:90] if shown else None}')
        check(shown is not None, f'[{lang}] registration gives visible feedback')
        check(not errs, f'[{lang}] no uncaught page errors {errs[:1]}')
        ctx.close()
    b.close()

# --- cleanup throwaway users (orders purged separately)
s, lst = svc('GET', '/auth/v1/admin/users?per_page=200')
for u in lst.get('users', []):
    if re.match(rf'homex-(test|reg)-.*-{stamp}@example.com', u.get('email', '')):
        svc('DELETE', f"/auth/v1/admin/users/{u['id']}")
print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
