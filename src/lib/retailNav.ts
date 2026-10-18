import type { Product } from '@/types';

/** Main departments: slug, labels, example sub-lines for retail density (IA, not live subcategory data). */
export const RETAIL_DEPARTMENTS = [
  {
    slug: 'small-appliances',
    en: 'Small Appliances',
    ar: 'أجهزة صغيرة',
    subEn: ['Air fryers', 'Kettles', 'Blenders'],
    subAr: ['قلايات هوائية', 'غلايات', 'خلاطات'],
    guidanceEn:
      'Match capacity and power to daily use - compare watts, liters, and included accessories before deciding.',
    guidanceAr:
      'قارن السعة والقدرة بالواط والملحقات المرفقة حسب استخدامك اليومي قبل أن تختار.',
  },
  {
    slug: 'coffee',
    en: 'Coffee',
    ar: 'قهوة',
    subEn: ['Beans', 'Capsules', 'Instant coffee'],
    subAr: ['حبوب', 'كبسولات', 'قهوة فورية'],
    guidanceEn:
      'Pick grind and format (beans, capsules, instant) based on your machine and taste - not every pack fits every brewer.',
    guidanceAr:
      'اختر نوع القهوة ودرجة الطحن المناسبة لماكينتك وذوقك، فليست كل العبوات تناسب كل جهاز.',
  },
  {
    slug: 'coffee-machines',
    en: 'Coffee Machines',
    ar: 'ماكينات قهوة',
    subEn: ['Espresso machines', 'Grinders', 'Accessories'],
    subAr: ['ماكينات إسبريسو', 'مطاحن', 'إكسسوارات'],
    guidanceEn:
      'Confirm boiler type and basket size compatibility; pair with the right grinder or accessories listed for your countertop setup.',
    guidanceAr:
      'تأكد من نوع الماكينة وحجم السلة ومساحة المطبخ، واختر المطحنة والإكسسوارات المتوافقة معها.',
  },
  {
    slug: 'kitchen-appliances',
    en: 'Kitchen Appliances',
    ar: 'أجهزة المطبخ',
    subEn: ['Air fryers', 'Kettles', 'Food processors'],
    subAr: ['قلايات هوائية', 'غلايات', 'محضرات طعام'],
    guidanceEn:
      'Match capacity and power to your kitchen routine — compare watts, bowl size, and included accessories.',
    guidanceAr:
      'قارن السعة والقدرة بالواط والملحقات المرفقة حسب استخدامك اليومي في المطبخ.',
  },
  {
    slug: 'personal-care',
    en: 'Personal Care',
    ar: 'العناية الشخصية',
    subEn: ['Grooming', 'Hair care'],
    subAr: ['تهذيب وحلاقة', 'عناية بالشعر'],
    guidanceEn:
      'Consider battery life, washable parts, and what you shave or style - read specs for cordless vs corded.',
    guidanceAr:
      'انتبه لعمر البطارية والأجزاء القابلة للغسل، واقرأ المواصفات لتعرف إن كان الجهاز يعمل بالشحن أو بالكهرباء مباشرة.',
  },
  {
    slug: 'health-care',
    en: 'Health Care',
    ar: 'العناية الصحية',
    subEn: ['Wellness', 'Monitors'],
    subAr: ['عافية', 'أجهزة قياس'],
    guidanceEn: 'For wellness and monitoring devices, check accuracy class, cuff or sensor size, and how readings are stored.',
    guidanceAr:
      'لأجهزة القياس: راجع الدقة ومقاس الكفة أو المستشعر وطريقة حفظ القراءات.',
  },
  {
    slug: 'spare-parts',
    en: 'Spare Parts',
    ar: 'قطع غيار',
    subEn: ['Replacement parts', 'Accessories', 'Aftercare'],
    subAr: ['قطع استبدال', 'إكسسوارات', 'متابعة'],
    guidanceEn:
      'Confirm model and serial compatibility before ordering - send a clear photo to support if you are unsure.',
    guidanceAr:
      'تأكد من رقم الموديل والتوافق قبل الطلب، وأرسل لنا صورة واضحة إن لم تكن متأكدًا.',
  },
] as const;

/** @deprecated use RETAIL_DEPARTMENTS — kept for imports expecting link shape */
export const RETAIL_CATEGORY_LINKS = RETAIL_DEPARTMENTS.map((d) => ({
  slug: d.slug,
  en: d.en,
  ar: d.ar,
  taglineEn: d.subEn.join(', '),
  taglineAr: d.subAr.join('، '),
}));

export type RetailSlug = (typeof RETAIL_DEPARTMENTS)[number]['slug'];

/** Departments shown on storefront mega menu + mobile (excludes Health Care shelf). */
export const STOREFRONT_RETAIL_DEPARTMENTS = RETAIL_DEPARTMENTS.filter((d) => d.slug !== 'health-care');

function slugNorm(s: string) {
  return s.toLowerCase().replace(/_/g, '-');
}

export function isCoffeeCornerCategory(slug: string) {
  const s = slugNorm(slug);
  return s.includes('coffee') || s.includes('espresso') || s.includes('capsule') || s.includes('nespresso');
}

export function isSmallApplianceCategory(slug: string) {
  const s = slugNorm(slug);
  if (isCoffeeCornerCategory(slug) || isSparePartsCategory(slug)) return false;
  return (
    s.includes('small-appliance')
    || s.includes('small_appliance')
    || s === 'kitchen'
    || s.includes('kitchen-appliance')
    || s.includes('blender')
    || s.includes('mixer')
    || s.includes('kettle')
    || s.includes('toaster')
    || s.includes('home-appliance')
  );
}

export function isSparePartsCategory(slug: string) {
  const s = slugNorm(slug);
  return s.includes('spare') || s.includes('parts') || s.includes('accessory');
}

/** Small appliances + personal + health (excludes coffee corner + spare-only). */
export function isHomeEssentialCategory(slug: string) {
  const s = slugNorm(slug);
  if (isCoffeeCornerCategory(slug) || isSparePartsCategory(slug)) return false;
  return (
    isSmallApplianceCategory(slug)
    || s.includes('personal-care')
    || s.includes('personal_care')
    || s.includes('health-care')
    || s.includes('health_care')
    || s.includes('beauty')
    || s.includes('wellness')
  );
}

export function filterProductsByCoffee(products: Product[]) {
  return products.filter((p) => isCoffeeCornerCategory(p.categorySlug));
}

export function filterProductsBySmallAppliances(products: Product[]) {
  return products.filter((p) => isSmallApplianceCategory(p.categorySlug));
}

export function filterProductsBySpareParts(products: Product[]) {
  return products.filter((p) => isSparePartsCategory(p.categorySlug));
}

export function filterProductsByHomeEssentials(products: Product[]) {
  return products.filter((p) => isHomeEssentialCategory(p.categorySlug));
}
