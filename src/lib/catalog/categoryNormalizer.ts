export type NormalizedCategory = {
  parent: string;
  child: string;
};

/** Child labels routed to Small Appliances storefront slug (kitchen items belong under Kitchen Appliances in DB canonical taxonomy). */
export const SMALL_APPLIANCE_CHILD_LABELS = new Set<string>([
  'Vacuum Cleaners',
  'Carpet Vacuum Cleaners',
  'Irons',
  'Steam Irons',
  'Garment Steamers',
  'Heaters',
  'Fans',
  'Scales',
  'Home Cleaning',
  'Home Appliance Accessories',
  'Small Appliances',
]);

export const PERSONAL_CARE_CHILD_LABELS = new Set<string>([
  'Hair Dryers',
  'Hair Straighteners',
  'Hair Stylers',
  'Men Grooming',
  'Personal Care',
  'Women Personal Care',
  'Epilators',
]);

export const HEALTH_CARE_CHILD_LABELS = new Set<string>([
  'Health Care',
  'Massagers',
  'Wellness',
  'Blood Pressure Monitors',
  'Medical Devices',
  'Health Scales',
  'Thermometers',
  'Nebulizers',
]);

const PARENTS = [
  'Coffee',
  'Coffee Machines',
  'Small Appliances',
  'Kitchen Appliances',
  'Personal Care',
  'Health Care',
  'Spare Parts',
] as const;

const MARKETING_TOKENS = [
  'offer',
  'sale',
  'ramadan',
  'anniversary',
  'new year',
  'black friday',
  'summer',
  'bundle',
];

function clean(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasAny(text: string, tokens: string[]): boolean {
  return tokens.some((token) => text.includes(token));
}

function choose(parent: (typeof PARENTS)[number], child: string): NormalizedCategory {
  return { parent, child };
}

export function normalizeCatalogCategory(input: {
  category?: string | null;
  subcategory?: string | null;
  name?: string | null;
}): NormalizedCategory {
  const category = clean(input.category ?? '');
  const subcategory = clean(input.subcategory ?? '');
  const name = clean(input.name ?? '');
  const source = `${category} ${subcategory} ${name}`.trim();

  if (hasAny(source, ['spare part', 'spare parts', 'parts', 'قطع غيار'])) {
    return choose('Spare Parts', 'Spare Parts');
  }

  if (hasAny(source, ['capsule', 'coffee capsule'])) {
    return choose('Coffee', 'Capsules');
  }

  if (hasAny(source, ['coffee bean', 'beans'])) {
    return choose('Coffee', 'Coffee Beans');
  }

  if (hasAny(source, ['espresso coffee'])) {
    return choose('Coffee', 'Espresso Coffee');
  }

  if (hasAny(source, ['espresso machine'])) {
    return choose('Coffee Machines', 'Espresso Machines');
  }

  if (hasAny(source, ['coffee machine', 'coffee maker'])) {
    return choose('Coffee Machines', 'Coffee Machines');
  }

  if (hasAny(source, ['air fryer', 'airfryer'])) {
    return choose('Kitchen Appliances', 'Air Fryers');
  }

  if (hasAny(source, ['microwave'])) {
    return choose('Kitchen Appliances', 'Microwaves');
  }

  if (hasAny(source, ['oven', 'toaster oven']) && !hasAny(source, ['coffee'])) {
    return choose('Kitchen Appliances', 'Ovens');
  }

  if (hasAny(source, ['grill', 'griddle', 'sandwich maker'])) {
    return choose('Kitchen Appliances', 'Grills');
  }

  if (hasAny(source, ['deep fryer', 'fryer'])) {
    return choose('Kitchen Appliances', 'Fryers');
  }

  if (hasAny(source, ['kettle'])) {
    return choose('Kitchen Appliances', 'Kettles');
  }

  if (hasAny(source, ['hand blender'])) {
    return choose('Kitchen Appliances', 'Hand Blenders');
  }

  if (hasAny(source, ['blender'])) {
    return choose('Kitchen Appliances', 'Blenders');
  }

  if (hasAny(source, ['food processor', 'chopper', 'processor'])) {
    return choose('Kitchen Appliances', 'Food Preparation');
  }

  if (hasAny(source, ['meat grinder']) || (hasAny(source, ['grinder']) && !hasAny(source, ['coffee grinder']))) {
    return choose('Kitchen Appliances', 'Food Preparation');
  }

  if (hasAny(source, ['mixer', 'hand mixer'])) {
    return choose('Kitchen Appliances', 'Mixers');
  }

  if (hasAny(source, ['vacuum', 'carpet vacuum'])) {
    return choose('Small Appliances', 'Vacuum Cleaners');
  }

  if (hasAny(source, ['water dispenser'])) {
    return choose('Small Appliances', 'Water Dispensers');
  }

  if (hasAny(source, ['heater'])) {
    return choose('Small Appliances', 'Heaters');
  }

  if (hasAny(source, ['hair dryer'])) {
    return choose('Personal Care', 'Hair Dryers');
  }

  if (hasAny(source, ['hair styler', 'curler'])) {
    return choose('Personal Care', 'Hair Stylers');
  }

  if (hasAny(source, ['hair straightener'])) {
    return choose('Personal Care', 'Hair Straighteners');
  }

  if (hasAny(source, ['epilator', 'epilation'])) {
    return choose('Personal Care', 'Epilators');
  }

  if (hasAny(source, ['for men', 'men grooming', 'shaver', 'trimmer', 'electric razor'])) {
    return choose('Personal Care', 'Men Grooming');
  }

  if (hasAny(source, ['for women', 'women personal'])) {
    return choose('Personal Care', 'Women Personal Care');
  }

  if (hasAny(source, ['scale', 'weighing', 'bathroom scale', 'body scale'])) {
    return choose('Health Care', 'Scales');
  }

  if (hasAny(source, ['blood pressure', 'bp monitor'])) {
    return choose('Health Care', 'Blood Pressure Monitors');
  }

  if (hasAny(source, ['ipl'])) {
    return choose('Health Care', 'IPL');
  }

  if (hasAny(source, ['massager', 'massage gun', 'massage'])) {
    return choose('Health Care', 'Massagers');
  }

  if (hasAny(source, ['health', 'beauty'])) {
    return choose('Health Care', 'Health Care');
  }

  if (hasAny(source, MARKETING_TOKENS)) {
    return choose('Small Appliances', 'Small Appliances');
  }

  if (category.includes('kitchen')) return choose('Kitchen Appliances', 'Kitchen Appliances');
  if (category.includes('coffee')) return choose('Coffee', 'Coffee');
  if (category.includes('care')) return choose('Personal Care', 'Personal Care');
  return choose('Small Appliances', 'Small Appliances');
}

export function slugifyCatalogSegment(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Match a product row to a sidebar / URL category slug when DB categories and product.category text disagree
 * (e.g. parent slug `small-appliances` vs product.category "Kettles").
 */
export function productMatchesCategorySlug(
  fields: {
    category?: string | null;
    categoryAr?: string | null;
    subcategory?: string | null;
    name?: string | null;
    name_en?: string | null;
    categorySlug?: string | null;
  },
  slug: string,
): boolean {
  const slugNorm = slugifyCatalogSegment(slug);
  if (!slugNorm) return false;

  const normalized = normalizeCatalogCategory({
    category: fields.category,
    subcategory: fields.subcategory,
    name: fields.name ?? fields.name_en,
  });

  const primaryName = (fields.name ?? fields.name_en ?? '').toLowerCase();
  const catBlob = `${fields.category ?? ''} ${fields.categoryAr ?? ''} ${fields.subcategory ?? ''} ${primaryName}`.toLowerCase();

  if (fields.categorySlug && slugifyCatalogSegment(fields.categorySlug) === slugNorm) return true;
  if (slugifyCatalogSegment(normalized.child) === slugNorm) return true;
  if (slugifyCatalogSegment(normalized.parent) === slugNorm) return true;

  const parent = normalized.parent;
  const child = normalized.child;

  const matchSmallAppliances = () =>
    parent === 'Small Appliances' || SMALL_APPLIANCE_CHILD_LABELS.has(child);

  const matchKitchenAppliances = () => parent === 'Kitchen Appliances';

  const matchCoffeeMachines = () =>
    parent === 'Coffee Machines' || child === 'Coffee Machines' || child === 'Espresso Machines';

  const matchCoffeeConsumables = () =>
    parent === 'Coffee'
    || ['Coffee Beans', 'Espresso Coffee', 'Coffee Capsules', 'Nespresso Capsules', 'Dolce Gusto Capsules', 'Coffee'].includes(
      child,
    );

  const matchPersonalCare = () =>
    parent === 'Personal Care' ||
    PERSONAL_CARE_CHILD_LABELS.has(child) ||
    /\b(trimmer|shaver|shaving|grooming|epilator|epilat)\b/i.test(catBlob);

  const matchHealthCare = () =>
    parent === 'Health Care' ||
    HEALTH_CARE_CHILD_LABELS.has(child) ||
    /\b(scale|scales|massager|massage|health care|oral care|thermometer|bp monitor|blood pressure)\b/i.test(catBlob);

  const matchSpareParts = () => parent === 'Spare Parts' || child === 'Spare Parts';

  switch (slugNorm) {
    case 'small-appliances':
      return matchSmallAppliances();
    case 'kitchen-appliances':
      return matchKitchenAppliances();
    case 'coffee-machines':
    case 'espresso-machines':
      return matchCoffeeMachines();
    case 'coffee':
    case 'coffee-beans':
    case 'capsules':
      return matchCoffeeConsumables();
    case 'personal-care':
      return matchPersonalCare();
    case 'health-care':
    case 'health-and-beauty':
      return matchHealthCare();
    case 'spare-parts':
    case 'spare-parts-and-accessories':
      return matchSpareParts();
    case 'air-fryers':
      return child === 'Air Fryers' || slugifyCatalogSegment(fields.category ?? '') === 'air-fryers';
    case 'kettles':
      return child === 'Kettles';
    case 'food-preparation':
      return child === 'Food Preparation' || child === 'Blenders' || child === 'Hand Blenders' || child === 'Mixers';
    case 'mixers':
      return child === 'Mixers';
    case 'microwaves':
      return child === 'Microwaves' || /\bmicrowave\b/i.test(catBlob);
    case 'ovens':
      return child === 'Ovens' || /\boven\b/i.test(catBlob);
    case 'grills':
    case 'electric-grills':
      return child === 'Grills' || /\bgrill\b/i.test(catBlob);
    case 'fryers':
    case 'deep-fryers':
      return child === 'Fryers' || /\bfryer\b/i.test(catBlob);
    case 'blenders':
      return child === 'Blenders';
    case 'hand-blenders':
      return child === 'Hand Blenders';
    case 'vacuum-cleaners':
      return child === 'Vacuum Cleaners';
    case 'hair-dryers':
      return child === 'Hair Dryers';
    case 'hair-stylers':
      return child === 'Hair Stylers';
    case 'hair-straighteners':
      return child === 'Hair Straighteners';
    case 'trimmers-shavers':
    case 'shavers-trimmers':
      return child === 'Men Grooming' || /\b(trimmer|shaver|razor)\b/i.test(catBlob);
    case 'blood-pressure-monitors':
      return child === 'Blood Pressure Monitors' || /\bblood pressure\b/i.test(catBlob);
    case 'espresso-coffee':
      return matchCoffeeConsumables();
    default:
      return false;
  }
}
