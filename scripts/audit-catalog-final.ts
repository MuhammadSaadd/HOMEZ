/**
 * Final launch catalog audit. Read-only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isDeniedPublicBrand } from '@/lib/brandDisplay';

type Row = Record<string, unknown>;

const JUNK_BRANDS = /\b(?:im\s*zone|raya|cafelax|banque\s*misr|installment|nbe|valu|aman|contact|payment|unknown|home|store|original|international warranty)\b/i;
const MACHINE_TERMS = /\b(?:machine|maker|grinder|kettle|electric|frother|espresso\s*machine|coffee\s*maker|cezve|okka)\b/i;
const COFFEE_PACK_TERMS = /\b(?:beans?|capsules?|pods?|ground\s*coffee|turkish\s*coffee|instant\s*coffee|filter\s*coffee|250g|500g|1kg|grams?|kg\b|10\s*capsules?)\b/i;
const COFFEE_EQUIPMENT_TERMS = /\b(?:maker|machine|grinder|frother|coffee\s*pot|cezve|ibrik|okka)\b/i;

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

function text(row: Row): string {
  return `${row.name_en ?? ''} ${row.name ?? ''} ${row.brand ?? ''} ${row.model ?? ''} ${row.description ?? ''}`.toLowerCase();
}

function label(row: Row) {
  return {
    id: row.id,
    name: String(row.name_en ?? row.name ?? '').slice(0, 120),
    brand: row.brand ?? null,
    parent: row.category_parent ?? null,
    category: row.category ?? null,
    subcategory: row.subcategory ?? null,
  };
}

function countBy(rows: Row[], field: string): Record<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    const key = String(row[field] ?? '').trim() || '(empty)';
    m.set(key, (m.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(m.entries()).sort((a, b) => b[1] - a[1]));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll(client: any): Promise<Row[]> {
  const out: Row[] = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await client
      .from('products')
      .select('id,name,name_en,brand,model,description,category_parent,category,subcategory,is_active,image,image_url,price,price_egp,stock,stock_count,market_price,is_featured,created_at')
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const chunk = (data ?? []) as Row[];
    out.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function hasPrice(row: Row): boolean {
  return Number(row.price_egp ?? row.price ?? 0) > 0;
}

function stock(row: Row): number {
  return Number(row.stock_count ?? row.stock ?? 0);
}

function hasImage(row: Row): boolean {
  return Boolean(String(row.image_url ?? row.image ?? '').trim());
}

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');

  const client = createClient(url, key);
  const rows = await fetchAll(client);
  const active = rows.filter((r) => r.is_active === true);

  const wrongCoffee = active.filter((r) => (
    String(r.category_parent ?? '') === 'Coffee'
    && MACHINE_TERMS.test(text(r))
    && !/\bmoka\s*pot\b/i.test(text(r))
  ));
  const wrongCoffeeMachines = active.filter((r) => (
    String(r.category_parent ?? '') === 'Coffee Machines'
    && COFFEE_PACK_TERMS.test(text(r))
    && !COFFEE_EQUIPMENT_TERMS.test(text(r))
  ));
  const wrongTurkishCoffee = active.filter((r) => (
    String(r.category_parent ?? '') === 'Coffee'
    && String(r.category ?? '') === 'Turkish Coffee'
    && /\b(?:maker|pot|machine|electric|cezve|okka)\b/i.test(text(r))
  ));
  const wrongKitchen = active.filter((r) => {
    const t = text(r);
    const p = String(r.category_parent ?? '');
    return ((/\b(?:air\s*fryer|kettle|blender|microwave|oven|grill|juicer|meat\s*grinder)\b/i.test(t)) && p !== 'Kitchen Appliances');
  });
  const wrongSmall = active.filter((r) => {
    const t = text(r);
    const p = String(r.category_parent ?? '');
    return ((/\bvacuum|iron|heater|fan|garment\s*steamer\b/i.test(t)) && p !== 'Small Appliances');
  });
  const wrongPersonal = active.filter((r) => /\bhair\s*dryer|trimmer|shaver|epilator|ipl\b/i.test(text(r)) && String(r.category_parent ?? '') !== 'Personal Care');
  const wrongHealth = active.filter((r) => /\bblood\s*pressure|bp\s*monitor|thermometer|nebulizer|massager\b/i.test(text(r)) && String(r.category_parent ?? '') !== 'Health Care');
  const missingBrand = active.filter((r) => !String(r.brand ?? '').trim());
  const junkBrand = active.filter((r) => {
    const b = String(r.brand ?? '').trim();
    return Boolean(b && (isDeniedPublicBrand(b) || JUNK_BRANDS.test(b)));
  });
  const homepageEligible = active.filter((r) => hasImage(r) && hasPrice(r) && stock(r) > 0);

  console.log(JSON.stringify({
    totalProducts: rows.length,
    activeProducts: active.length,
    activeWithImage: active.filter(hasImage).length,
    activeWithPrice: active.filter(hasPrice).length,
    activeWithStock: active.filter((r) => stock(r) > 0).length,
    missingBrandCount: missingBrand.length,
    junkBrandCount: junkBrand.length,
    categoryParentDistribution: countBy(active, 'category_parent'),
    childCategoryDistribution: countBy(active, 'category'),
    samples: {
      wrongCoffeeProducts: wrongCoffee.slice(0, 20).map(label),
      wrongCoffeeMachinesProducts: wrongCoffeeMachines.slice(0, 20).map(label),
      wrongTurkishCoffeeProducts: wrongTurkishCoffee.slice(0, 20).map(label),
      wrongKitchenProducts: wrongKitchen.slice(0, 20).map(label),
      wrongSmallAppliancesProducts: wrongSmall.slice(0, 20).map(label),
      wrongPersonalCareProducts: wrongPersonal.slice(0, 20).map(label),
      wrongHealthCareProducts: wrongHealth.slice(0, 20).map(label),
      missingBrandProducts: missingBrand.slice(0, 20).map(label),
      junkBrandProducts: junkBrand.slice(0, 20).map(label),
      homepageEligibleProducts: homepageEligible.slice(0, 20).map(label),
    },
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
