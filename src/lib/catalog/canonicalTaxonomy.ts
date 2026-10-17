/**
 * Client canonical catalog taxonomy for DB alignment, filters, and repair scripts.
 * Parent shelves are strict English labels persisted in category_parent / category / subcategory.
 */
import type { Product } from '@/types';

/** Slugs used in /products?category=<slug>&child=<slug> */
export type ParentShelfSlug =
  | 'coffee'
  | 'coffee-machines'
  | 'kitchen-appliances'
  | 'small-appliances'
  | 'personal-care'
  | 'health-care'
  | 'spare-parts';

export const CANONICAL_PARENTS: readonly string[] = [
  'Coffee',
  'Coffee Machines',
  'Kitchen Appliances',
  'Small Appliances',
  'Personal Care',
  'Health Care',
  'Spare Parts',
] as const;

export const PARENT_SLUG_TO_LABEL: Record<ParentShelfSlug, string> = {
  coffee: 'Coffee',
  'coffee-machines': 'Coffee Machines',
  'kitchen-appliances': 'Kitchen Appliances',
  'small-appliances': 'Small Appliances',
  'personal-care': 'Personal Care',
  'health-care': 'Health Care',
  'spare-parts': 'Spare Parts',
};

export const PARENT_LABEL_TO_SLUG: Record<string, ParentShelfSlug> = Object.fromEntries(
  Object.entries(PARENT_SLUG_TO_LABEL).map(([slug, label]) => [label.toLowerCase(), slug as ParentShelfSlug]),
) as Record<string, ParentShelfSlug>;

export const CANONICAL_CHILDREN_BY_PARENT: Record<string, readonly string[]> = {
  Coffee: [
    'Coffee Beans',
    'Ground Coffee',
    'Espresso Coffee',
    'Coffee Capsules',
    'Nespresso Capsules',
    'Dolce Gusto Capsules',
    'Turkish Coffee',
    'Instant Coffee',
    'Filter Coffee',
    'Coffee Accessories',
  ],
  'Coffee Machines': [
    'Espresso Machines',
    'Bean-to-Cup Machines',
    'Drip Coffee Makers',
    'Capsule Machines',
    'Coffee Grinders',
    'Milk Frothers',
    'Turkish Coffee Makers',
  ],
  'Kitchen Appliances': [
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
  'Small Appliances': [
    'Vacuum Cleaners',
    'Carpet Vacuum Cleaners',
    'Irons',
    'Steam Irons',
    'Garment Steamers',
    'Heaters',
    'Fans',
    'Scales',
    'Home Cleaning',
    'Accessories',
  ],
  'Personal Care': [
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
  'Health Care': [
    'Blood Pressure Monitors',
    'Massagers',
    'Health Scales',
    'Thermometers',
    'Nebulizers',
    'Medical Devices',
  ],
  'Spare Parts': [
    'Coffee Machine Parts',
    'Appliance Parts',
    'Filters',
    'Accessories',
    'Replacement Parts',
  ],
};

const NOisy_CAT_RE =
  /\b(?:banque\s*misr|installment|anniversary|campaign|new\s+year|\boffer\b|\boffers\b|\bbanks?\b|payment|unknown|raya|cafelax|im\s*zone|\bnbe\b|\bvalu\b|\baman\b|contact\b)\b/i;

function cleanBlob(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Slugify for URL/query matching */
export function slugifyTaxonomyLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Inverse: find child label from slug inside a parent shelf */
export function resolveChildLabelForParent(parentLabel: string, childSlugOrAll: string): string | null {
  if (!childSlugOrAll || childSlugOrAll === 'all') return null;
  const want = slugifyTaxonomyLabel(childSlugOrAll);
  const kids = CANONICAL_CHILDREN_BY_PARENT[parentLabel];
  if (!kids) return null;
  const hit = kids.find((k) => slugifyTaxonomyLabel(k) === want);
  return hit ?? null;
}

export function allChildSlugDefsForParent(parentLabel: string): { slug: string; labelEn: string }[] {
  const kids = CANONICAL_CHILDREN_BY_PARENT[parentLabel] ?? [];
  return kids.map((labelEn) => ({ slug: slugifyTaxonomyLabel(labelEn), labelEn }));
}

export const CHILD_TO_PARENT: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const parent of CANONICAL_PARENTS) {
    const kids = CANONICAL_CHILDREN_BY_PARENT[parent] ?? [];
    for (const c of kids) {
      m.set(c.toLowerCase(), parent);
    }
  }
  return m;
})();

export function normalizeCategoryLabel(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim();
  if (!t) return null;
  if (NOisy_CAT_RE.test(t)) return null;
  return t;
}

function mergeText(p: Pick<Product, 'name' | 'category' | 'subcategory'> & {
  categoryParent?: string | null;
  name_en?: string | null;
  brand?: string | null;
  model?: string | null;
  description?: string | null;
}): string {
  const nm = `${p.name_en ?? ''} ${p.name ?? ''}`;
  const rest = `${p.categoryParent ?? ''} ${p.category ?? ''} ${p.subcategory ?? ''} ${p.brand ?? ''} ${p.model ?? ''} ${p.description ?? ''}`;
  return cleanBlob(nm + ' ' + rest);
}

function pickCoffeeChild(text: string, currentChild: string | null): TaxonomyResult | null {
  if (/\b(?:nespresso)\b/.test(text) && /\b(?:capsule|pods|pod)\b/.test(text)) return { parent: 'Coffee', child: 'Nespresso Capsules' };
  if (/\b(?:dolce\s*gusto)\b/.test(text)) return { parent: 'Coffee', child: 'Dolce Gusto Capsules' };
  if (/\b(?:caffitaly|kimbo|segafredo|lavazza|kimbo\s*pods|caff(?:é|e)italy)\b/.test(text) && /\b(?:capsule|pod)\b/.test(text)) {
    return { parent: 'Coffee', child: 'Coffee Capsules' };
  }
  if (/\b(?:coffee\s*capsules?|coffee\s*pods|caffe\s*capsule)\b/.test(text) || (/\bcapsules?\b/.test(text) && /\b(?:coffee|caffe|caffè)\b/.test(text))) {
    return { parent: 'Coffee', child: 'Coffee Capsules' };
  }
  if (/\b(?:turkish\s*coffee|turk kahve)\b/.test(text) || /\btw\.?\s*fine\b/.test(text)) return { parent: 'Coffee', child: 'Turkish Coffee' };
  if (/\b(?:instant\s*coffee|\bsoluble\s*coffee|\bnescafe\b)\b/i.test(text) && /\b(?:instant|grams|sticks|coffee)\b/.test(text)) {
    return { parent: 'Coffee', child: 'Instant Coffee' };
  }
  if (/\bground\s*coffee\b/.test(text)) return { parent: 'Coffee', child: 'Ground Coffee' };
  if (/\b(?:espresso)(?:\s+(?:coffee|grind|grounds|blend))?\b/.test(text)) return { parent: 'Coffee', child: 'Espresso Coffee' };
  if (/\b(?:filter\s*coffee|\bdrip\b.*\bcoffee|coffee\s*fine\s*grind)\b/.test(text)) return { parent: 'Coffee', child: 'Filter Coffee' };
  if ((/\bcoffee\b/.test(text) && /\b(?:250g|500g|1kg|grams|kg\b|whole\s*bean|beans)\b/.test(text)) || /\bcoffee\s*beans\b/.test(text)) {
    return { parent: 'Coffee', child: 'Coffee Beans' };
  }
  if (/\b(?:milk\s*cleaner|descaler|coffee\s*funnel|tamper)\b/.test(text)) return { parent: 'Coffee', child: 'Coffee Accessories' };

  const normChild = currentChild?.toLowerCase() ?? '';
  const mapCoffee: Record<string, string | undefined> = {
    'coffee beans': 'Coffee Beans',
    capsules: 'Coffee Capsules',
    'ground coffee': 'Ground Coffee',
    'espresso coffee': 'Espresso Coffee',
    'turkish coffee': 'Turkish Coffee',
    'instant coffee': 'Instant Coffee',
    'filter coffee': 'Filter Coffee',
  };
  for (const [k, label] of Object.entries(mapCoffee)) {
    if (normChild.includes(k) && label) return { parent: 'Coffee', child: label };
  }
  return null;
}

export type TaxonomyResult = { parent: string; child: string };

function pickCoffeeMachines(text: string, currentCat: string, currentChild: string | null): TaxonomyResult | null {
  const all = `${text} ${currentCat}`.toLowerCase();
  const milkHit = /\b(?:milk\s*frother|frother)\b/i.test(all);
  const grinderCoffee = /\b(?:coffee\s*grinder|coffee\s*mill|grind(?:er)?\s*for\s*coffee)\b/i.test(all) && !/\b(?:meat|spice)\b/i.test(all);
  const meatGrinderHit = /\bmeat\s*grinder\b/i.test(all);

  if (grinderCoffee && !meatGrinderHit) return { parent: 'Coffee Machines', child: 'Coffee Grinders' };
  if (milkHit && !/\b(?:espresso|machine|coffee\s*maker)\b/i.test(all)) return { parent: 'Coffee Machines', child: 'Milk Frothers' };
  if (/\b(?:bean\s*to\s*cup|\bautomatic\s*coffee\b)\b/i.test(all)) return { parent: 'Coffee Machines', child: 'Bean-to-Cup Machines' };
  if (/\b(?:nespresso\s*mach|dolce\s*gusto\s*mach|capsule\s*mach|coffee\s*capsules?\s*mach|citi\s*&\s*z|vertuo)\b/i.test(all)) {
    return { parent: 'Coffee Machines', child: 'Capsule Machines' };
  }
  if (/\b(?:turkish\s*coffee\s*(?:maker|machine)|coffee\s*pot|electric\s*(?:cezve|ibrik)|\bcezve\b|\bokka\b|turk(?:ish)?\s*kahve\s*(?:maker|machine))\b/i.test(all)) {
    return { parent: 'Coffee Machines', child: 'Turkish Coffee Makers' };
  }
  if (/\bdrip\b/.test(all) && /\bcoffee\b/.test(all)) return { parent: 'Coffee Machines', child: 'Drip Coffee Makers' };
  if (/\b(?:espresso\s*mach(?:ine)?|coffee\s*mach(?:ine)?|coffee\s*maker|coffee\s*statio|barista|cappuccino|latte)\b/i.test(all)) {
    return { parent: 'Coffee Machines', child: 'Espresso Machines' };
  }
  const cc = (currentCat + ' ' + (currentChild ?? '')).toLowerCase();
  if (cc.includes('grinder') && cc.includes('coffee')) return { parent: 'Coffee Machines', child: 'Coffee Grinders' };
  return null;
}

function pickKitchen(text: string, currentCat: string): TaxonomyResult | null {
  const s = `${text} ${currentCat}`.toLowerCase();
  if (/\bair\s*fry\b|\bairfryer\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Air Fryers' };
  if (/\bmicrowave\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Microwaves' };
  if (/\btoaster\s*oven\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Ovens' };
  if (/\belectric\s*oven\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Electric Ovens' };
  if ((/\boven\b/.test(s) || /\bkitchen\s*oven\b/.test(s)) && !/\b(?:coffee|coffee\s*mach)\b/.test(s)) {
    return { parent: 'Kitchen Appliances', child: 'Ovens' };
  }
  if (/\bkettle\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Kettles' };
  if (/\bhand\s*blender\b/.test(s) || /\bimmersion\b.*\bblender\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Hand Blenders' };
  if (/\bblender\b/.test(s) && !/\bhand\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Blenders' };
  if (/\bstand\s*mixer\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Stand Mixers' };
  if (/\bhand\s*mixer\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Mixers' };
  if (/\b(?:mixer\b|dough\b)/.test(s) && /\bmixer\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Mixers' };
  if (/\bfood\s*processor\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Food Processors' };
  if (/\b(?:food\s*steamer|hot\s*plate|crepe\s*maker|pizza\s*maker)\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Food Preparation' };
  if (/\bchopper\b/.test(s) || /\bmulti\s*cook(er)?\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Food Preparation' };
  if (/\bmeat\s*grinder\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Meat Grinders' };
  if (/\bdeep\s*fry(er)?\b/.test(s) || (/\bfryer\b/.test(s) && !/\bair\b/.test(s))) return { parent: 'Kitchen Appliances', child: 'Fryers' };
  if (/\bgrill\b/.test(s) || /\bcountertop\s*gridd/.test(s) || /\bsandwich\b.*\bmaker\b/.test(s)) {
    return { parent: 'Kitchen Appliances', child: /\b(?:sandwich|panini)\b/.test(s) ? 'Sandwich Makers' : 'Grills' };
  }
  if (/\bwaffle\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Waffle Makers' };
  if (/\bjuicer\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Juicers' };
  if (/\b(?:water\s*dispenser|\bcooling\s*&\s*heating\b)\b/.test(s) || /\bhot\s*&\s*cold\s*&\s*normal\b/.test(s)) {
    return { parent: 'Kitchen Appliances', child: 'Water Dispensers' };
  }
  if (/\btoaster\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Toasters' };
  if (/\brice\s*cooker\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Rice Cookers' };
  if (/\b(?:ice\s*maker|ice\s*machi)\b/.test(s)) return { parent: 'Kitchen Appliances', child: 'Kitchen Machines' };
  if (/\bkitchen\s*scale\b|digital\s*kitchen\b.*\bscale\b/.test(s)) return { parent: 'Small Appliances', child: 'Scales' };

  /* legacy importer labels */
  if (/\bkitchen\s*machi\b|\bkitchen\b.*machine/.test(s)) return { parent: 'Kitchen Appliances', child: 'Kitchen Machines' };

  const catFlat = cleanBlob(currentCat);
  const kitchenLeaves: Record<string, string | undefined> = {
    kettle: 'Kettles',
    microwaves: 'Microwaves',
    microwave: 'Microwaves',
    ovens: 'Ovens',
    'air fryer': 'Air Fryers',
    blenders: 'Blenders',
    'food processor': 'Food Processors',
    choppers: 'Food Preparation',
  };
  for (const [k, child] of Object.entries(kitchenLeaves)) if (catFlat.includes(k) && child) return { parent: 'Kitchen Appliances', child };

  return null;
}

function pickSmallApps(text: string, currentCat: string): TaxonomyResult | null {
  const s = `${text} ${currentCat}`.toLowerCase();
  if (/\bcarpet\s*vacuum\b|\b(?:canister|stick)\s*vacuum\b/.test(s)) return { parent: 'Small Appliances', child: 'Carpet Vacuum Cleaners' };
  if (/\b(?:vacuum|hoover)\b/i.test(s) && /\b(?:cleaner|carpet|canister)\b/i.test(s)) return { parent: 'Small Appliances', child: 'Vacuum Cleaners' };
  if (/\bvacuum\b/.test(s)) return { parent: 'Small Appliances', child: 'Vacuum Cleaners' };
  if (/\bsteam\s*iron\b/.test(s)) return { parent: 'Small Appliances', child: 'Steam Irons' };
  if (/\b(?:garment\s*steam|steamer\b)/.test(s) && /\bsteam\b|\bsteam(er)?\b/.test(s)) return { parent: 'Small Appliances', child: 'Garment Steamers' };
  if (/\bsteam\s*iron\b|\bsteam\s*statio\b|\bpressing\b/.test(s)) return { parent: 'Small Appliances', child: 'Steam Irons' };
  if ((/\biron\b/.test(s) || /\bsteam\s*statio\b/.test(s)) && !/\bwaffle\b|\bsandwich\b/.test(s)) return { parent: 'Small Appliances', child: 'Irons' };
  if (/\b(?:halogen\s*heat|radiant\s*heat|electric\s*heater|radiator\s*heat)\b/.test(s)) return { parent: 'Small Appliances', child: 'Heaters' };
  if (/\bheater\b/.test(s)) return { parent: 'Small Appliances', child: 'Heaters' };
  if (/\b(?:stand\s*fan|ceiling\s*fan|mount\s*fan|ventilat)\b/i.test(s) || /\bfan\b/i.test(s) && /\b(?:stand|ceiling|wall)\b/i.test(s)) {
    return { parent: 'Small Appliances', child: 'Fans' };
  }
  if ((/\bfan\b/.test(s) && !/\b(?:hair\s*dry|beauty\s*hair)\b/.test(s))) return { parent: 'Small Appliances', child: 'Fans' };
  if (/\b(?:luggage|bag)\s*scale\b/.test(s)) return { parent: 'Small Appliances', child: 'Scales' };

  /* body/bathroom scale */
  if (/\bdigital\b.*(?:body|kitchen)\s*scale|\b(?:bathroom|personal|body)\s*scale\b/.test(s)) {
    /* kitchen scale heuristic */
    if (/\bkitchen\b/.test(s)) return { parent: 'Small Appliances', child: 'Scales' };
    return { parent: 'Health Care', child: 'Health Scales' };
  }
  const catFlat = cleanBlob(currentCat);
  const smallLeaves: Record<string, string | undefined> = {
    irons: 'Irons',
    'steam iron': 'Steam Irons',
    'canister vacuum cleaners': 'Carpet Vacuum Cleaners',
    'drum vacuum': 'Vacuum Cleaners',
    'stick vacuum': 'Vacuum Cleaners',
    heaters: 'Heaters',
    'stand fans': 'Fans',
  };
  for (const [k, child] of Object.entries(smallLeaves)) if (catFlat.includes(k) && child) return { parent: 'Small Appliances', child };
  return null;
}

function pickPersonal(text: string, currentCat: string): TaxonomyResult | null {
  const s = `${text} ${currentCat}`.toLowerCase();
  if (/\b(?:ipl\b|hair\s*removal\s*ipl)\b/.test(s)) return { parent: 'Personal Care', child: 'IPL Devices' };
  if (/\btrimmer\b/.test(s) && !/\b(?:hedge)\b/i.test(s)) return { parent: 'Personal Care', child: 'Trimmers' };
  if (/\b(?:shaver|shaving\b|electric\s*razor|foil\s*sha)\b/i.test(s)) return { parent: 'Personal Care', child: 'Shavers' };
  if (/\b(?:hair\s*dry|blow\s*dry|dry\s*care\b)\b/i.test(s)) return { parent: 'Personal Care', child: 'Hair Dryers' };
  if (/\bhair\s*styler\b|\bstain\s*hair\b|\bstair\b.*straight/.test(s) || /\b(?:curler|curl\b)\b.*\bhair\b/.test(s)) {
    return { parent: 'Personal Care', child: 'Hair Stylers' };
  }
  if (/\b(?:hair\s*straight|flat\s*iron)\b/i.test(s) && /\b(?:hair|cabello)\b/i.test(s)) return { parent: 'Personal Care', child: 'Hair Straighteners' };
  if (/\bepilator\b|\b(?:epilate|wax)\b/i.test(s)) return { parent: 'Personal Care', child: 'Epilators' };
  if (/\b(?:electric\s*toothbrush|water\s*floss|oral\b)\b/i.test(s)) return { parent: 'Personal Care', child: 'Oral Care' };
  if (/\b(?:for\s*men|mens\s+groom|\bgrooming\b)\b/i.test(s) && /\b(?:trim|shav|beard|razor)\b/i.test(s)) {
    return { parent: 'Personal Care', child: 'Men Grooming' };
  }
  if (/\b(?:for\s*women|\bwomen\b)\b/i.test(s) && !/\bvacuum\b/.test(s)) return { parent: 'Personal Care', child: 'Women Personal Care' };
  const cf = cleanBlob(currentCat);
  if (/hair\s*dry|\bdry.?care\b/.test(cf)) return { parent: 'Personal Care', child: 'Hair Dryers' };
  if (/hair\s*straight|straightener\b/.test(cf)) return { parent: 'Personal Care', child: 'Hair Straighteners' };
  if (/hair\s*styler|styler\b/.test(cf)) return { parent: 'Personal Care', child: 'Hair Stylers' };
  if (/for\s+men/.test(cf)) return { parent: 'Personal Care', child: 'Men Grooming' };
  if (/for\s+women|\bwomen\b.*care/.test(cf)) return { parent: 'Personal Care', child: 'Women Personal Care' };

  return null;
}

function pickHealth(text: string, currentCat: string): TaxonomyResult | null {
  const s = `${text} ${currentCat}`.toLowerCase();
  if (/\b(?:blood\s*pressure|\bbp\b.*monitor|\bautomated\b.*tensi)\b/.test(s)) return { parent: 'Health Care', child: 'Blood Pressure Monitors' };
  if (/\b(?:massage(?:r|gun)?|pulse\s*sense)\b/.test(s)) return { parent: 'Health Care', child: 'Massagers' };
  if (/\b(?:nebuliser|nebulizer)\b/.test(s)) return { parent: 'Health Care', child: 'Nebulizers' };
  if (/\b(?:thermometer|\btemp(erature)?)\b/i.test(s) && /\b(?:body|forehead)\b/i.test(s)) return { parent: 'Health Care', child: 'Thermometers' };
  if ((/\bglucom\b|medical\b|\btherapy\b/).test(s) && /\b(?:device|equipment)\b/.test(s)) return { parent: 'Health Care', child: 'Medical Devices' };

  /* kitchen scale routed earlier; health scales */
  if (/\bdigital\b.*(?:body|kitchen)\s*scale/.test(s) && !/\bkitchen\b/.test(s)) return { parent: 'Health Care', child: 'Health Scales' };
  if (/\bkitchen\b.*scale\b/.test(s)) return { parent: 'Small Appliances', child: 'Scales' };

  const cf = cleanBlob(currentCat);
  if (/scale\b/.test(cf) && /digital\b.*kitchen/.test(s)) return { parent: 'Small Appliances', child: 'Scales' };
  return null;
}

function pickSpare(text: string, currentCat: string): TaxonomyResult | null {
  const s = `${text} ${currentCat}`.toLowerCase();
  if (/\b(?:ground\s*coffee|whole\s*beans?|coffee\s*beans?|coffee\s*capsules?|turkish\s*coffee|instant\s*coffee|espresso\s*coffee)\b/.test(s)) {
    return null;
  }
  if (/\b(?:coffee\s*maker|filter\s*coffee\s*maker|drip\s*coffee)\b/.test(s)) return null;
  if (/\bcoffee\b.*(?:part|filter\b.*(?:water|paper)|replacement.*filter)/.test(s)) return { parent: 'Spare Parts', child: 'Coffee Machine Parts' };
  if (/spare\b|قطع\b|replacement\b.*\b(?:part|kit)\b|\b(parts|قطع\s*غيار)\b/.test(s)) {
    return { parent: 'Spare Parts', child: 'Replacement Parts' };
  }
  if (/\bfilters?\b/i.test(s) && /\b(?:water|coffee|dust)\b/i.test(s)) return { parent: 'Spare Parts', child: 'Filters' };

  const cf = cleanBlob(currentCat);
  if (/spare|^parts?$|قطع\s*غيار/.test(cf)) return { parent: 'Spare Parts', child: 'Accessories' };
  return null;
}

function remapExistingParents(parentRaw: string, childRaw: string | null): TaxonomyResult | null {
  const trimmed = (parentRaw ?? '').trim();
  const pnOpt = trimmed ? normalizeCategoryLabel(trimmed) : null;
  if (!trimmed || !pnOpt) return null;
  const pn = pnOpt;
  const cn = childRaw ? normalizeCategoryLabel(childRaw) : null;
  /* exact canonical parent */
  if ((CANONICAL_PARENTS as readonly string[]).includes(pn)) {
    const kids = CANONICAL_CHILDREN_BY_PARENT[pn];
    const wantChild = cn && kids.some((x) => x.toLowerCase() === cn!.toLowerCase()) ? cn! : normalizeChildUnderParent(pn, cn ?? '');
    return { parent: pn, child: wantChild ?? kids[0] ?? pn };
  }
  const plc = pn.toLowerCase();
  /* legacy parent strings */
  if (plc.includes('coffee machine')) {
    const childGuess = remapLegacyCoffeeMachChild(plc + ' ' + (cn ?? '').toLowerCase()) ?? mappedChildForCoffeeMachines(cn);
    return { parent: 'Coffee Machines', child: childGuess ?? 'Espresso Machines' };
  }

  if (plc.includes('kitchen') || plc.includes('countertop')) {
    const c = remapKitchenChildLegacy(cn);
    return { parent: 'Kitchen Appliances', child: c ?? 'Food Preparation' };
  }
  if (plc.includes('small') || plc.includes('home appliance')) {
    const c = remapSmallChildLegacy(cn);
    return { parent: 'Small Appliances', child: c ?? 'Accessories' };
  }
  if (plc.includes('personal') || plc.includes('women') || plc.includes('men') && plc.includes('groom')) {
    const ch = remapPersonalChildLegacy(cn);
    return { parent: 'Personal Care', child: ch ?? 'Personal Care' };
  }
  if (plc.includes('health')) {
    const ch = remapHealthChildLegacy(cn);
    return { parent: 'Health Care', child: ch ?? 'Medical Devices' };
  }
  if (plc.includes('coffee') && !plc.includes('machine')) {
    const ch = remapCoffeeChildLegacy(cn);
    return { parent: 'Coffee', child: ch ?? 'Coffee Beans' };
  }
  const slugGuess = PARENT_LABEL_TO_SLUG[pn.trim().toLowerCase()];
  if (slugGuess) {
    const parentLabel = PARENT_SLUG_TO_LABEL[slugGuess];
    const chGuess = remapChildHintForSlug(slugGuess, cn, plc);
    return { parent: parentLabel, child: chGuess ?? (CANONICAL_CHILDREN_BY_PARENT[parentLabel]?.[0] ?? 'Misc') };
  }
  if (cn && CHILD_TO_PARENT.has(cn.toLowerCase())) {
    const pr = CHILD_TO_PARENT.get(cn.toLowerCase())!;
    return { parent: pr, child: canonicalizeChild(pr, cn) ?? cn };
  }
  return null;
}

function remapChildHintForSlug(
  slugGuess: ParentShelfSlug,
  cn: string | null,
  parentBlob: string,
): string | null {
  if (slugGuess === 'coffee-machines') return mappedChildForCoffeeMachines(cn) ?? remapLegacyCoffeeMachChild(parentBlob);
  if (slugGuess === 'kitchen-appliances') return remapKitchenChildLegacy(cn);
  if (slugGuess === 'small-appliances') return remapSmallChildLegacy(cn);
  if (slugGuess === 'coffee') return remapCoffeeChildLegacy(cn);
  return cn ? canonicalizeChild(PARENT_SLUG_TO_LABEL[slugGuess], cn) : null;
}

function canonicalizeChild(parent: string, raw: string | null): string | null {
  if (!raw) return null;
  const kids = CANONICAL_CHILDREN_BY_PARENT[parent];
  const hit = kids.find((x) => x.toLowerCase() === raw.trim().toLowerCase());
  return hit ?? null;
}

function remapLegacyCoffeeMachChild(blob: string): string | null {
  if (/grinder/.test(blob) && !/meat/.test(blob)) return 'Coffee Grinders';
  if (/bean.*cup|\bautomatic\b/.test(blob)) return 'Bean-to-Cup Machines';
  if (/drip|\bfilter\s*maker/.test(blob)) return 'Drip Coffee Makers';
  if (/capsule|nespresso|dolce\s*gusto/.test(blob)) return 'Capsule Machines';
  if (/frother|foam/.test(blob)) return 'Milk Frothers';
  if (/turkish|cezve|ibrik|okka/.test(blob)) return 'Turkish Coffee Makers';
  if (/mach|mak|coffee\s*mach/.test(blob)) return 'Espresso Machines';
  return null;
}

function mappedChildForCoffeeMachines(cn: string | null): string | null {
  if (!cn) return null;
  const b = cn.toLowerCase();
  const mapLegacy: Record<string, string | undefined> = {
    grinder: 'Coffee Grinders',
    'coffee grinder': 'Coffee Grinders',
    'espresso machines': 'Espresso Machines',
    capsule: 'Capsule Machines',
    'coffee machines': 'Espresso Machines',
    'delonghi coffee machine': 'Espresso Machines',
    'arzum coffee machine': 'Espresso Machines',
  };
  for (const [k, ch] of Object.entries(mapLegacy)) if (b.includes(k) && ch) return ch;
  return remapLegacyCoffeeMachChild(b);
}

function remapKitchenChildLegacy(cn: string | null): string | null {
  if (!cn) return null;
  const b = cn.toLowerCase();
  const mapLegacy: Record<string, string | undefined> = {
    'air fryer': 'Air Fryers',
    kettles: 'Kettles',
    kettle: 'Kettles',
    microwave: 'Microwaves',
    microwaves: 'Microwaves',
    ovens: 'Ovens',
    blender: 'Blenders',
    choppers: 'Food Preparation',
    juicers: 'Juicers',
    'hand blender': 'Hand Blenders',
    'stand mixer': 'Stand Mixers',
    grills: 'Grills',
    'electric grill': 'Grills',
  };
  for (const [k, ch] of Object.entries(mapLegacy)) if (b.includes(k) && ch) return ch;
  return canonicalizeChild('Kitchen Appliances', cn);
}

function remapSmallChildLegacy(cn: string | null): string | null {
  if (!cn) return null;
  const b = cn.toLowerCase();
  const mapLegacy: Record<string, string | undefined> = {
    vacuum: 'Vacuum Cleaners',
    'vacuum cleaners': 'Vacuum Cleaners',
    iron: 'Irons',
    'steam iron': 'Steam Irons',
    heaters: 'Heaters',
    fan: 'Fans',
  };
  for (const [k, ch] of Object.entries(mapLegacy)) if (b.includes(k) && ch) return ch;
  return canonicalizeChild('Small Appliances', cn);
}

function remapPersonalChildLegacy(cn: string | null): string | null {
  if (!cn) return null;
  return canonicalizeChild('Personal Care', cn) ?? (cn.includes('Dry') ? 'Hair Dryers' : null);
}

function remapHealthChildLegacy(cn: string | null): string | null {
  if (!cn) return null;
  return canonicalizeChild('Health Care', cn);
}

function remapCoffeeChildLegacy(cn: string | null): string | null {
  if (!cn) return null;
  const b = cn.toLowerCase();
  const mapLegacy: Record<string, string | undefined> = {
    coffee: 'Coffee Beans',
    capsule: 'Coffee Capsules',
    beans: 'Coffee Beans',
    espresso: 'Espresso Coffee',
  };
  for (const [k, ch] of Object.entries(mapLegacy)) if (b.includes(k) && ch) return canonicalizeChild('Coffee', ch) ?? ch;
  return canonicalizeChild('Coffee', cn);
}

function normalizeChildUnderParent(parent: string, raw: string): string | null {
  if (!raw?.trim()) return null;
  const byExact = canonicalizeChild(parent, raw);
  if (byExact) return byExact;
  if (CHILD_TO_PARENT.get(raw.toLowerCase()) === parent) {
    const kids = CANONICAL_CHILDREN_BY_PARENT[parent] ?? [];
    return kids.find((x) => x.toLowerCase() === raw.trim().toLowerCase()) ?? null;
  }
  return null;
}

/**
 * Canonical classification for storefront + repair scripts.
 */
export function classifyProductToTaxonomy(product: Partial<Product> & { description?: string | null }): TaxonomyResult {
  const nm = (product.name ?? '').trim();
  const nameEn = (product.name_en ?? '').trim();
  const cat = normalizeCategoryLabel(product.category ?? '') ?? '';
  const sub = normalizeCategoryLabel(product.subcategory ?? '') ?? '';
  const cppRaw = (product.categoryParent ?? '').trim();
  const cpp = normalizeCategoryLabel(cppRaw.length ? cppRaw : null) ?? '';
  const text = mergeText({
    ...product,
    name: `${nm} ${nameEn}`,
    category: cat,
    subcategory: sub,
    categoryParent: cpp,
    description: product.description ?? '',
  });
  const productNameOnly = cleanBlob(`${nm} ${nameEn}`);

  if (/\bmeat\s*grinder\b/i.test(`${nm} ${nameEn}`)) {
    return coerceNoParentChildEqual({ parent: 'Kitchen Appliances', child: 'Meat Grinders' });
  }
  if (/\b(?:instant\s*water\s*heater|gas\s*water\s*heater|electric\s*water\s*heater)\b/i.test(`${nm} ${nameEn}`)) {
    return coerceNoParentChildEqual({ parent: 'Small Appliances', child: 'Heaters' });
  }
  if (/\bsteam\s*iron\b/i.test(`${nm} ${nameEn}`) && !/\b(?:milk\s*frother|coffee\s*maker|turkish\s*coffee)\b/i.test(`${nm} ${nameEn}`)) {
    return coerceNoParentChildEqual({ parent: 'Small Appliances', child: 'Steam Irons' });
  }
  if (/\b(?:thermometer|digital\s*thermometer)\b/i.test(`${nm} ${nameEn}`)) {
    return coerceNoParentChildEqual({ parent: 'Health Care', child: 'Thermometers' });
  }

  const spareEarly = /\b(?:ground\s*coffee|whole\s*beans?|coffee\s*beans?|coffee\s*capsules?|turkish\s*coffee|instant\s*coffee|espresso\s*coffee|coffee\s*maker|espresso\s*machine)\b/.test(productNameOnly)
    ? null
    : pickSpare(text, cat);
  if (spareEarly) return coerceNoParentChildEqual(spareEarly);

  const nameLooksCoffeeConsumable = /\b(?:coffee|caff[eè]|beans?|capsules?|pods?|ground|espresso|turkish|nescafe|lavazza|illy|kimbo|segafredo|movenpick|mövenpick|starbucks|davidoff)\b/.test(productNameOnly);
  const nameLooksCoffeeEquipment = /\b(?:maker|machine|grinder|frother|coffee\s*pot|cezve|ibrik|okka)\b/.test(productNameOnly);
  const nameLooksPackagedCoffee = !nameLooksCoffeeEquipment
    && /\b(?:250g|500g|1kg|grams?|kg\b|capsules?|pods?|ground\s*coffee|whole\s*beans?|coffee\s*beans?|instant\s*coffee|turkish\s*coffee)\b/.test(productNameOnly);

  let hit: TaxonomyResult | null = nameLooksPackagedCoffee ? null : pickCoffeeMachines(text, cat, sub);
  if (!hit && !nameLooksPackagedCoffee && !(/\b(?:250g|1kg|coffee\s*bags|coffee\s*sachet)\b/.test(text))) {
    hit = pickCoffeeMachines(text, `${cat}`, cat);
  }
  if (!hit && nameLooksCoffeeConsumable) hit = pickCoffeeChild(text, sub) ?? pickCoffeeChild(text, cat);
  if (!hit) hit = pickKitchen(text, cat);
  /* override: kitchen cues override bad small-parent for air fryer etc */
  if (!hit) hit = pickSmallApps(text, cat);
  if (!hit) hit = pickPersonal(text, cat);
  if (!hit) hit = pickHealth(text, cat);
  if (!hit) hit = pickCoffeeMachines(text, cat, sub); /* drip second pass */
  if (!hit && pickSpare(text, cat)) return coerceNoParentChildEqual(pickSpare(text, cat)!);

  if (!hit) {
    hit = remapExistingParents((cppRaw || cpp).trim(), sub || cat);
  }
  if (!hit && cat && CHILD_TO_PARENT.has(cat.toLowerCase())) {
    const pr = CHILD_TO_PARENT.get(cat.toLowerCase())!;
    const chChild = [...(CANONICAL_CHILDREN_BY_PARENT[pr] ?? [])].find((x) => x.toLowerCase() === cat.toLowerCase())
      ?? cat;
    hit = coerceNoParentChildEqual({ parent: pr, child: chChild });
  }

  if (!hit) hit = { parent: 'Kitchen Appliances', child: 'Food Preparation' };

  return coerceNoParentChildEqual(hit);
}

/** Avoid child label literally equal broad parent shelf name unless allowed */
function coerceNoParentChildEqual(t: TaxonomyResult): TaxonomyResult {
  if (t.parent === t.child) {
    const kids = [...(CANONICAL_CHILDREN_BY_PARENT[t.parent] ?? [])];
    const alt = kids.find((k) => k !== t.parent) ?? kids[0] ?? 'Misc';
    return { ...t, child: alt };
  }
  return t;
}

export function retailNavSlugsInOrder(): { slug: ParentShelfSlug }[] {
  return (Object.keys(PARENT_SLUG_TO_LABEL) as ParentShelfSlug[]).map((slug) => ({ slug }));
}
