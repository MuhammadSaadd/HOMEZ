"""Targeted verification of the final-pass changes. Chromium, 390 + 1440, EN + AR.
All backend traffic is fixture-served or aborted (see fixtures.py). Prints PASS/FAIL per check."""
import json, os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fixtures import install, PRODUCTS, CART
from playwright.sync_api import sync_playwright
B = os.environ.get('BASE', 'http://localhost:4000')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'verify-shots')
os.makedirs(OUT, exist_ok=True)
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))


def ctx_for(b, w, lang, **kw):
    h = 844 if w < 768 else 900
    ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=w < 768, has_touch=w < 768)
    install(ctx, **kw)
    cart = kw.pop('cart', None)
    ctx.add_init_script(f"try{{localStorage.setItem('language','{lang}')}}catch(e){{}}")
    return ctx


def cart_script(items):
    return "try{localStorage.setItem('cart', JSON.stringify(%s))}catch(e){}" % json.dumps(items)


def money(n, lang):
    return f"{n:,} {'ج.م' if lang == 'ar' else 'EGP'}"


def small_product(price, qty, pid='fx-small'):
    p = json.loads(json.dumps(CART[0]['product']))
    p.update({'id': pid, 'price': price, 'priceEGP': price, 'name': 'FIXTURE low-price item', 'nameAr': 'منتج تجريبي رخيص', 'stockCount': 20})
    return {'product': p, 'quantity': qty}


with sync_playwright() as pw:
    b = pw.chromium.launch()
    for lang in ('en', 'ar'):
        for w in (390, 1440):
            tag = f'{lang}-{w}'

            # A. products grid renders cards
            ctx = ctx_for(b, w, lang)
            pg = ctx.new_page()
            pg.goto(B + '/products', wait_until='networkidle'); pg.wait_for_timeout(800)
            n = pg.locator('article').count()
            check(f'A products grid shows 12 cards [{tag}]', n == 12, f'{n} cards')
            if w == 390:
                pg.screenshot(path=f'{OUT}/products-{tag}.png', full_page=False)
            ctx.close()

            # A2. text-search request failure -> unavailable panel, not an empty result
            ctx = ctx_for(b, w, lang, fail_cards=True)
            pg = ctx.new_page()
            pg.goto(B + '/products?q=V-102', wait_until='networkidle'); pg.wait_for_timeout(800)
            has_panel = pg.locator('.state-panel').count() == 1 and pg.locator('[role=alert]').count() >= 1
            check(f'A2 failed search request shows unavailable panel with retry [{tag}]', has_panel and pg.locator('.state-panel button').count() == 1)
            check(f'A2 failed search request does NOT show "no products/results" [{tag}]', not re.search(r'No products in this category|No results found|لا توجد منتجات في هذا القسم|لا توجد نتائج', pg.inner_text('main')))
            ctx.close()

            # A3. realistic model and bilingual product-name searches use the server search path
            ctx = ctx_for(b, w, lang)
            pg = ctx.new_page()
            pg.goto(B + '/products?q=V-102', wait_until='networkidle'); pg.wait_for_timeout(800)
            model_text = pg.inner_text('main')
            check(f'A3 exact hyphenated model search finds only V-102 [{tag}]', 'V-102' in model_text and pg.locator('article').count() == 1)
            name_query = 'مجفف شعر' if lang == 'ar' else 'hair dryer'
            pg.goto(B + '/products?q=' + name_query.replace(' ', '%20'), wait_until='networkidle'); pg.wait_for_timeout(800)
            name_text = pg.inner_text('main')
            check(f'A3 bilingual product-name search finds BHD170 [{tag}]', 'BHD170' in name_text and pg.locator('article').count() == 1)
            ctx.close()

            # B. cart totals: unit vs line, subtotal, shipping, formatting
            ctx = ctx_for(b, w, lang)
            ctx.add_init_script(cart_script(CART))
            pg = ctx.new_page()
            pg.goto(B + '/cart', wait_until='networkidle'); pg.wait_for_timeout(600)
            txt = pg.inner_text('main')
            line1, line2 = 5750, 2350 * 2
            check(f'B cart shows line totals + unit price for qty>1 [{tag}]',
                  money(line1, lang) in txt and money(line2, lang) in txt and money(2350, lang) in txt and ('each' in txt or 'للقطعة' in txt), txt[:300].replace('\n', ' | '))
            check(f'B cart subtotal = sum of lines (10,450) [{tag}]', money(line1 + line2, lang) in txt)
            check(f'B cart no Arabic-Indic digits / no mixed "EGP" in AR [{tag}]', not (lang == 'ar' and (re.search(r'[٠-٩]', txt) or 'EGP' in txt)))
            check(f'B cart shipping shown free (>=500) [{tag}]', ('Free' in txt) if lang == 'en' else ('شحن مجاني' in txt))
            # change quantity of the 1x item via its + button -> 2x => 11,500 line; subtotal 16,200
            plus = pg.locator('button[aria-label^="Increase quantity"], button[aria-label^="زيادة كمية"]').first
            plus.click(); pg.wait_for_timeout(300)
            txt2 = pg.inner_text('main')
            check(f'B quantity +1 updates line and subtotal (11,500 / 16,200) [{tag}]', money(11500, lang) in txt2 and money(16200, lang) in txt2)
            if w == 390:
                pg.screenshot(path=f'{OUT}/cart-{tag}.png', full_page=True)
            ctx.close()

            # B2. under-threshold cart: shipping 50 shown identically in cart and checkout
            ctx = ctx_for(b, w, lang)
            ctx.add_init_script(cart_script([small_product(300, 1)]))
            pg = ctx.new_page()
            pg.goto(B + '/cart', wait_until='networkidle'); pg.wait_for_timeout(500)
            cart_txt = pg.inner_text('main')
            pg.goto(B + '/checkout', wait_until='networkidle'); pg.wait_for_timeout(500)
            co_txt = pg.inner_text('main')
            check(f'B2 cart total = 350 (300 + 50 shipping) [{tag}]', money(350, lang) in cart_txt and money(50, lang) in cart_txt)
            check(f'B2 checkout summary matches cart (350 / 50) [{tag}]', money(350, lang) in co_txt and money(50, lang) in co_txt)
            ctx.close()

            # C. order success states
            ctx = ctx_for(b, w, lang)
            pg = ctx.new_page()
            pg.goto(B + '/order-success', wait_until='networkidle'); pg.wait_for_timeout(400)
            t0 = pg.inner_text('main')
            check(f'C no param -> not confirmed, no order id [{tag}]', ('No recent order found' in t0 or 'لا يوجد طلب حديث' in t0) and not re.search(r'AS-[A-Z0-9]{6}', t0) and pg.locator('svg.text-green-700').count() == 0)
            pg.goto(B + '/order-success?order=ABC12345', wait_until='networkidle'); pg.wait_for_timeout(400)
            t1 = pg.inner_text('main')
            check(f'C param but no checkout record -> not confirmed, id not displayed [{tag}]', ('No recent order found' in t1 or 'لا يوجد طلب حديث' in t1) and 'ABC12345' not in t1)
            pg.evaluate("sessionStorage.setItem('imzone_last_purchase', JSON.stringify({orderId:'OTHER9999', value: 10, items: []}))")
            pg.goto(B + '/order-success?order=ABC12345', wait_until='networkidle'); pg.wait_for_timeout(400)
            check(f'C record for a different order -> not confirmed [{tag}]', 'ABC12345' not in pg.inner_text('main') and pg.evaluate("sessionStorage.getItem('imzone_purchase_tracked_ABC12345')") is None)
            pg.evaluate("sessionStorage.setItem('imzone_last_purchase', JSON.stringify({orderId:'ABC12345', value: 1500, items: []}))")
            pg.goto(B + '/order-success?order=ABC12345', wait_until='networkidle'); pg.wait_for_timeout(400)
            t3 = pg.inner_text('main')
            check(f'C matching checkout record -> confirmed with id [{tag}]', 'ABC12345' in t3 and ('Order received' in t3 or 'تم استلام طلبك' in t3))
            if w == 390:
                pg.screenshot(path=f'{OUT}/order-confirmed-{tag}.png')
            ctx.close()
            ctx = ctx_for(b, w, lang)
            pg = ctx.new_page()
            pg.goto(B + '/order-success', wait_until='networkidle'); pg.wait_for_timeout(400)
            if w == 390:
                pg.screenshot(path=f'{OUT}/order-unconfirmed-{tag}.png')
            ctx.close()

            # 2. departments follow live data
            ctx = ctx_for(b, w, lang, only_slugs={'personal-care'})
            pg = ctx.new_page()
            pg.goto(B + '/categories', wait_until='networkidle'); pg.wait_for_timeout(800)
            heads = pg.locator('main ul h2').all_inner_texts()
            check(f'2 categories page lists only departments that have products (1: Personal Care) [{tag}]', len(heads) == 1 and ('Personal Care' in heads[0] or 'العناية الشخصية' in heads[0]), str(heads))
            pg.goto(B + '/', wait_until='networkidle'); pg.wait_for_timeout(800)
            strip = pg.locator('#dept-strip-title').locator('xpath=ancestor::section').inner_text()
            check(f'2 homepage strip hides empty departments + no hard-coded examples [{tag}]', ('Coffee' not in strip and 'Kitchen' not in strip and 'Air fryers' not in strip and 'قهوة' not in strip), strip[:200].replace('\n', ' | '))
            foot = pg.locator('footer').inner_text()
            check(f'2 footer lists only departments with products [{tag}]', ('Personal Care' in foot or 'العناية الشخصية' in foot) and 'Coffee Machines' not in foot and 'ماكينات قهوة' not in foot)
            ctx.close()

            ctx = ctx_for(b, w, lang, catalog_down=True)
            pg = ctx.new_page()
            pg.goto(B + '/categories', wait_until='networkidle'); pg.wait_for_timeout(800)
            check(f'2 catalogue down -> categories shows unavailable state (not empty list) [{tag}]', pg.locator('.state-panel').count() == 1 and pg.locator('main ul h2').count() == 0)
            ctx.close()

            # D. footer height + sticky/overflow on mobile
            if w == 390:
                ctx = ctx_for(b, w, lang)
                pg = ctx.new_page()
                pg.goto(B + '/', wait_until='networkidle'); pg.wait_for_timeout(800)
                fh = pg.evaluate("document.querySelector('footer').getBoundingClientRect().height")
                check(f'D mobile footer height under 760px [{tag}]', fh < 760, f'{fh:.0f}px')
                print(f'     footer height {tag}: {fh:.0f}px')
                ctx.close()

    # D2. The UI offers COD only; the API must reject an unsupported online-payment value.
    ctx = ctx_for(b, 1440, 'en')
    pg = ctx.new_page()
    response = pg.request.post(B + '/api/store/checkout', data={
        'items': [{'productId': PRODUCTS[0]['id'], 'quantity': 1}],
        'paymentMethod': 'online',
    })
    check('D2 checkout API rejects unsupported online payment', response.status == 400 and 'Unsupported payment method' in response.text())
    ctx.close()

    # E. admin: login works with local test creds; nav has no Ads / Settings / Import
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.route('**/*.supabase.co/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.goto(B + '/control-room-localtest/login', wait_until='networkidle')
    pg.fill('#admin-username', 'localtester'); pg.fill('#admin-password', 'local-only-test-password-123')
    pg.click('button[type=submit]'); pg.wait_for_url('**/dashboard', timeout=30000); pg.wait_for_timeout(2500)
    nav = pg.locator('aside nav, nav').first.inner_text()
    check('E admin login (local test credentials) reaches dashboard', '/dashboard' in pg.url)
    check('E admin nav has no Ads / Settings / Import / Marketing', not re.search(r'Ads|Marketing|Settings|Import', nav), nav.replace('\n', ' | ')[:300])
    check('E admin nav still has core sections', all(x in nav for x in ('Dashboard', 'Orders', 'Products', 'Categories', 'Homepage', 'Contacts')))
    pg.screenshot(path=f'{OUT}/admin-dashboard-1440.png')
    admin_wait_started = time.monotonic()
    for _ in range(100):
        if 'Loading admin data' not in pg.inner_text('body'):
            break
        pg.wait_for_timeout(1000)
    admin_unavailable_seconds = time.monotonic() - admin_wait_started
    print(f'     admin unavailable state: {admin_unavailable_seconds:.1f}s')
    admin_error = pg.locator('main [role=alert]')
    admin_error_text = admin_error.inner_text() if admin_error.count() else ''
    check(
        'E admin shows an error banner (not silent zeros) when the backend is unreachable',
        admin_error.count() == 1 and any(message in admin_error_text for message in (
            'Admin data unavailable', 'could not be loaded', 'Could not load admin data', 'Server configuration error',
        )),
        admin_error_text,
    )
    pg.get_by_role('button', name='Homepage').first.click(); pg.wait_for_timeout(800)
    ht = pg.inner_text('body')
    check('E admin Homepage shows promo/installment/custom banners, no hero-slide controls', 'Promo Banner' in ht and 'Installment bar' in ht and 'Custom banners' in ht and 'Hero slides' not in ht and 'Section engine' not in ht)
    pg.screenshot(path=f'{OUT}/admin-homepage-1440.png')
    ctx.close()

    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx.route('**/*.supabase.co/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.goto(B + '/control-room-localtest/login', wait_until='networkidle')
    pg.fill('#admin-username', 'localtester'); pg.fill('#admin-password', 'local-only-test-password-123')
    pg.click('button[type=submit]'); pg.wait_for_url('**/dashboard', timeout=30000); pg.wait_for_timeout(2500)
    sw = pg.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
    check('E admin dashboard has no horizontal overflow at 390px', sw[0] <= sw[1] + 1, str(sw))
    pg.screenshot(path=f'{OUT}/admin-dashboard-390.png')
    ctx.close()
    b.close()

failed = [r for r in results if not r[1]]
print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
for n, _, d in failed:
    print('FAILED:', n, d[:200])

sys.exit(1 if failed else 0)
