/**
 * Soft-deactivate catalog rows for blocked brand lists by vertical (category_parent / taxonomy).
 *
 * Default dry-run. Writes require SUPABASE_SERVICE_ROLE_KEY and --apply.
 * Does not read or modify orders / order_items. No DELETE statements.
 *
 *   npx tsx scripts/catalog/deactivate-blocked-brands.ts
 *   npx tsx scripts/catalog/deactivate-blocked-brands.ts --apply
 *   npx tsx scripts/catalog/deactivate-blocked-brands.ts --category "Coffee Machines"
 *   npx tsx scripts/catalog/deactivate-blocked-brands.ts --brand gotech
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type ProductRow = Record<string, unknown>;
type BucketId = 'coffee_machines' | 'coffee' | 'kitchen' | 'home' | 'personal';

const TAG = '[blocked-brand-cleanup]';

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
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function s(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\t/g, ' ').trim() : '';
}

function normalizeLabel(input: string): string {
  const t = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\t/g, ' ')
    .trim()
    .toLowerCase();
  return t;
}

/** Canonical keys for blocked brand matching (normalized + alias merge). */
function canonicalBrand(norm: string): string {
  const n = normalizeLabel(norm);
  return BRAND_ALIAS[n] ?? n;
}

const BRAND_ALIAS: Record<string, string> = {
  soniffer: 'sonifer',
  zanusi: 'zanussi',
  'siwss pro+': 'swiss pro+',
  'siwss pro +': 'swiss pro+',
  'hoist fitnes': 'hoist fitness',
  'assult fitness': 'assault fitness',
  assault: 'assault fitness',
  assult: 'assault fitness',
  alzaem: 'el zaeem',
  'el zaeem': 'el zaeem',
  'touch elznoky': 'touch el zenouki',
  'touch el zenouki': 'touch el zenouki',
  'touch el zenoky': 'touch el zenouki',
  'westing house': 'westinghouse',
  westinghouse: 'westinghouse',
};

function canonSetFromRawList(lines: string): Set<string> {
  const out = new Set<string>();
  for (const line of lines.split(/\n/)) {
    const raw = line.split('#')[0]?.trim();
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const t = part.trim();
      if (!t) continue;
      out.add(canonicalBrand(t));
    }
  }
  return out;
}

const BLOCKED_BRANDS: Record<BucketId, Set<string>> = {
  coffee_machines: canonSetFromRawList(`
gotech, brandi, fresh, jamaky, media tech, moulinex, raf, sonai, sonifer
  `),
  coffee: canonSetFromRawList(`
el zaeem, segafredo, davidoff, caffitaly
  `),
  kitchen: canonSetFromRawList(`
akai, akel, akwrj, ariete, ario, armadillo, assault fitness, ata, axis, beko, beliva, bergen, bismarck, black and white, black line, body tone, bomidi, c-max, calpeda, carnival, castle, city, cool sta, cybrex, deemax, dps, dream, dsp, elba, entercise, flamingo, galanz, general, golden, gotech, grand, grandi, gorenje, grouhy, hoho, hoist fitness, hosaki, hummer, hummer fit, humotec, hyundai, ido, jamaky, kitchen line, ks, line fitness, luma bella, luxella, matrix fit, media tech, nour, nuticook, one life, oraimo, palson, penguin, pluto, pro fit, proform, raf, rovo, runq, sary, sinbo, smeg, sonifer, sparrow, sprint, star max, super active, swiss pro+, taurus, tec vera, techno gym, tesla, touch el zenouki, ultra, urage, visual land, warranty world, westinghouse, white point, winning star, zanussi
  `),
  home: canonSetFromRawList(`
akai, anker, ariete, arion, ariston, armidllo, arora, aura, aurora, begnice, bh fitness, black line, boman, bravo, camry, carnival, casio, castle, city, daewoo, derma, dsp, el zaeem, elctro gold, emtop, entercise, forever, general, golden, gotech, grandi, grouhy, hama, heller, hi way, hoizon, horizon fitness, hyundai, ido, ihome, jisu life, kandoz, karcak, kumtul, life fitness, lenovo, luma bella, manhttan, marrix, maxel, maxell, media tech, miele, nordic track, nour, oraimo, other, panatta, passap, pedrollo, penguin, phantom, pluto, porodo, prifix, profit, pro wax, raf, rafal, rossmax, samsung, sasho, skyline, smart, sonai, sonifer, sprint, super active, swiss pro+, tec vera, techno gym, teco, tesla, thermoflow, total, touch el zenouki, ultra, umay, universal, utopia, valco, vieto, venezia, vents, xiaomi, zada, zanussi, zgts
  `),
  personal: canonSetFromRawList(`
black and white, bubo, casio, ch&be, caniel klein, dash action, fossil, kimi, mac styler, mienta, moehair, oraimo, remigton, reys, samel, sonar, sonifer, westinghouse, xiaomi
  `),
};

function fullTaxonomyBlob(row: ProductRow): string {
  return normalizeLabel(`${s(row.category_parent)} ${s(row.category)} ${s(row.subcategory)}`);
}

function isCoffeeMachinesTaxonomy(blob: string, row: ProductRow): boolean {
  const p = normalizeLabel(s(row.category_parent));
  if (p.includes('coffee') && p.includes('machine')) return true;
  if (/\bcoffee\s*machines?\b/i.test(blob)) return true;
  if (blob.includes('espresso') && blob.includes('machine')) return true;
  return false;
}

function isCoffeeNotMachines(blob: string, row: ProductRow): boolean {
  if (isCoffeeMachinesTaxonomy(blob, row)) return false;
  const p = normalizeLabel(s(row.category_parent));
  if (p === 'coffee' || p.endsWith(' coffee')) return true;
  if (blob.includes('coffee') && !/\bcoffee\s*machines?\b/i.test(blob)) return true;
  return false;
}

function isKitchenAppliances(blob: string, row: ProductRow): boolean {
  const p = normalizeLabel(s(row.category_parent));
  if (p.includes('kitchen') && p.includes('appliance')) return true;
  if (blob.includes('kitchen appliance')) return true;
  return false;
}

function isHomeAppliances(blob: string, row: ProductRow): boolean {
  const p = normalizeLabel(s(row.category_parent));
  if (p.includes('home') && p.includes('appliance')) return true;
  if (blob.includes('home appliance')) return true;
  return false;
}

function isPersonalCare(blob: string, row: ProductRow): boolean {
  const p = normalizeLabel(s(row.category_parent));
  if ((p.includes('personal') && p.includes('care')) || p.includes('personal care')) return true;
  if (blob.includes('personal care')) return true;
  return false;
}

function bucketsForRow(row: ProductRow): BucketId[] {
  const blob = fullTaxonomyBlob(row);
  const matched: BucketId[] = [];
  if (isCoffeeMachinesTaxonomy(blob, row)) matched.push('coffee_machines');
  if (isCoffeeNotMachines(blob, row)) matched.push('coffee');
  if (isKitchenAppliances(blob, row)) matched.push('kitchen');
  if (isHomeAppliances(blob, row)) matched.push('home');
  if (isPersonalCare(blob, row)) matched.push('personal');
  return matched;
}

function isHealthCareTaxonomy(blob: string): boolean {
  return /\bhealth\s*care\b/.test(blob) || blob.includes('healthcare');
}

function parseArg(flag: string): string | null {
  const hit = process.argv.find((a) => a === flag || a.startsWith(`${flag}=`));
  if (!hit) return null;
  if (hit.includes('=')) return hit.split('=').slice(1).join('=').trim() || null;
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('-')) {
    return process.argv[idx + 1].trim();
  }
  return null;
}

function mapCategoryCliToTargets(raw: string | null): ('health' | BucketId)[] | null {
  if (!raw) return null;
  const n = normalizeLabel(raw);
  if (n.includes('health')) return ['health'];
  if (n.includes('coffee') && n.includes('machine')) return ['coffee_machines'];
  if (n === 'coffee' || (n.includes('coffee') && !n.includes('machine'))) return ['coffee'];
  if (n.includes('kitchen')) return ['kitchen'];
  if (n.includes('home') && (n.includes('appliance') || n.includes('electronics'))) return ['home'];
  if (n.includes('personal')) return ['personal'];
  return null;
}

function mergePayload(sample: ProductRow, reason: string, applyTag: string): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    is_active: false,
    client_approved: false,
    visible: false,
  };
  const probed = sample;
  if (Object.prototype.hasOwnProperty.call(probed, 'needs_review')) patch.needs_review = true;
  if (Object.prototype.hasOwnProperty.call(probed, 'hidden')) patch.hidden = true;
  if (Object.prototype.hasOwnProperty.call(probed, 'archived')) patch.archived = true;
  if (Object.prototype.hasOwnProperty.call(probed, 'activation_status')) patch.activation_status = 'archived';
  if (Object.prototype.hasOwnProperty.call(probed, 'deleted_at')) patch.deleted_at = new Date().toISOString();
  const prevNotes = typeof probed.correction_notes === 'string' ? probed.correction_notes.trim() : '';
  if (Object.prototype.hasOwnProperty.call(probed, 'correction_notes')) {
    patch.correction_notes = prevNotes ? `${prevNotes}\n${applyTag}: ${reason}` : `${applyTag}: ${reason}`;
  }
  return patch;
}

type Hit = {
  row: ProductRow;
  health: boolean;
  brand: { bucket: BucketId; canon: string } | null;
};

function evaluateProductHit(
  row: ProductRow,
  opts: {
    categoryScope: ('health' | BucketId)[] | null;
    brandArg: string | null;
    healthEnabled: boolean;
  },
): Hit | null {
  const blob = fullTaxonomyBlob(row);
  const canon = canonicalBrand(s(row.brand));
  const brandArgCanon = opts.brandArg ? canonicalBrand(opts.brandArg) : null;

  const health =
    opts.healthEnabled
    && (!brandArgCanon || brandArgCanon === canon)
    && isHealthCareTaxonomy(blob);

  let brand: { bucket: BucketId; canon: string } | null = null;
  const buckets = bucketsForRow(row);
  for (const b of buckets) {
    if (opts.categoryScope && !opts.categoryScope.includes(b)) continue;
    if (!BLOCKED_BRANDS[b].has(canon)) continue;
    if (opts.brandArg && canonicalBrand(opts.brandArg) !== canon) continue;
    brand = { bucket: b, canon };
    break;
  }

  if (!brand && opts.brandArg && !opts.categoryScope) {
    const cArg = canonicalBrand(opts.brandArg);
    if (canon === cArg) {
      for (const b of buckets) {
        if (BLOCKED_BRANDS[b].has(canon)) {
          brand = { bucket: b, canon };
          break;
        }
      }
    }
  }

  if (!health && !brand) return null;
  return { row, health, brand };
}

async function main(): Promise<void> {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');
  const categoryArg = parseArg('--category');
  const brandArg = parseArg('--brand');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const readKey = serviceKey || anonKey;
  if (!supabaseUrl || !readKey) {
    throw new Error('Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  if (apply && !serviceKey) {
    throw new Error('--apply requires SUPABASE_SERVICE_ROLE_KEY (no anon writes).');
  }

  const categoryScope = mapCategoryCliToTargets(categoryArg);
  const healthEnabled = !categoryScope || categoryScope.includes('health');

  const filtersLog = {
    mode: apply ? 'apply' : 'dry-run',
    categoryCli: categoryArg ?? null,
    categoryScopeResolved: categoryScope,
    brandCli: brandArg ?? null,
    softColumns: ['is_active', 'client_approved', 'visible', 'needs_review?', 'hidden?', 'archived?', 'activation_status?', 'deleted_at?', 'correction_notes?'],
  };
  console.log(`${TAG} filters: ${JSON.stringify({ ...filtersLog, readKeyMode: serviceKey ? 'service_role' : 'anon' })}`);

  const readClient = createClient(supabaseUrl, readKey);
  const writeClient = serviceKey ? createClient(supabaseUrl, serviceKey) : readClient;
  const pageSize = 1000;
  const rows: ProductRow[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await readClient.from('products').select('*').range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const chunk = (data ?? []) as ProductRow[];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  let matchedBrand = 0;
  let matchedHealth = 0;
  const samples: { id: string; name: string | null; brand: string | null; category_parent: string | null; category: string | null; reason: string }[] = [];

  /** category rows for HEALTH CARE deactivate */
  const categoryRowsMatched: { id: string; name?: string | null }[] = [];

  if (healthEnabled && (!categoryScope || categoryScope.includes('health'))) {
    const { data: cats, error: cErr } = await readClient.from('categories').select('id,name_en,name_ar,name,slug,is_active');
    if (!cErr && cats?.length) {
      for (const c of cats as ProductRow[]) {
        const nm = normalizeLabel(`${s(c.name)} ${s(c.name_en)} ${s(c.name_ar)} ${s(c.slug)}`);
        if (!isHealthCareTaxonomy(nm) && !nm.includes('healthcare')) continue;
        categoryRowsMatched.push({ id: s(c.id), name: s(c.name_en) || s(c.name) || s(c.slug) });
      }
    }
  }

  const hits: Hit[] = [];

  for (const row of rows) {
    const hit = evaluateProductHit(row, {
      categoryScope,
      brandArg,
      healthEnabled,
    });
    if (!hit) continue;
    if (hit.health) matchedHealth += 1;
    if (hit.brand) matchedBrand += 1;
    hits.push(hit);
  }

  for (const h of hits.slice(0, 25)) {
    const r = h.row;
    const parts: string[] = [];
    if (h.health) parts.push('health_care_taxonomy');
    if (h.brand) parts.push(`brand:${h.brand.bucket}:${h.brand.canon}`);
    const why = parts.join(' | ');
    samples.push({
      id: s(r.id),
      name: s(r.name_en) || s(r.name) || null,
      brand: s(r.brand) || null,
      category_parent: s(r.category_parent) || null,
      category: s(r.category) || null,
      reason: why,
    });
  }

  const summary = {
    totalProductsFetched: rows.length,
    matchedBrandBlocking: matchedBrand,
    matchedHealthCareProducts: matchedHealth,
    matchedProductRows: hits.length,
    categoriesFlaggedHealthCare: categoryRowsMatched.length,
    dryRun: !apply,
    sampleMatchedProducts: samples,
    sampleHealthCategories: categoryRowsMatched.slice(0, 25),
  };
  console.log(`${TAG} summary: ${JSON.stringify(summary, null, 2)}`);

  if (!apply) {
    console.log(`${TAG} dry-run complete. Re-run with --apply to persist soft-deactivation patches.`);
    return;
  }

  const applyTag = `[${TAG} ${new Date().toISOString()}]`;

  let updatedProducts = 0;
  let productErrors = 0;
  let updatedCategories = 0;
  let categoryErrors = 0;

  for (const hit of hits) {
    const r = hit.row;
    const id = s(r.id);
    if (!id) {
      productErrors += 1;
      continue;
    }
    const reasonParts: string[] = [];
    if (hit.health) reasonParts.push('health care taxonomy cleanup (soft archive)');
    if (hit.brand) reasonParts.push(`blocked brand in ${hit.brand.bucket} (${hit.brand.canon})`);
    const reason = reasonParts.join(' | ');

    try {
      const payload = mergePayload(r, reason, applyTag);
      const { error } = await writeClient.from('products').update(payload).eq('id', id);
      if (error) {
        productErrors += 1;
        console.error(`${TAG} update failed ${id}: ${error.message}`);
      } else {
        updatedProducts += 1;
      }
    } catch (e) {
      productErrors += 1;
      console.error(`${TAG} ${id}: ${String(e)}`);
    }
  }

  if (healthEnabled && categoryRowsMatched.length) {
    const ids = categoryRowsMatched.map((x) => x.id).filter(Boolean);
    const { data: catRowsFull, error: loadErr } = await readClient.from('categories').select('*').in('id', ids);
    if (loadErr) {
      console.error(`${TAG} could not batch-load categories for patch: ${loadErr.message}`);
    }
    const byId = new Map<string, ProductRow>(
      ((catRowsFull ?? []) as ProductRow[]).map((cr) => [s(cr.id), cr]),
    );

    for (const c of categoryRowsMatched) {
      if (!c.id) continue;
      const probe = byId.get(c.id) ?? {};
      const catPatch: Record<string, unknown> = { is_active: false };
      if (Object.prototype.hasOwnProperty.call(probe, 'hidden')) catPatch.hidden = true;
      if (Object.prototype.hasOwnProperty.call(probe, 'correction_notes')) {
        const prev = typeof probe.correction_notes === 'string' ? probe.correction_notes.trim() : '';
        catPatch.correction_notes = prev
          ? `${prev}\n${applyTag}: health care taxonomy category hidden`
          : `${applyTag}: health care taxonomy category hidden`;
      }
      const { error } = await writeClient.from('categories').update(catPatch).eq('id', c.id);
      if (error) {
        categoryErrors += 1;
        console.error(`${TAG} category ${c.id}: ${error.message}`);
      } else {
        updatedCategories += 1;
      }
    }
  }

  console.log(
    `${TAG} apply done: updatedProducts=${updatedProducts} productErrors=${productErrors} deactivatedHealthCategoriesAttempted=${categoryRowsMatched.length} categoryOk=${updatedCategories} categoryErrors=${categoryErrors}`,
  );
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
