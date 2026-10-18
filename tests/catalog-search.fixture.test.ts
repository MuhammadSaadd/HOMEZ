import assert from 'node:assert/strict';
import { smartSearchProducts } from '../src/lib/catalog/smartSearch';
import { storefrontSearchQueryVariants } from '../src/lib/server/storefrontSearchPatterns';
import { normalizeProduct } from '../src/lib/storefrontNormalize';

function fixture(id: string, model: string, nameEn: string, nameAr: string) {
  return normalizeProduct({
    id,
    model,
    sku: model,
    name: `FIXTURE ${nameEn}`,
    name_en: `FIXTURE ${nameEn}`,
    name_ar: `FIXTURE ${nameAr}`,
    brand: model.startsWith('V-') ? 'VGR' : 'Philips',
    category: 'Personal Care',
    category_ar: 'العناية الشخصية',
    category_slug: 'personal-care',
    category_parent: 'Personal Care',
    price: 1000,
    price_egp: 1000,
    stock_count: 5,
    in_stock: true,
    is_active: true,
    client_approved: true,
    image: 'https://fixture.invalid/product.png',
    image_url: 'https://fixture.invalid/product.png',
  });
}

const exact = fixture('fixture-v-102', 'V-102', 'VGR V-102 grooming item', 'منتج عناية شخصية VGR V-102');
const near = fixture('fixture-v-1020', 'V-1020', 'VGR V-1020 grooming item', 'منتج عناية شخصية VGR V-1020');
const dryer = fixture('fixture-bhd170', 'BHD170', 'Philips BHD170 hair dryer', 'مجفف شعر فيليبس BHD170');
const catalog = [near, dryer, exact];

assert(storefrontSearchQueryVariants('V-102').includes('v-102'), 'DB variants must preserve exact model punctuation');
assert.equal(smartSearchProducts(catalog, 'V-102')[0]?.id, exact.id, 'exact hyphenated model must rank first');
assert.equal(smartSearchProducts(catalog, 'hair dryer')[0]?.id, dryer.id, 'English product name must match');
assert.equal(smartSearchProducts(catalog, 'مجفف شعر')[0]?.id, dryer.id, 'Arabic product name must match');

console.log('catalog-search fixture assertions passed');
