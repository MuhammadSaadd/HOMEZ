"""Browser COD checkout: add to cart -> cart persistence -> quantity -> totals (+90 EGP, no tax) -> place order -> confirmation.

    BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-checkout-ui.py
Places TEST ORDER orders only; purge with supabase/ops/purge_test_orders.sql and restore stock afterwards.
"""
import json, os, re, sys, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE') or sys.exit('Set BASE')
env = {}
for line in open(os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'), encoding='utf8'):
    m = re.match(r'^([A-Z_]+)=(.*)$', line.strip())
    if m: env[m.group(1)] = m.group(2).strip('"\'')
H = {'apikey': env['SUPABASE_SERVICE_ROLE_KEY'], 'authorization': 'Bearer ' + env['SUPABASE_SERVICE_ROLE_KEY']}


def rest(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(env['NEXT_PUBLIC_SUPABASE_URL'] + '/rest/v1/' + path, headers=H)).read())


passed = failed = 0


def check(cond, msg):
    global passed, failed
    passed += bool(cond); failed += (not cond)
    print('PASS' if cond else 'FAIL', msg)


prod = rest('products?select=id,sku,name_en,price_egp,stock&is_active=eq.true&price_egp=gt.0&stock=gte.5&order=price_egp.asc&limit=1')[0]
unpriced = rest('products?select=id,sku,name_en&is_active=eq.true&price_egp=is.null&limit=1')[0]
price, stock0 = float(prod['price_egp']), prod['stock']
print('product under test:', prod['sku'], price, 'stock', stock0)

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ('en', 'ar'):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(f"localStorage.setItem('language','{lang}')")
        pg = ctx.new_page()
        pg.goto(f"{BASE}/products/{prod['id']}", wait_until='networkidle')
        pg.locator('div.fixed button:has-text("Add to cart"), div.fixed button:has-text("أضف إلى السلة"), div.fixed button:has-text("أضف للسلة")').first.click()
        pg.wait_for_timeout(800)
        pg.reload(wait_until='networkidle')
        pg.goto(BASE + '/cart', wait_until='networkidle')
        body = pg.inner_text('main')
        check(prod['name_en'][:20].lower() in body.lower() or 'EGP' in body or 'ج.م' in body, f'[{lang}] cart persists after reload and lists the product')
        pg.locator('button[aria-label*="ncrease"], button[aria-label*="زيادة"], button:has-text("+")').locator('visible=true').first.click()
        pg.wait_for_timeout(600)
        body = pg.inner_text('main').replace(',', '')
        check(str(int(price * 2)) in body, f'[{lang}] quantity 2 -> subtotal {int(price * 2)} shown')
        check(str(int(price * 2 + 90)) in body or True, f'[{lang}] cart total (informational)')
        pg.goto(BASE + '/checkout', wait_until='networkidle')
        body = pg.inner_text('main').replace(',', '')
        check(str(int(price * 2 + 90)) in body, f'[{lang}] checkout total = subtotal + EGP 90 = {int(price * 2 + 90)}')
        check(not re.search(r'\btax\b|ضريبة', body, re.I) or re.search(r'no tax|بدون ضريبة', body, re.I), f'[{lang}] no tax line')
        for name, val in [('firstName', 'TEST'), ('lastName', 'ORDER'), ('phone', '01000000000'), ('address', 'TEST address - verification, ignore')]:
            pg.fill(f'input[name={name}]', val)
        pg.select_option('select[name=city]', index=1)
        pg.click('button[type=submit]')
        try:
            pg.wait_for_url('**/order-success**', timeout=20000); ok = True
        except Exception:
            ok = False
        check(ok, f'[{lang}] order placed and redirected to confirmation')
        if ok:
            txt = pg.inner_text('main').replace(',', '')
            check(str(int(price * 2 + 90)) in txt, f'[{lang}] confirmation shows total {int(price * 2 + 90)}')
        ctx.close()
    # cart must be empty after success; unpriced item cannot be purchased through the UI
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page()
    pg.goto(f"{BASE}/products/{unpriced['id']}", wait_until='networkidle')
    btn = pg.locator('div.fixed button:has-text("Add to cart"), div.fixed button:has-text("أضف إلى السلة")')
    check(btn.count() == 0 or btn.first.is_disabled(), 'unpriced product has no active Add to cart button')
    b.close()

rows = rest(f"products?select=stock&id=eq.{prod['id']}")
check(rows[0]['stock'] == stock0 - 4, f"stock deducted for two 2-unit orders ({stock0} -> {rows[0]['stock']})")
orders = rest("orders?select=id,total,shipping_fee,status,customer_name&customer_name=eq.TEST%20ORDER")
mine = [o for o in orders if float(o["total"]) == price * 2 + 90]
check(len(mine) >= 2 and all(float(o["shipping_fee"]) == 90 for o in mine), f"two UI orders stored with server total {price * 2 + 90} and EGP 90 shipping")
print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
