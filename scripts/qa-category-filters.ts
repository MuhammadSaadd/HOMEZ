/**
 * Validates canonical taxonomy distributions on active products after repair.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchActive(client: any): Promise<Row[]> {
  const out: Row[] = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await client
      .from('products')
      .select('id,category,category_parent,subcategory,is_active')
      .eq('is_active', true)
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const chunk = (data ?? []) as Row[];
    out.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function countParent(rows: Row[], parent: string): number {
  return rows.filter((r) => String(r.category_parent ?? '').trim() === parent).length;
}

function countChild(rows: Row[], parent: string, child: string): number {
  return rows.filter((r) => String(r.category_parent ?? '').trim() === parent &&
    (String(r.category ?? '').trim() === child || String(r.subcategory ?? '').trim() === child),
  ).length;
}

function pairsParentChild(rows: Row[], childLabel: string): { parent: string; category: string; sub: string }[] {
  return rows
    .filter((r) => String(r.category ?? '').trim() === childLabel || String(r.subcategory ?? '').trim() === childLabel)
    .map((r) => ({
      parent: String(r.category_parent ?? '').trim(),
      category: String(r.category ?? '').trim(),
      sub: String(r.subcategory ?? '').trim(),
    }))
    .slice(0, 5);
}

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);
  const rows = await fetchActive(client);

  const checks: Record<string, { ok: boolean; detail: string }> = {};

  const pCoffeeMach = countParent(rows, 'Coffee Machines');
  const cEspresso = countChild(rows, 'Coffee Machines', 'Espresso Machines');
  checks.coffeeMachinesParent = {
    ok: pCoffeeMach > 0,
    detail: `${pCoffeeMach} active`,
  };
  checks.espressoChild = {
    ok: cEspresso > 0 && cEspresso <= pCoffeeMach,
    detail: `${cEspresso} (parent ${pCoffeeMach})`,
  };

  const pCoffee = countParent(rows, 'Coffee');
  const cBeans = countChild(rows, 'Coffee', 'Coffee Beans');
  checks.coffeeParent = { ok: pCoffee > 0, detail: `${pCoffee}` };
  checks.coffeeBeansChild = {
    ok: cBeans > 0 && cBeans <= pCoffee,
    detail: `${cBeans} (parent ${pCoffee})`,
  };

  const pKitchen = countParent(rows, 'Kitchen Appliances');
  const cAir = countChild(rows, 'Kitchen Appliances', 'Air Fryers');
  checks.kitchenParent = { ok: pKitchen > 0, detail: `${pKitchen}` };
  checks.airFryersChild = {
    ok: cAir > 0 && cAir <= pKitchen,
    detail: `${cAir}`,
  };

  const pSmall = countParent(rows, 'Small Appliances');
  const cVac = countChild(rows, 'Small Appliances', 'Vacuum Cleaners');
  checks.smallParent = { ok: pSmall > 0, detail: `${pSmall}` };
  checks.vacuumChild = {
    ok: cVac > 0 && cVac <= pSmall,
    detail: `${cVac}`,
  };

  const pPersonal = countParent(rows, 'Personal Care');
  const cHair = countChild(rows, 'Personal Care', 'Hair Dryers');
  checks.personalParent = { ok: pPersonal > 0, detail: `${pPersonal}` };
  checks.hairDryChild = {
    ok: cHair > 0 && cHair <= pPersonal,
    detail: `${cHair}`,
  };

  const wrongAir = pairsParentChild(rows, 'Air Fryers').filter((x) => x.parent !== 'Kitchen Appliances');
  const wrongKettle = pairsParentChild(rows, 'Kettles').filter((x) => x.parent !== 'Kitchen Appliances');
  const wrongBlend = pairsParentChild(rows, 'Blenders').filter((x) => x.parent !== 'Kitchen Appliances');
  const wrongVac = pairsParentChild(rows, 'Vacuum Cleaners').filter((x) => x.parent !== 'Small Appliances');
  const wrongBeans = pairsParentChild(rows, 'Coffee Beans').filter((x) => x.parent !== 'Coffee');
  const wrongEspressoMach = pairsParentChild(rows, 'Espresso Machines').filter((x) => x.parent !== 'Coffee Machines');

  checks.airFryParentKitchen = {
    ok: wrongAir.length === 0,
    detail: wrongAir.length ? JSON.stringify(wrongAir) : 'OK',
  };
  checks.kettlesParentKitchen = {
    ok: wrongKettle.length === 0,
    detail: wrongKettle.length ? JSON.stringify(wrongKettle) : 'OK',
  };
  checks.blendersParentKitchen = {
    ok: wrongBlend.length === 0,
    detail: wrongBlend.length ? JSON.stringify(wrongBlend) : 'OK',
  };
  checks.vacuumParentSmall = {
    ok: wrongVac.length === 0,
    detail: wrongVac.length ? JSON.stringify(wrongVac) : 'OK',
  };
  checks.beansParentCoffee = {
    ok: wrongBeans.length === 0,
    detail: wrongBeans.length ? JSON.stringify(wrongBeans) : 'OK',
  };
  checks.espressoMachParentCoffeeMachines = {
    ok: wrongEspressoMach.length === 0,
    detail: wrongEspressoMach.length ? JSON.stringify(wrongEspressoMach) : 'OK',
  };

  const allOk = Object.values(checks).every((c) => c.ok);

  console.log(JSON.stringify({ result: allOk ? 'PASS' : 'FAIL', checks }, null, 2));
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
