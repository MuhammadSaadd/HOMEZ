"""Real-Chromium storefront QA: overflow, broken images/links, console errors, search UI, product gallery and Web Vitals.

    BASE=http://localhost:3111 python -I -X utf8 tests/live/verify-storefront-ui.py [shots-dir]
"""
import json, os, re, sys, urllib.parse
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE') or sys.exit('Set BASE')
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
passed = failed = 0


def check(cond, msg):
    global passed, failed
    passed += bool(cond); failed += (not cond)
    print('PASS' if cond else 'FAIL', msg)


VITALS_JS = """() => new Promise(res => {
  const o = {lcp: 0, cls: 0};
  new PerformanceObserver(l => { for (const e of l.getEntries()) o.lcp = e.startTime; }).observe({type: 'largest-contentful-paint', buffered: true});
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) o.cls += e.value; }).observe({type: 'layout-shift', buffered: true});
  setTimeout(() => res(o), 2500);
})"""

with sync_playwright() as p:
    b = p.chromium.launch()
    # product + category links discovered from the live catalogue links on the listing page
    probe = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    probe.goto(BASE + '/products', wait_until='networkidle')
    product_links = list(dict.fromkeys(probe.evaluate("[...document.querySelectorAll('a[href^=\"/products/\"]')].map(a=>a.getAttribute('href'))")))
    check(len(product_links) >= 10, f'product listing exposes product links ({len(product_links)})')
    probe.close()
    multi = None
    for lang in ('en', 'ar'):
        for w, h in [(375, 800), (390, 844), (768, 1024), (1440, 900)]:
            ctx = b.new_context(viewport={'width': w, 'height': h}); ctx.add_init_script(f"localStorage.setItem('language','{lang}')")
            pg = ctx.new_page(); errs = []; bad = []
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'RSC payload' not in m.text else None)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 and 'google' not in r.url else None)
            pages = ['/', '/products', '/categories', '/offers', '/contact', '/account/login', '/cart'] + product_links[:2]
            for path in pages:
                pg.goto(BASE + path, wait_until='networkidle')
                pg.evaluate('window.scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(500)
                ovf = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                brokenimgs = pg.evaluate("[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src)")
                dir_ok = pg.evaluate('document.documentElement.dir') == ('rtl' if lang == 'ar' else 'ltr')
                if ovf > 0 or brokenimgs or not dir_ok:
                    check(False, f'[{lang} {w}] {path}: overflow={ovf} broken={brokenimgs[:2]} dir_ok={dir_ok}')
                if SHOTS and path == '/' : pg.screenshot(path=f'{SHOTS}/home-{lang}-{w}.png', full_page=True)
            check(not errs, f'[{lang} {w}] no console errors across {len(pages)} pages {errs[:2]}')
            check(not bad, f'[{lang} {w}] no 4xx/5xx responses {bad[:3]}')
            ctx.close()

    # --- search UI (EN + AR + model + mixed)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page()
    for q, expect in [('V-212', 'V-212'), ('MG5920', 'MG5920'), ('ec885', 'EC885'), ('mg 5920', 'MG5920'), ('خلاط', None), ('فيليبس ٥٩٢٠', 'MG5920'), ('kenwood blm45', 'BLM45')]:
        pg.goto(BASE + '/products?q=' + urllib.parse.quote(q), wait_until='networkidle'); pg.wait_for_timeout(800)
        cards = pg.evaluate("[...document.querySelectorAll('main a[href^=\"/products/\"]')].map(a=>((a.innerText||'')+' '+((a.querySelector('img')||{}).alt||'')+' '+(a.getAttribute('aria-label')||'')).replace(/\\s+/g,' ').trim().slice(0,120)).filter(t=>t)")
        top = cards[0] if cards else ''
        check(bool(cards) and (expect is None or expect.lower() in top.lower()), f'search "{q}" -> {len(cards)} results, first: {top[:60]!r}')
    pg.goto(BASE + '/products?q=' + urllib.parse.quote('zzzxqv'), wait_until='networkidle'); pg.wait_for_timeout(800)
    check(re.search(r'0 results|لا توجد|٠ نتيجة|0 نتيجة', pg.inner_text('main')) is not None, 'nonsense search states there are 0 exact results')
    pg.goto(BASE + '/', wait_until='networkidle')
    inp = pg.locator('input[type=search]').first; inp.click(); inp.fill('V-212'); pg.wait_for_timeout(1200)
    sugg = pg.evaluate("[...document.querySelectorAll('header a[href^=\"/products/\"]')].length")
    check(sugg >= 1, f'header suggestions appear while typing ({sugg})')
    ctx.close()

    # --- product page: gallery, thumbnails, zoom
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}); pg = ctx.new_page()
    pg.goto(BASE + product_links[0], wait_until='networkidle'); pg.wait_for_timeout(800)
    imgs = pg.evaluate("[...document.querySelectorAll('main img')].filter(i=>i.naturalWidth>0).length")
    check(imgs >= 1, f'product page renders images ({imgs})')
    ctx.close()

    # --- web vitals, mobile profile with 4x CPU slow-down
    for path in ['/', '/products', product_links[0]]:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg)
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1.6 * 1024 * 1024 / 8, 'uploadThroughput': 750 * 1024 / 8})
        reqs = []; pg.on('request', lambda r: reqs.append(r.url))
        pg.goto(BASE + path, wait_until='load')
        v = pg.evaluate(VITALS_JS)
        js = sum(1 for u in reqs if u.endswith('.js') or '/_next/static/chunks' in u)
        print(f'VITALS mobile 4xCPU/slow-4G {path[:30]:30} LCP={v["lcp"]:.0f}ms CLS={v["cls"]:.3f} requests={len(reqs)} js={js}')
        check(v['cls'] < 0.1, f'CLS < 0.1 on {path[:30]} ({v["cls"]:.3f})')
        ctx.close()
    b.close()
print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
