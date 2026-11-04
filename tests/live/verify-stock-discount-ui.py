"""Public stock states and compare-at discounts on product pages, cards (Offers) and cart, EN + AR.

Browser responses from Supabase REST are rewritten in the test browser only (stock / old_price_egp), so no real
product ever shows a fabricated discount or stock level. Server-side checkout enforcement is covered by
verify-checkout-ui.py and the database tests.
    BASE=http://localhost:3112 python -I -X utf8 tests/live/verify-stock-discount-ui.py
"""
import json, os, re, sys, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE') or sys.exit('Set BASE')
env = {}
for line in open(os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'), encoding='utf8'):
    m = re.match(r'^([A-Z_]+)=(.*)$', line.strip())
    if m: env[m.group(1)] = m.group(2).strip('"\'')
key = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
rows = json.load(urllib.request.urlopen(urllib.request.Request(
    env['NEXT_PUBLIC_SUPABASE_URL'] + '/rest/v1/products?select=id,price,stock&is_active=eq.true&client_approved=eq.true&deleted_at=is.null&price=gt.500&order=id&limit=3',
    headers={'apikey': key, 'Authorization': 'Bearer ' + key})))
A, B, C = rows[0], rows[1], rows[2]   # A: 1 left + 20% off, B: sold out, C: in stock, no discount
OVERRIDES = {
    A['id']: {'stock': 1, 'stock_count': 1, 'in_stock': True, 'old_price_egp': round(float(A['price']) / 0.8, 2)},
    B['id']: {'stock': 0, 'stock_count': 0, 'in_stock': False},
    C['id']: {'stock': 7, 'stock_count': 7, 'in_stock': True, 'old_price_egp': None},
}

passed = failed = 0
state = {'offers': False}
def check(cond, msg):
    global passed, failed
    passed += bool(cond); failed += (not cond)
    print(('PASS ' if cond else 'FAIL ') + msg)

def rewrite(route):
    try:
        _rewrite(route)
    except Exception as e:
        print('route error', e)
        route.continue_()

def _rewrite(route):
    resp = route.fetch()
    try:
        data = resp.json()
    except Exception:
        return route.fulfill(response=resp)
    def fix(r):
        if isinstance(r, dict) and r.get('id') in OVERRIDES:
            r.update(OVERRIDES[r['id']])
        return r
    if isinstance(data, list):
        data = [fix(r) for r in data]
        if state['offers']:
            have = {r.get('id') for r in data if isinstance(r, dict)}
            if A['id'] not in have:
                url = re.sub(r'old_price_egp=not\.is\.null', f"id=eq.{A['id']}", route.request.url)
                full = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'apikey': key, 'Authorization': 'Bearer ' + key})))
                if isinstance(full, list):
                    data += [fix(r) for r in full]
    elif isinstance(data, dict):
        data = fix(data)
    route.fulfill(response=resp, body=json.dumps(data), headers={**resp.headers, 'content-type': 'application/json'})

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ('en', 'ar'):
        ar = lang == 'ar'
        ctx = b.new_context(viewport={'width': 390, 'height': 860}, is_mobile=True, has_touch=True)
        ctx.add_init_script(f"localStorage.setItem('language','{lang}')")
        ctx.route('**/rest/v1/products**', rewrite)
        pg = ctx.new_page()
        t = f'[{lang}]'
        price_a = float(A['price'])
        # Last one + discount
        pg.goto(f"{BASE}/products/{A['id']}", wait_until='networkidle')
        body = pg.inner_text('body')
        check(('Only 1 left in stock' if not ar else 'متبقي قطعة واحدة فقط') in body, f'{t} stock 1 -> exact low-stock wording')
        check(('20% OFF' if not ar else 'خصم 20%') in body, f'{t} compare-at -> 20% discount badge')
        strike = pg.locator('.line-through').first
        check(strike.count() == 1 and strike.is_visible(), f'{t} compare-at shown crossed out')
        add = pg.locator('div.fixed button:has-text("Add to cart"), div.fixed button:has-text("أضف")').first
        check(add.count() == 1 and add.is_enabled(), f'{t} stock 1 -> purchasable')
        # Sold out
        pg.goto(f"{BASE}/products/{B['id']}", wait_until='networkidle')
        body = pg.inner_text('body')
        check(('Sold Out' if not ar else 'نفدت الكمية') in body, f'{t} stock 0 -> "Sold Out" wording')
        check(pg.locator('div.fixed button:has-text("Add to cart"), div.fixed button:has-text("أضف")').count() == 0, f'{t} stock 0 -> no add-to-cart')
        check(pg.locator('button[disabled]:has-text("Sold Out"), button[disabled]:has-text("نفدت الكمية")').count() >= 1, f'{t} stock 0 -> disabled sold-out button')
        # Normal stock, no discount
        pg.goto(f"{BASE}/products/{C['id']}", wait_until='networkidle')
        body = pg.locator('h1').locator('xpath=..').inner_text()  # product info column only (not related cards)
        check(('In Stock' if not ar else 'متوفر') in body and 'OFF' not in body and 'خصم' not in body, f'{t} stock 7, no compare-at -> "In Stock", no badge')
        check(('Only 1 left' not in body) and ('Sold Out' not in body), f'{t} no false urgency')
        # Offers page cards: genuine discount listed with badge + strike-through
        state['offers'] = True
        pg.goto(f"{BASE}/offers", wait_until='networkidle')
        state['offers'] = False
        card = pg.locator('article', has=pg.locator(f'a[href="/products/{A["id"]}"]')).first
        check(card.count() == 1, f'{t} offers page lists the discounted product')
        if card.count():
            ct = card.inner_text()
            check(('20% OFF' if not ar else 'خصم 20%') in ct and card.locator('.line-through').count() == 1, f'{t} offer card shows badge and crossed-out price')
            check(('Only 1 left in stock' if not ar else 'متبقي قطعة واحدة فقط') in ct, f'{t} offer card shows last-one wording')
            # Cart charges the selling price only
            card.locator('button:has-text("Add to cart"), button:has-text("أضف")').first.click()
            pg.goto(f'{BASE}/cart', wait_until='networkidle')
            cart = pg.inner_text('main') if pg.locator('main').count() else pg.inner_text('body')
            sell = f"{int(price_a):,}"
            comp = f"{int(round(price_a / 0.8)):,}"
            check(sell in cart and comp not in cart, f'{t} cart uses selling price {sell}, not compare-at {comp}')
        ctx.close()
    b.close()
print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
