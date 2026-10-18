"""TEST FIXTURES ONLY — fictional products served via Playwright request interception.
Nothing here is shipped with the app. Every product name starts with "FIXTURE" so screenshots
cannot be mistaken for real catalogue data. No request leaves the machine: all *.supabase.co
traffic is either fulfilled here or aborted, and write endpoints are aborted.
"""
import json, re, urllib.parse
from base64 import b64encode

def _img(color, label):
    svg = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><rect width='400' height='400' fill='#F1ECE4'/><rect x='110' y='90' width='180' height='220' rx='24' fill='{color}'/><text x='200' y='360' font-family='sans-serif' font-size='22' text-anchor='middle' fill='#556566'>{label}</text></svg>"
    return 'data:image/svg+xml;base64,' + b64encode(svg.encode()).decode()


CATS = [
    ('coffee-machines', 'Coffee Machines', 'ماكينات القهوة', '#243F42'),
    ('kitchen-appliances', 'Kitchen Appliances', 'أجهزة المطبخ', '#C7644F'),
    ('personal-care', 'Personal Care', 'العناية الشخصية', '#5F6B69'),
    ('spare-parts', 'Spare Parts', 'قطع الغيار', '#182B2D'),
]

PRODUCTS = []
MODELS = ['EC685', 'AF400', 'V-102', 'SP-001', 'BHD170', 'KMX750', 'MG5920', 'SP-002', 'SES9341', 'BL450', 'ST395E', 'SP-003']
BRANDS = ['DeLonghi', 'Kenwood', 'VGR', 'FixtureBrand A', 'Philips', 'Kenwood', 'Philips', 'FixtureBrand B', 'Braun', 'Kenwood', 'BaByliss', 'FixtureBrand C']
NAMES_EN = ['espresso machine', 'air fryer', 'personal-care item', 'replacement part', 'hair dryer', 'kitchen appliance', 'grooming kit', 'replacement part', 'epilator', 'blender', 'hair straightener', 'replacement part']
NAMES_AR = ['ماكينة إسبريسو', 'قلاية هوائية', 'منتج عناية شخصية', 'قطعة غيار', 'مجفف شعر', 'جهاز مطبخ', 'طقم حلاقة وتشذيب', 'قطعة غيار', 'آلة إزالة شعر', 'خلاط', 'مكواة شعر', 'قطعة غيار']
for i in range(12):
    slug, cat, cat_ar, color = CATS[i % 4]
    long_name = i == 5
    model = MODELS[i]
    name = f'FIXTURE {BRANDS[i]} {model} {NAMES_EN[i]}' + (' with an intentionally very long product name to test wrapping and clamping behaviour' if long_name else '')
    price = 1500 + i * 850
    PRODUCTS.append({
        'id': f'00000000-0000-4000-8000-{i + 1:012d}',
        'slug': f'fixture-{i + 1}',
        'name': name, 'name_en': name, 'name_ar': f'FIXTURE {NAMES_AR[i]} {BRANDS[i]} {model}' + (' باسم طويل جدًا لاختبار الالتفاف والقص في البطاقة' if long_name else ''),
        'brand': BRANDS[i], 'model': model, 'sku': model,
        'category': cat, 'category_ar': cat_ar, 'category_slug': slug, 'category_parent': cat, 'parent_slug': slug,
        'price': price, 'price_egp': price,
        'market_price': price + 400 if i % 3 == 0 else None,
        'stock_count': 0 if i == 7 else (2 if i == 4 else 20), 'in_stock': i != 7,
        'is_active': True, 'client_approved': True, 'is_featured': i < 6, 'is_best_seller': i % 2 == 0, 'featured_homepage': i < 4,
        'image_url': _img(color, 'FIXTURE'), 'image': _img(color, 'FIXTURE'),
        'short_description_en': 'Fixture description used only for local UI verification.',
        'short_description_ar': 'وصف تجريبي لاختبار الواجهة محليًا فقط.',
        'description_en': 'Fixture description used only for local UI verification. Not a real product.',
        'description_ar': 'وصف تجريبي لاختبار الواجهة محليًا فقط. ليس منتجًا حقيقيًا.',
        'specs': {'Fixture spec': 'Value'}, 'rating': 0, 'reviews_count': 0,
        'created_at': '2026-10-01T00:00:00Z',
    })

CATEGORY_ROWS = [{'id': f'cat-{s}', 'slug': s, 'name': n, 'name_en': n, 'name_ar': a, 'is_active': True} for s, n, a, _ in CATS]

CART = [{'product': {
    'id': p['id'], 'name': p['name'], 'nameAr': p['name_ar'], 'name_en': p['name'], 'name_ar': p['name_ar'],
    'price': p['price'], 'priceEGP': p['price'], 'category': p['category'], 'categoryAr': p['category_ar'],
    'imageUrl': p['image_url'], 'images': [], 'stockCount': 20, 'inStock': True, 'icon': 'package', 'specs': {},
}, 'quantity': q} for p, q in ((PRODUCTS[5], 1), (PRODUCTS[1], 2))]


def _table_rows(table, query):
    if table == 'products':
        rows = PRODUCTS
        idm = re.search(r'(?:^|&)id=eq\.([^&]+)', query)
        orm = re.search(r'or=\(id\.eq\.([^,]+),', urllib.parse.unquote(query))
        key = (idm and idm.group(1)) or (orm and orm.group(1))
        if key:
            rows = [p for p in PRODUCTS if p['id'] == key or p['slug'] == key]
        return rows
    if table == 'categories':
        return CATEGORY_ROWS
    return []


def install(ctx, fail_cards=False, catalog_down=False, only_slugs=None):
    """fail_cards: search and legacy card-payload routes return 503. catalog_down: catalog-index returns 503.
    only_slugs: restrict fixture products to these category slugs (to test hidden departments)."""
    import urllib.parse as up
    prods = [p for p in PRODUCTS if not only_slugs or p['category_slug'] in only_slugs]

    def supabase(route):
        req = route.request
        url = up.urlparse(req.url)
        if req.method != 'GET' or '/rest/v1/' not in url.path:
            return route.abort()  # auth, writes, storage: never fulfilled
        table = url.path.split('/rest/v1/')[1].split('/')[0]
        rows = [] if table not in ('products', 'categories') else (prods if table == 'products' else CATEGORY_ROWS)
        if table == 'products':
            idm = re.search(r'(?:^|&)id=eq\.([^&]+)', url.query)
            orm = re.search(r'or=\(id\.eq\.([^,]+),', up.unquote(url.query))
            key = (idm and idm.group(1)) or (orm and orm.group(1))
            if key:
                rows = [p for p in prods if p['id'] == key or p['slug'] == key]
        if 'vnd.pgrst.object' in (req.headers.get('accept') or ''):
            if not rows:
                return route.fulfill(status=406, content_type='application/json', body=json.dumps({'code': 'PGRST116', 'message': 'no rows'}))
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows[0]))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows), headers={'content-range': f'0-{max(len(rows) - 1, 0)}/{len(rows)}'})

    def catalog(route):
        if catalog_down:
            return route.fulfill(status=503, content_type='application/json', body=json.dumps({'ok': False, 'error': 'Catalog unavailable.'}))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'items': prods, 'total': len(prods)}))

    def cards(route):
        if fail_cards:
            return route.fulfill(status=503, content_type='application/json', body=json.dumps({'ok': False, 'error': 'unavailable'}))
        qs = up.parse_qs(up.urlparse(route.request.url).query)
        ids = (qs.get('ids', [''])[0]).split(',')
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'rows': [p for p in prods if p['id'] in ids]}))

    def search(route):
        if fail_cards:
            return route.fulfill(status=503, content_type='application/json', body=json.dumps({'ok': False}))
        qs = up.parse_qs(up.urlparse(route.request.url).query)
        q = (qs.get('q', [''])[0]).lower()
        rows = [p for p in prods if any(q in str(p.get(field, '')).lower() for field in ('name', 'name_ar', 'brand', 'model', 'sku'))]
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'rows': rows, 'total': len(rows), 'recommendations': []}))

    ctx.route('**/*.supabase.co/**', supabase)
    ctx.route('**/api/storefront/catalog-index*', catalog)
    ctx.route('**/api/storefront/products*', cards)
    ctx.route('**/api/storefront/product-search*', search)
    ctx.route('**/api/storefront/bundles*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'bundles': []})))
    ctx.route('**/api/store/checkout*', lambda r: r.abort())
    ctx.route('**/api/store/contact*', lambda r: r.abort())
    ctx.add_init_script(f'window.__FIXTURE_CART__ = {json.dumps(CART)};')
