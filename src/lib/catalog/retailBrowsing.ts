import type { Product } from '@/types';
import { productMatchesCategorySlug, slugifyCatalogSegment } from '@/lib/catalog/categoryNormalizer';
import {
  CANONICAL_CHILDREN_BY_PARENT,
  PARENT_SLUG_TO_LABEL,
  slugifyTaxonomyLabel,
  type ParentShelfSlug,
} from '@/lib/catalog/canonicalTaxonomy';

/** Public sidebar order — URL ?category=<slug> */
export const RETAIL_PARENT_NAV: { slug: ParentShelfSlug; labelEn: string; labelAr: string }[] = [
  { slug: 'coffee', labelEn: 'Coffee', labelAr: 'قهوة' },
  { slug: 'coffee-machines', labelEn: 'Coffee Machines', labelAr: 'ماكينات القهوة' },
  { slug: 'kitchen-appliances', labelEn: 'Kitchen Appliances', labelAr: 'أجهزة المطبخ' },
  { slug: 'small-appliances', labelEn: 'Small Appliances', labelAr: 'الأجهزة الصغيرة' },
  { slug: 'personal-care', labelEn: 'Personal Care', labelAr: 'العناية الشخصية' },
  { slug: 'health-care', labelEn: 'Health Care', labelAr: 'العناية الصحية' },
  { slug: 'spare-parts', labelEn: 'Spare Parts', labelAr: 'قطع الغيار' },
];

/** Empty departments are hidden by the storefront's live product counts. */
export const STOREFRONT_PARENT_NAV = RETAIL_PARENT_NAV;

export type RetailChildChip = { slug: string; labelEn: string; labelAr: string };

const PUBLIC_CHILD_LABELS_BY_PARENT: Partial<Record<ParentShelfSlug, readonly string[]>> = {
  coffee: [
    'Coffee Beans',
    'Ground Coffee',
    'Espresso Coffee',
    'Coffee Capsules',
    'Nespresso Capsules',
    'Dolce Gusto Capsules',
    'Instant Coffee',
  ],
  'coffee-machines': [
    'Espresso Machines',
    'Bean-to-Cup Machines',
    'Drip Coffee Makers',
    'Capsule Machines',
    'Coffee Grinders',
    'Milk Frothers',
    'Turkish Coffee Makers',
  ],
  'kitchen-appliances': [
    'Air Fryers',
    'Microwaves',
    'Ovens',
    'Electric Ovens',
    'Kettles',
    'Blenders',
    'Hand Blenders',
    'Mixers',
    'Stand Mixers',
    'Food Processors',
    'Food Preparation',
    'Grills',
    'Fryers',
    'Sandwich Makers',
    'Waffle Makers',
    'Juicers',
    'Meat Grinders',
    'Water Dispensers',
    'Toasters',
    'Rice Cookers',
    'Kitchen Machines',
  ],
  'small-appliances': [
    'Vacuum Cleaners',
    'Carpet Vacuum Cleaners',
    'Irons',
    'Steam Irons',
    'Garment Steamers',
    'Heaters',
    'Fans',
    'Scales',
  ],
  'personal-care': [
    'Hair Dryers',
    'Hair Stylers',
    'Hair Straighteners',
    'Trimmers',
    'Shavers',
    'Epilators',
    'IPL Devices',
    'Grooming Kits',
    'Men Grooming',
    'Women Personal Care',
    'Oral Care',
  ],
  'health-care': [
    'Blood Pressure Monitors',
    'Massagers',
    'Health Scales',
    'Medical Devices',
  ],
};

/** Arabic labels for child slugs (fallback: English) */
const CHILD_SLUG_AR: Partial<Record<string, string>> = {
  'coffee-beans': 'حبوب القهوة',
  'ground-coffee': 'قهوة مطحونة',
  'espresso-coffee': 'قهوة إسبريسو',
  'coffee-capsules': 'كبسولات قهوة',
  'nespresso-capsules': 'كبسولات نسبريسو',
  'dolce-gusto-capsules': 'كبسولات دولتشي غوستو',
  'turkish-coffee': 'قهوة تركية',
  'instant-coffee': 'قهوة فورية',
  'filter-coffee': 'قهوة ترشيح',
  'coffee-accessories': 'إكسسوارات القهوة',
  'espresso-machines': 'ماكينات الإسبريسو',
  'bean-to-cup-machines': 'من حبة لكوب',
  'drip-coffee-makers': 'ماكينات الترشيح',
  'capsule-machines': 'ماكينات الكبسولات',
  'coffee-grinders': 'مطاحن القهوة',
  'milk-frothers': 'رغاة الحليب',
  'air-fryers': 'قلايات هوائية',
  microwaves: 'ميكروويف',
  ovens: 'أفران',
  'electric-ovens': 'أفران كهربائية',
  kettles: 'غلايات',
  blenders: 'خلاطات',
  'hand-blenders': 'خلاطات يدوية',
  mixers: 'عجانات',
  'stand-mixers': 'عجانات قائمة',
  'food-processors': 'محضرات طعام',
  'food-preparation': 'تحضير الطعام',
  grills: 'شوايات',
  fryers: 'قلايات',
  'sandwich-makers': 'صانعات ساندويش',
  'waffle-makers': 'صانعات وافل',
  juicers: 'عصارات',
  'meat-grinders': 'فرامات لحم',
  'water-dispensers': 'برادات مياه',
  toasters: 'محامص خبز',
  'rice-cookers': 'قدر أرز',
  'ice-makers': 'صانعات ثلج',
  'kitchen-machines': 'أجهزة مطبخ',
  'kitchen-accessories': 'إكسسوارات مطبخ',
  'vacuum-cleaners': 'مكانس كهربائية',
  'carpet-vacuum-cleaners': 'مكانس للسجاد',
  irons: 'مكواة',
  'steam-irons': 'مكواة بالبخار',
  'garment-steamers': 'مكواة بخارية للملابس',
  heaters: 'دفايات',
  fans: 'مراوح',
  scales: 'موازين',
  'home-cleaning': 'تنظيف منزلي',
  'home-appliance-accessories': 'إكسسوارات أجهزة منزلية',
  'hair-dryers': 'مجففات شعر',
  'hair-stylers': 'مكواة وفير شعر',
  'hair-straighteners': 'مملس شعر',
  trimmers: 'ماكينات تشذيب',
  shavers: 'ماكينات حلاقة',
  epilators: 'ماكينات إزالة شعر',
  'ipl-devices': 'إزالة شعر IPL',
  'grooming-kits': 'طقم عناية',
  'men-grooming': 'عناية رجالية',
  'women-personal-care': 'عناية نسائية',
  'oral-care': 'عناية الفم والأسنان',
  'blood-pressure-monitors': 'أجهزة ضغط دم',
  massagers: 'أجهزة مساج',
  'health-scales': 'موازين صحية',
  thermometers: 'موازين حرارة',
  nebulizers: 'بخاخات',
  'medical-devices': 'أجهزة طبية',
  'coffee-machine-parts': 'قطع ماكينات قهوة',
  'appliance-parts': 'قطع أجهزة',
  filters: 'فلاتر',
  accessories: 'إكسسوارات',
  'replacement-parts': 'قطع بديلة',
};

function buildRetailChildChips(): Record<ParentShelfSlug, RetailChildChip[]> {
  const out = {} as Record<ParentShelfSlug, RetailChildChip[]>;
  for (const { slug } of RETAIL_PARENT_NAV) {
    const parentLabel = PARENT_SLUG_TO_LABEL[slug];
    const kids = PUBLIC_CHILD_LABELS_BY_PARENT[slug] ?? CANONICAL_CHILDREN_BY_PARENT[parentLabel] ?? [];
    out[slug] = kids.map((labelEn) => {
      const s = slugifyTaxonomyLabel(labelEn);
      return {
        slug: s,
        labelEn,
        labelAr: CHILD_SLUG_AR[s] ?? labelEn,
      };
    });
  }
  return out;
}

export const RETAIL_CHILD_CHIPS: Record<string, RetailChildChip[]> = buildRetailChildChips();

export const ADMIN_CATEGORY_PARENT_OPTIONS: string[] = RETAIL_PARENT_NAV.map((d) => d.labelEn);

export function adminChildOptionsForParent(parentLabel: string): string[] {
  return [...(CANONICAL_CHILDREN_BY_PARENT[parentLabel.trim()] ?? [])];
}

export type StorefrontCategoryMatchFields = {
  category?: string | null;
  categoryAr?: string | null;
  subcategory?: string | null;
  name?: string | null;
  name_en?: string | null;
  categorySlug?: string | null;
};

export function storefrontCategoryMatchFields(p: Product): StorefrontCategoryMatchFields {
  const merged =
    [p.categoryParent, p.category].map((x) => (x ?? '').trim()).filter(Boolean).join(' ') || (p.category ?? '');
  return {
    category: merged,
    categoryAr: p.categoryAr,
    subcategory: p.subcategory,
    name: p.name,
    name_en: p.name_en,
    categorySlug: p.categorySlug,
  };
}

export function productMatchesCanonicalParent(product: Product, parentSlug: string): boolean {
  const label = PARENT_SLUG_TO_LABEL[parentSlug as ParentShelfSlug];
  if (!label) return false;
  const got = (product.categoryParent ?? '').trim().toLowerCase();
  return got === label.toLowerCase();
}

export function productMatchesCanonicalChild(product: Product, parentSlug: string, childSlug: string): boolean {
  if (!productMatchesCanonicalParent(product, parentSlug)) return false;
  if (!childSlug || childSlug === 'all') return true;
  const parentLabel = PARENT_SLUG_TO_LABEL[parentSlug as ParentShelfSlug];
  const slugNorm = slugifyCatalogSegment(childSlug);
  const kids = CANONICAL_CHILDREN_BY_PARENT[parentLabel] ?? [];
  const hit = kids.find((k) => slugifyTaxonomyLabel(k) === slugNorm);
  const childLabel = hit ?? '';
  if (!childLabel) return false;
  const a = (product.category ?? '').trim().toLowerCase();
  const b = (product.subcategory ?? '').trim().toLowerCase();
  const t = childLabel.toLowerCase();
  return a === t || b === t;
}

/** Canonical DB taxonomy only; data repair scripts are responsible for migration. */
export function productMatchesRetailShelf(product: Product, parentSlug: string, childSlug: string): boolean {
  if (!childSlug || childSlug === 'all') return productMatchesCanonicalParent(product, parentSlug);
  return productMatchesCanonicalChild(product, parentSlug, childSlug);
}

/** @deprecated use productMatchesRetailShelf */
export function productMatchesRetailChild(product: Product, parentSlug: string, childSlug: string): boolean {
  return productMatchesRetailShelf(product, parentSlug, childSlug);
}

export function chipsWithCounts(options: {
  parentSlug: string;
  chips: RetailChildChip[];
  products: Product[];
}): RetailChildChip[] {
  const { parentSlug, chips, products } = options;
  return chips.filter((chip) => products.some((p) => productMatchesRetailShelf(p, parentSlug, chip.slug)));
}
