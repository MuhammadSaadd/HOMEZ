import type { Category, ProductInput, ProductRow, PricingStatus, ImageStatus, ActivationStatus, SpecsStatus } from './catalog-types';

// ─── OUTPUT PATHS ────────────────────────────────────────────────────────────

export const OUTPUT_BASE = 'data/import/final';

export const OUTPUT_PATHS = {
  ready: {
    coffee:           `${OUTPUT_BASE}/coffee_final_ready.csv`,
    coffee_machines:  `${OUTPUT_BASE}/coffee_machines_final_ready.csv`,
    small_appliances: `${OUTPUT_BASE}/small_appliances_final_ready.csv`,
    personal_care:    `${OUTPUT_BASE}/personal_care_final_ready.csv`,
    health_care:      `${OUTPUT_BASE}/health_care_final_ready.csv`,
    spare_parts:      `${OUTPUT_BASE}/spare_parts_final_ready.csv`,
  },
  review: {
    coffee:           `${OUTPUT_BASE}/review/coffee_review.csv`,
    coffee_machines:  `${OUTPUT_BASE}/review/coffee_machines_review.csv`,
    small_appliances: `${OUTPUT_BASE}/review/small_appliances_review.csv`,
    personal_care:    `${OUTPUT_BASE}/review/personal_care_review.csv`,
    health_care:      `${OUTPUT_BASE}/review/health_care_review.csv`,
    spare_parts:      `${OUTPUT_BASE}/review/spare_parts_review.csv`,
  },
  summary: `${OUTPUT_BASE}/final_catalog_summary.json`,
} as const;

// ─── WARRANTY NOTE (universal) ───────────────────────────────────────────────

export const WARRANTY_NOTE =
  'Warranty coverage depends on supplier or brand terms and will be confirmed before fulfillment.';

// ─── APPROVED IMAGE SOURCES (validation only) ────────────────────────────────

export const APPROVED_IMAGE_SOURCES = ['B.TECH', 'Amazon.eg', 'Raya.com'] as const;

// Images from these sources are accepted as clean; all others → image_status review
export function isApprovedImageSource(source: string | undefined): boolean {
  return APPROVED_IMAGE_SOURCES.some(s => s.toLowerCase() === (source ?? '').toLowerCase());
}

// ─── BRAND ALLOWLISTS BY CATEGORY ────────────────────────────────────────────
// Only brands confirmed in PDFs. Others go to review (not rejected — just unverified).

export const BRAND_ALLOWLIST: Record<Category, string[]> = {
  'Coffee': [
    'Lavazza', 'Illy', 'Illy Caffè', 'Caffè Vergnano', 'Al Fayomi',
    'Cafferia', 'Jacobs', 'Nescafe', 'Nestlé', 'Starbucks',
    'Nespresso', 'L\'OR', 'COVIM', 'Belmio', 'Daniel\'s Blend',
    'Dolce Gusto',
  ],
  'Coffee Machines': [
    'DeLonghi', 'De\'Longhi', 'Nespresso', 'Philips', 'Kenwood',
    'Breville', 'Bialetti', 'Tornado', 'Baratza', 'Timemore',
    'Hario', 'Nescafe',
  ],
  'Small Appliances': [
    'Philips', 'Black & Decker', 'Black+Decker', 'Kenwood', 'Tefal',
    'Bosch', 'Toshiba', 'Panasonic', 'Fresh', 'Tornado', 'Nutricook',
    'Ninja', 'Cosori', 'Mienta', 'Sokany', 'DeLonghi', 'Delonghi',
    'Xiaomi', 'LG', 'Sharp', 'Samsung', 'Midea', 'Moulinex',
    'Braun', 'Geepas', 'KitchenAid', 'Dyson', 'Hoover', 'Saachi',
  ],
  'Personal Care': [
    'Philips', 'Braun', 'Panasonic', 'Wahl', 'Kemei', 'VGR',
    'Remington', 'BaByliss', 'Oral-B',
  ],
  'Health Care': [
    'Omron', 'Beurer', 'Microlife', 'Rossmax', 'Braun',
  ],
  'Spare Parts': [
    'Moulinex', 'Braun', 'Kenwood', 'Mienta', 'DeLonghi', 'De\'Longhi',
    'Tefal', 'Fagor', 'Magefesa', 'Nespresso', 'Philips',
    'Universal', 'Generic',
  ],
};

// ─── SUBCATEGORY MAPPING ──────────────────────────────────────────────────────

export const VALID_SUBCATEGORIES: Record<Category, string[]> = {
  'Coffee': [
    'Coffee Beans', 'Ground Coffee', 'Coffee Capsules', 'Dolce Gusto Pods',
    'Tea', 'Matcha', 'Instant Coffee', 'Coffee Accessories',
  ],
  'Coffee Machines': [
    'Espresso Machines', 'Drip Coffee Makers', 'Capsule Machines',
    'Turkish Coffee Machines', 'Coffee Grinders', 'Moka Pots',
  ],
  'Small Appliances': [
    'Air Fryers', 'Microwave Ovens', 'Hand Blenders', 'Stand Mixers',
    'Hand Mixers', 'Food Processors', 'Electric Kettles', 'Coffee Makers',
    'Sandwich Makers', 'Contact Grills', 'Waffle Makers',
    'Juicers', 'Countertop Blenders', 'Vacuum Cleaners',
  ],
  'Personal Care': [
    'Beard Trimmers', 'Electric Shavers', 'Multi-Grooming Kits',
    'Hair Dryers', 'Hair Straighteners', 'Hair Curlers',
    'Epilators', 'IPL Devices', 'Electric Toothbrushes', 'Nose Trimmers',
  ],
  'Health Care': [
    'Blood Pressure Monitors', 'Pulse Oximeters', 'Digital Thermometers',
    'Body Scales', 'Body Composition Monitors', 'TENS Units', 'Nebulizers',
  ],
  'Spare Parts': [
    'Blender Parts', 'Food Processor Parts', 'Mixer Parts',
    'Coffee Machine Parts', 'Shaver & Trimmer Parts', 'Iron Parts',
    'Pressure Cooker Parts', 'Universal Coffee Accessories',
  ],
};

// ─── CONTAMINATION: KEYWORDS THAT FLAG A PRODUCT AS NOT BELONGING ─────────────

// Products whose name matches any of these are REJECTED before processing
export const REJECTION_KEYWORDS_BY_CATEGORY: Record<Category, RegExp[]> = {
  'Coffee': [
    /energy drink/i, /red bull/i, /monster energy/i, /gatorade/i,
    /prime hydration/i, /\bpepsi\b/i, /\bcoca.cola\b/i,
    /syrup/i, /monin/i, /giffard/i, /\bcandy\b/i, /chupa chup/i,
    /warhead/i, /ice pop/i, /mango pineapple/i, /\bwine\b/i,
    /\bbeer\b/i, /kaiserdom/i, /perrier/i, /evian/i,
    /san pellegrino/i, /\bjuice\b/i, /\bwater\b/i,
    /\bsnack/i, /paldo/i, /mogu mogu/i, /thai coco/i,
    /boba queen/i, /\bsoda\b/i, /schweppes/i, /thomas henry/i,
    /\bsweet/i, /\bmalt\b/i,
  ],
  'Coffee Machines': [
    /ice pop/i, /slushi/i, /slushie/i, /frozen drink/i,
    /\bcake\b/i, /waffle/i, /sandwich/i, /air fry/i,
  ],
  'Small Appliances': [],
  'Personal Care': [],
  'Health Care': [],
  'Spare Parts': [],
};

// ─── PRICE SANITY RULES ───────────────────────────────────────────────────────

export interface PriceRange { min: number; max: number }

// Realistic EGP price floors and ceilings by subcategory
export const PRICE_RANGES: Record<string, PriceRange> = {
  // Coffee
  'Coffee Beans':         { min: 100,   max: 3_000 },
  'Ground Coffee':        { min: 60,    max: 2_000 },
  'Instant Coffee':       { min: 50,    max: 500 },
  'Coffee Capsules':      { min: 150,   max: 1_000 },
  'Dolce Gusto Pods':     { min: 150,   max: 700 },
  // Machines
  'Espresso Machines':    { min: 3_000, max: 70_000 },
  'Drip Coffee Makers':   { min: 700,   max: 6_000 },
  'Capsule Machines':     { min: 2_500, max: 20_000 },
  'Turkish Coffee Machines': { min: 800, max: 8_000 },
  'Coffee Grinders':      { min: 500,   max: 20_000 },
  'Moka Pots':            { min: 500,   max: 6_000 },
  // Small Appliances
  'Air Fryers':           { min: 1_500, max: 12_000 },
  'Microwave Ovens':      { min: 2_000, max: 15_000 },
  'Hand Blenders':        { min: 500,   max: 5_000 },
  'Stand Mixers':         { min: 2_000, max: 25_000 },
  'Hand Mixers':          { min: 400,   max: 5_000 },
  'Food Processors':      { min: 800,   max: 12_000 },
  'Electric Kettles':     { min: 400,   max: 3_500 },
  'Sandwich Makers':      { min: 400,   max: 3_000 },
  'Contact Grills':       { min: 700,   max: 5_000 },
  'Waffle Makers':        { min: 400,   max: 3_000 },
  'Juicers':              { min: 500,   max: 6_000 },
  'Countertop Blenders':  { min: 500,   max: 10_000 },
  'Vacuum Cleaners':      { min: 1_200, max: 25_000 },
  // Personal Care
  'Beard Trimmers':       { min: 250,   max: 8_000 },
  'Electric Shavers':     { min: 2_000, max: 25_000 },
  'Multi-Grooming Kits':  { min: 1_500, max: 8_000 },
  'Hair Dryers':          { min: 1_500, max: 8_000 },
  'Hair Straighteners':   { min: 1_500, max: 8_000 },
  'Hair Curlers':         { min: 2_000, max: 7_000 },
  'Epilators':            { min: 1_500, max: 10_000 },
  'IPL Devices':          { min: 8_000, max: 30_000 },
  'Electric Toothbrushes': { min: 1_500, max: 20_000 },
  'Nose Trimmers':        { min: 500,   max: 2_000 },
  // Health Care
  'Blood Pressure Monitors': { min: 500, max: 5_000 },
  'Pulse Oximeters':      { min: 250,   max: 3_000 },
  'Digital Thermometers': { min: 400,   max: 4_000 },
  'Body Scales':          { min: 500,   max: 6_000 },
  'Body Composition Monitors': { min: 1_000, max: 6_000 },
  'TENS Units':           { min: 1_000, max: 8_000 },
  'Nebulizers':           { min: 1_500, max: 8_000 },
  // Spare Parts (wide range — handled case by case)
  'default':              { min: 50,    max: 100_000 },
};

export function validatePrice(price: number | null, subcategory: string): PricingStatus {
  if (price === null || price === undefined) return 'review';
  if (price <= 1) return 'reject';
  const range = PRICE_RANGES[subcategory] ?? PRICE_RANGES['default'];
  if (price < range.min || price > range.max) return 'reject';
  return 'valid';
}

// Detect model-number-as-price pattern (common corruption in existing CSV)
// Heuristic: price matches last 2-6 digits of model string, or is absurdly small/large
export function isPriceCorrupted(price: number, model: string, subcategory: string): boolean {
  if (!model || !price) return false;
  const digits = model.replace(/\D/g, '');
  const priceStr = String(Math.round(price));
  // e.g. price=685 model="EC685BK" → digits contain "685"
  if (digits.includes(priceStr) && priceStr.length >= 3) return true;
  // Detect decimal fragment of model (e.g. 44.27 from BLP44.270SS)
  const modelNums = model.match(/\d+\.?\d*/g) ?? [];
  for (const n of modelNums) {
    if (Math.abs(parseFloat(n) - price) < 0.1 && price < 500) return true;
  }
  return false;
}

// ─── MODEL QUALITY RULES ─────────────────────────────────────────────────────

// Detect if model looks like a barcode/EAN/random ID instead of a real model number
export function isModelSuspicious(model: string): boolean {
  if (!model || model.trim() === '') return false;
  // Pure long digit strings (EAN barcodes are 8-13 digits)
  if (/^\d{8,}$/.test(model.trim())) return true;
  // UUID-like strings
  if (/^[0-9a-f-]{20,}$/i.test(model.trim())) return true;
  // Looks like an internal DB id mixed with letters randomly
  if (/^[a-z]{2,5}\d{8,}$/i.test(model.trim())) return true;
  return false;
}

// ─── IMAGE VALIDATION RULES ───────────────────────────────────────────────────

export interface ImageFlags {
  has_watermark?: boolean;
  has_warranty_badge?: boolean;
  has_promo_overlay?: boolean;
  lifestyle_shot?: boolean;
  dark_background?: boolean;
  multiple_products?: boolean;
}

// Detect bad image URLs by pattern (overlays, badges, promo text in URL)
export function detectImageFlags(url: string): string[] {
  const flags: string[] = [];
  const u = url.toLowerCase();
  if (u.includes('warranty') || u.includes('badge'))         flags.push('warranty_badge');
  if (u.includes('promo') || u.includes('offer'))            flags.push('promo_overlay');
  if (u.includes('lifestyle') || u.includes('inuse'))        flags.push('lifestyle_shot');
  if (u.includes('watermark'))                               flags.push('watermark');
  return flags;
};

export function scoreImage(url: string, source: string, flags: string[]): number {
  if (!url) return 0;
  if (flags.length > 0) return 30;
  if (isApprovedImageSource(source)) return 90;
  // Shopify CDN (Cafelax) — clean but not approved source
  if (url.includes('cdn.shopify.com')) return 60;
  // cloudfront (btech CDN)
  if (url.includes('cloudfront.net')) return 85;
  return 50;
}

// ─── READY QUALIFICATION ──────────────────────────────────────────────────────

export function qualifyActivationStatus(row: {
  pricing_status: PricingStatus;
  image_status: ImageStatus;
  description: string;
  key_features: string;
  brand: string;
  category: string;
  client_approved: boolean;
}): ActivationStatus {
  const features = (() => { try { return JSON.parse(row.key_features); } catch { return []; } })();
  if (
    row.client_approved === true &&
    row.pricing_status === 'valid' &&
    row.image_status === 'clean' &&
    row.description.length >= 40 &&
    features.length >= 3 &&
    row.brand.trim() !== ''
  ) return 'ready';
  return 'review';
}

export function qualifySpecsStatus(specs: Record<string, string>): SpecsStatus {
  const count = Object.keys(specs).length;
  if (count === 0) return 'missing';
  if (count >= 4) return 'complete';
  return 'partial';
}

// ─── CATEGORY MISMATCH GUARDS ─────────────────────────────────────────────────

// Map of product types that are NEVER allowed in a given category
export const CATEGORY_EXCLUSIONS: Record<Category, RegExp[]> = {
  'Coffee': [
    /espresso machine/i, /coffee maker/i, /grinder/i,
    /machine/i, /appliance/i,
  ],
  'Coffee Machines': [
    /capsule\s*(10|16|20)\s*caps?/i, // raw capsule packs
    /beans?\s*\d+(g|kg)/i,
    /ground coffee/i,
  ],
  'Small Appliances': [
    /trimmer/i, /shaver/i, /epilator/i, /ipl/i, /toothbrush/i,
    /blood pressure/i, /oximeter/i, /nebulizer/i, /scale.*bmi/i,
  ],
  'Personal Care': [
    /air fry/i, /microwave/i, /kettle/i, /blender/i, /vacuum/i,
  ],
  'Health Care': [
    /air fry/i, /coffee/i, /kettle/i,
  ],
  'Spare Parts': [],
};
