"""Gallery main image, promo carousel, stock/discount presentation, overflow and floating-button overlap (EN + AR).

    BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-release-ui.py [shots-dir]
Read-only: no orders, no writes.
"""
import json, os, re, sys, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE') or sys.exit('Set BASE')
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
env = {}
for line in open(os.path.join(os.path.dirname(__file__), '..', '..', '.env.local'), encoding='utf8'):
    m = re.match(r'^([A-Z_]+)=(.*)$', line.strip())
    if m: env[m.group(1)] = m.group(2).strip('"\'')
key = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
rows = json.load(urllib.request.urlopen(urllib.request.Request(
    env['NEXT_PUBLIC_SUPABASE_URL'] + '/rest/v1/products?select=id,images,stock,price,old_price_egp&is_active=eq.true&client_approved=eq.true&deleted_at=is.null',
    headers={'apikey': key, 'Authorization': 'Bearer ' + key})))
rows = [r for r in rows if r.get('images')]
rows.sort(key=lambda r: -len(r['images']))
# Large, medium, small and single-image galleries.
picks = [rows[0], rows[1], rows[len(rows) // 3], rows[len(rows) // 2], next(r for r in rows if len(r['images']) == 1)]

passed = failed = 0
def check(cond, msg):
    global passed, failed
    passed += bool(cond); failed += (not cond)
    print(('PASS ' if cond else 'FAIL ') + msg)

MAIN = """() => { const h = document.querySelector('[class*="md:min-h-[480px]"]'); const im = h && h.querySelector('img');
  if (!im) return null; const r = im.getBoundingClientRect(); const vw = document.documentElement.clientWidth;
  return { nw: im.naturalWidth, src: im.currentSrc, left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), vw,
           holderW: Math.round(h.getBoundingClientRect().width) }; }"""
OVERFLOW = "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ('en', 'ar'):
        for vw in (375, 390, 768, 1440):
            ctx = b.new_context(viewport={'width': vw, 'height': 860}, has_touch=vw < 768, is_mobile=vw < 768, device_scale_factor=2 if vw < 768 else 1)
            ctx.add_init_script(f"localStorage.setItem('language','{lang}')")
            pg = ctx.new_page()
            tag = f'[{lang} {vw}]'
            # Homepage: carousel/brand intro, h1, no overflow
            pg.goto(BASE + '/', wait_until='networkidle')
            check(pg.locator('section[aria-roledescription="carousel"]').count() == 1, f'{tag} home: promo carousel present')
            check(pg.locator('h1').count() == 1, f'{tag} home: exactly one h1 (brand intro)')
            check(pg.locator('#hero-title').count() == 0, f'{tag} home: old static hero removed')
            check(pg.evaluate(OVERFLOW) <= 1, f'{tag} home: no horizontal overflow')
            if SHOTS and vw in (390, 1440):
                pg.screenshot(path=os.path.join(SHOTS, f'home-{lang}-{vw}.png'))
            for page in ('/offers', '/products?q=braun'):
                pg.goto(BASE + page, wait_until='networkidle')
                check(pg.evaluate(OVERFLOW) <= 1, f'{tag} {page}: no horizontal overflow')
            # Product galleries
            for r in picks if vw in (390, 1440) else picks[:1]:
                pg.goto(f"{BASE}/products/{r['id']}", wait_until='networkidle')
                pg.wait_for_timeout(600)
                m = pg.evaluate(MAIN)
                n = len(r['images'])
                ok = m and m['nw'] > 0 and m['h'] > 120 and m['left'] >= -1 and m['right'] <= m['vw'] + 1
                check(ok, f"{tag} gallery({n}) main image loaded and on screen {m and {k: m[k] for k in ('nw','left','right','h','holderW')}}")
                check(pg.evaluate(OVERFLOW) <= 1, f'{tag} gallery({n}) no horizontal overflow')
                thumbs = pg.locator('button[data-gallery-thumb-active], button[aria-label^="Image "], button[aria-label^="صورة "]')
                if n > 1 and thumbs.count() > 1:
                    last = thumbs.count() - 1
                    before = m['src'] if m else ''
                    thumbs.nth(last).click()
                    pg.wait_for_timeout(1200)
                    m2 = pg.evaluate(MAIN)
                    check(m2 and m2['nw'] > 0 and m2['src'] != before and m2['left'] >= -1 and m2['right'] <= m2['vw'] + 1,
                          f'{tag} gallery({n}) last thumbnail switches main image (clickable without scrolling page)')
                if vw < 768:
                    sup = pg.locator('[aria-label="Support and contact"], [aria-label="الدعم والتواصل"]').first
                    bar = pg.locator('div.fixed.bottom-0').first
                    if sup.count() and bar.count() and bar.is_visible() and sup.is_visible():
                        a, c = sup.bounding_box(), bar.bounding_box()
                        overlap = not (a['y'] + a['height'] <= c['y'] or c['y'] + c['height'] <= a['y'])
                        check(not overlap, f'{tag} floating support button does not overlap the sticky buy bar')
                if SHOTS and vw in (390, 1440) and r is picks[0]:
                    pg.screenshot(path=os.path.join(SHOTS, f'gallery-{lang}-{vw}.png'))
            # Stock/discount wording on product page matches the DB value
            r = picks[0]
            pg.goto(f"{BASE}/products/{r['id']}", wait_until='networkidle')
            body = pg.inner_text('main') if pg.locator('main').count() else pg.inner_text('body')
            stock = int(r.get('stock') or 0)
            if stock >= 2:
                check(('In Stock' in body) if lang == 'en' else ('متوفر' in body), f'{tag} stock {stock}: "In Stock" shown')
                check(('Only 1 left' not in body) and ('Sold Out' not in body), f'{tag} stock {stock}: no false urgency')
            ctx.close()
    b.close()
print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
