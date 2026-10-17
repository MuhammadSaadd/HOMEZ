import { slugifyCatalogSegment } from '@/lib/catalog/categoryNormalizer';
import { inferBrandFromTitle } from '@/lib/catalog/brandNormalizer';
import type { ElalfyCategorySlug, ElalfyClassifiedProduct, ElalfyListingRow, ElalfySkipReason } from './types';

const ACCESSORY_PATTERNS =
  /\b(filter|gasket|seal|brush\s*only|cleaning\s*tablet|descaler|spare\s*part|replacement\s*part|قطعة|قطع|ملحق|accessories\s*pack|installment|valu|nbe|banque|برومو)\b/i;

const GRINDER_FALSE_POSITIVE =
  /\b(meat\s*grinder|meat\s*mincer|مفرمة\s*لحوم|عصارة|juicer|قطاعة|slicer)\b/i;

const SPARE_OR_PARTS = /\b(spare|parts?|قطع\s*غيار|برغي|filter\s*for)\b/i;

export function canonicalizeElalfyProductUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = '';
    const drop = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'fbclid', 'gclid'];
    drop.forEach((k) => u.searchParams.delete(k));
    let path = u.pathname;
    if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    u.pathname = path;
    return u.toString();
  } catch {
    return raw.trim();
  }
}

export function parseEgpPrice(text: string | null | undefined): number | null {
  if (!text?.trim()) return null;
  const cleaned = text
    .replace(/EGP|ج\.?م|جنيها?|L\.?E|£E|USD|\$/gi, ' ')
    .replace(/,/g, '')
    .replace(/\s+/g, ' ');
  const nums = cleaned.match(/\d+(?:\.\d+)?/g);
  if (!nums?.length) return null;
  const values = nums.map((n) => Number.parseFloat(n)).filter((n) => Number.isFinite(n));
  if (!values.length) return null;
  /* Sale price often first bdi, then regular — take min sensible for consumer item */
  const plausible = values.filter((n) => n >= 10 && n < 1_000_000);
  const pick = plausible.length ? Math.min(...plausible) : Math.min(...values);
  return Math.round(pick * 100) / 100;
}

function slugKeyFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '');
    const seg = path.split('/').filter(Boolean).pop() ?? 'product';
    return seg.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80);
  } catch {
    return 'product';
  }
}

function classifyEspressoKitchenTitle(title: string, sourceCat: ElalfyCategorySlug): Omit<ElalfyClassifiedProduct, keyof ElalfyListingRow | 'canonicalUrl' | 'inferredBrand' | 'categorySlug'> {
  const t = title.toLowerCase();

  if (ACCESSORY_PATTERNS.test(title) || (SPARE_OR_PARTS.test(title) && !/\b(machine|maker|جهاز)\b/i.test(title))) {
    return {
      categoryParent: 'Kitchen Appliances',
      subcategory: 'Food Preparation',
      categoryDisplay: 'Food Preparation',
      skip: true,
      skipReason: 'accessory_or_spam',
      decisionNote: 'Accessory / installment / noisy listing',
    };
  }

  if (/\b(k\u00e4rcher|karcher)\b/i.test(title)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Vacuum Cleaners',
      categoryDisplay: 'Vacuum Cleaners',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Keyword: Kärcher',
    };
  }
  if ((/\bvacuum|مكنسة|مكنسه\b/i.test(t)) && /\b(cleaner|مكنسة)\b/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Vacuum Cleaners',
      categoryDisplay: 'Vacuum Cleaners',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Vacuum',
    };
  }
  if (/\b(iron|steam\s*iron|مكوه|مكواه)\b/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Irons',
      categoryDisplay: 'Irons',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Iron',
    };
  }
  if (/\b(steamer|garment\s*steamer)\b/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Garment Steamers',
      categoryDisplay: 'Garment Steamers',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Garment steamer',
    };
  }

  /* Kitchen map */
  if (/\bair\s*fryer|قلاية\s*هوائية\b/i.test(t)) {
    return ka('Air Fryers', 'Kitchen Appliances');
  }
  if (/\bmw|microwave|مايكروويف\b/i.test(t)) {
    return ka('Microwaves', 'Kitchen Appliances');
  }
  if (/\bkettle|غلاية\b/i.test(t)) {
    return ka('Kettles', 'Kitchen Appliances');
  }
  if (/\bhand\s*blender|immersion\b/i.test(t)) {
    return ka('Hand Blenders', 'Kitchen Appliances');
  }
  if (/\bstand\s*mixer\b/i.test(t)) {
    return ka('Stand Mixers', 'Kitchen Appliances');
  }
  if (/\bmixer\b/i.test(t) && !/\bhand\b/i.test(t)) {
    return ka('Mixers', 'Kitchen Appliances');
  }
  if (/\bblender\b/i.test(t)) {
    return ka('Blenders', 'Kitchen Appliances');
  }
  if (/\b(food\s*processor|chopper|mincer)\b/i.test(t) && !GRINDER_FALSE_POSITIVE.test(t)) {
    return ka('Food Processors', 'Kitchen Appliances');
  }
  if (/\bmeat\s*grinder|meat\s*mincer|فرم|لحوم\b/i.test(t)) {
    return ka('Meat Grinders', 'Kitchen Appliances');
  }
  if (/\bjuicer|عصارة\b/i.test(t)) {
    return ka('Juicers', 'Kitchen Appliances');
  }
  if (/\belectric\s*oven|^oven\b|\bفرن\b/i.test(t)) {
    return ka(/countertop|\belectric\b/i.test(t) ? 'Electric Ovens' : 'Ovens', 'Kitchen Appliances');
  }
  if (/\bgrill\b/i.test(t)) {
    return ka('Grills', 'Kitchen Appliances');
  }
  if (/\bfryer\b/i.test(t) && !/air\s*fry/i.test(t)) {
    return ka('Fryers', 'Kitchen Appliances');
  }
  if (/\btoaster\b/i.test(t)) {
    return ka('Toasters', 'Kitchen Appliances');
  }
  if (/\bwater\s*dispenser\b/i.test(t)) {
    return ka('Water Dispensers', 'Kitchen Appliances');
  }
  if (/\bknead(ing)?\s*machine|عجان|العجن|dough\s*mixer\b/i.test(t)) {
    return ka('Stand Mixers', 'Kitchen Appliances');
  }

  if (sourceCat === 'espresso-machines') {
    const espressoPartLikely =
      /\b(bottomless\b|portafilter|\btamper\b|distribution\b|frothing\b\s*pitcher|frother\s*kits\b|\bjug\b\s*only\b|\bmilk\s*jug\b|pitcher\b|porta\s*filt|\bbasket\b|gasket|shower\s*screen|replacement\s*filt(?:er)?|\bfilt(er)?\s*for\b|screen\s*filt\b|قطع\b)/i.test(
        title,
      )
      || (/\b(accessories|accessor|spares?|replacement)\b/i.test(t) && !/\b(machine|maker|جهاز)\b/i.test(t));

    if (espressoPartLikely) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Espresso Machines',
        categoryDisplay: 'Espresso Machines',
        skip: true,
        skipReason: 'not_main_product',
        decisionNote: 'Coffee machine part / accessory',
      };
    }

    if (/\bespresso\b/i.test(t) && /\bmachine\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Espresso Machines',
        categoryDisplay: 'Espresso Machines',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Espresso machine',
      };
    }
    if (/\b(barista|cappuccino|latte|steam\s*wand|rancilio|commercial\s*coffee|E61)\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Espresso Machines',
        categoryDisplay: 'Espresso Machines',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Espresso café hardware keyword',
      };
    }
    if (/\bdual\s+boiler|single\s+boiler|heat\s+exchang|hx\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Espresso Machines',
        categoryDisplay: 'Espresso Machines',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Boiler terminology → espresso shelf',
      };
    }
    if (/\b(turkish|علاق|قهوة\s*تركية|electric\s+cezve|cezve|ibrik)\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Turkish Coffee Makers',
        categoryDisplay: 'Turkish Coffee Makers',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Turkish / cezve',
      };
    }
    if (/\b(capsule|capsules|dolce\s*gusto|nespresso|كبسول)\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Capsule Machines',
        categoryDisplay: 'Capsule Machines',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Capsule machine',
      };
    }
    if (/\b(drip|filter\s*coffee\s*maker)\b/i.test(t)) {
      return {
        categoryParent: 'Coffee Machines',
        subcategory: 'Drip Coffee Makers',
        categoryDisplay: 'Drip Coffee Makers',
        skip: false,
        skipReason: 'ok',
        decisionNote: 'Drip coffee maker',
      };
    }
    /* Default shelf for espresso category page — WooCommerce slug is authoritative */
    return {
      categoryParent: 'Coffee Machines',
      subcategory: 'Espresso Machines',
      categoryDisplay: 'Espresso Machines',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Espresso category listing — default espresso machine shelf',
    };
  }

  if (/\b(kitchen|food|digital|body)?\s*scale\b/i.test(t) || /ميزان/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Scales',
      categoryDisplay: 'Scales',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Scale',
    };
  }
  if (/\b(heater|heating)\b/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Heaters',
      categoryDisplay: 'Heaters',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Heater',
    };
  }
  if (/\bfan\b|مروحة/i.test(t)) {
    return {
      categoryParent: 'Small Appliances',
      subcategory: 'Fans',
      categoryDisplay: 'Fans',
      skip: false,
      skipReason: 'ok',
      decisionNote: 'Fan',
    };
  }

  return {
    categoryParent: 'Kitchen Appliances',
    subcategory: 'Food Preparation',
    categoryDisplay: 'Food Preparation',
    skip: true,
    skipReason: 'uncategorized',
    decisionNote: 'No confident kitchen keyword — manual review',
  };
}

function ka(sub: string, parent: 'Kitchen Appliances'): Omit<ElalfyClassifiedProduct, keyof ElalfyListingRow | 'canonicalUrl' | 'inferredBrand' | 'categorySlug'> {
  return {
    categoryParent: parent,
    subcategory: sub,
    categoryDisplay: sub,
    skip: false,
    skipReason: 'ok',
    decisionNote: `Kitchen keyword → ${sub}`,
  };
}

export function classifyElalfyProduct(
  row: ElalfyListingRow,
  sourceCategory: ElalfyCategorySlug,
): ElalfyClassifiedProduct {
  const canonicalUrl = canonicalizeElalfyProductUrl(row.productUrl);
  const inferredBrand = inferBrandFromTitle(row.title);
  let skip = false;
  let skipReason: ElalfySkipReason = 'ok';
  let decisionNote = '';
  let categoryParent = 'Kitchen Appliances';
  let subcategory = 'Food Preparation';
  let categoryDisplay = 'Food Preparation';

  if (!row.title?.trim()) {
    skip = true;
    skipReason = 'missing_title';
    decisionNote = 'No title';
  } else if (row.priceEgp == null || row.priceEgp <= 0) {
    skip = true;
    skipReason = 'missing_price';
    decisionNote = 'No price';
  } else if (!row.imageUrl?.trim()) {
    skip = true;
    skipReason = 'missing_image';
    decisionNote = 'No image';
  } else if (ACCESSORY_PATTERNS.test(row.title)) {
    skip = true;
    skipReason = 'accessory_or_spam';
    decisionNote = 'Blocked keyword';
  }

  if (!skip && sourceCategory === 'grinders') {
    const t = row.title.toLowerCase();
    const isCoffeeGrinder =
      /\b(grinder|mill|طاحونة|مطحنة|ترويب)\b/i.test(t)
      && !GRINDER_FALSE_POSITIVE.test(t)
      && !/\b(spare|filter\s*for|burr\s*set\s*only)\b/i.test(t);
    if (!isCoffeeGrinder) {
      skip = true;
      skipReason = 'not_coffee_grinder';
      decisionNote = 'Not classified as coffee grinder';
    } else {
      categoryParent = 'Coffee Machines';
      subcategory = 'Coffee Grinders';
      categoryDisplay = 'Coffee Grinders';
      decisionNote = 'Coffee grinder';
    }
  }

  if (!skip && (sourceCategory === 'kitchen-appliances' || sourceCategory === 'espresso-machines')) {
    const c = classifyEspressoKitchenTitle(row.title, sourceCategory);
    categoryParent = c.categoryParent;
    subcategory = c.subcategory;
    categoryDisplay = c.categoryDisplay;
    skip = c.skip;
    skipReason = c.skipReason;
    decisionNote = c.decisionNote;
  }

  const categorySlug = slugifyCatalogSegment(categoryDisplay);

  return {
    ...row,
    canonicalUrl,
    inferredBrand,
    categoryParent,
    subcategory,
    categoryDisplay,
    categorySlug,
    skip,
    skipReason,
    decisionNote,
  };
}

export function productStorageKey(classified: ElalfyClassifiedProduct): string {
  return slugKeyFromUrl(classified.canonicalUrl);
}

export function normalizeNameForDedupe(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 96);
}
