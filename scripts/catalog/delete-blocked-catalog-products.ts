/**
 * Hard-delete or soft-archive blocked catalog products — order-safe.
 *
 * Rule:
 *   product NOT in order_items  →  hard DELETE (permanent, irreversible)
 *   product IS  in order_items  →  soft archive (is_active=false + flags)
 *
 * Default = DRY RUN. No changes are made unless BOTH flags are present:
 *   --apply              enable write mode (requires SUPABASE_SERVICE_ROLE_KEY)
 *   --confirm-hard-delete  acknowledge that permanent deletes will occur
 *
 * If either flag is missing the script exits after printing the dry-run report.
 *
 * Dry run:
 *   npx tsx scripts/catalog/delete-blocked-catalog-products.ts
 *
 * Apply:
 *   npx tsx scripts/catalog/delete-blocked-catalog-products.ts --apply --confirm-hard-delete
 *
 * Reports:
 *   reports/catalog-hard-delete-dry-run.json   (always written)
 *   reports/catalog-hard-delete-apply.json     (written on apply only)
 *
 * Targets:
 *   Full-category removal (all products regardless of brand):
 *     - Health Care / Healthcare
 *     - Air Conditioner / Air Conditioners
 *
 *   Brand-blocked removal by vertical:
 *     - Coffee Machines: gotech, brandi, fresh, jamaky, media tech, moulinex, raf, sonai, sonifer
 *     - Coffee: el zaeem, segafredo, davidoff, caffitaly
 *     - Kitchen Appliances: (see BLOCKED_BRANDS.kitchen below)
 *     - Home Appliances: (see BLOCKED_BRANDS.home below)
 *     - Personal Care: (see BLOCKED_BRANDS.personal below)
 *
 * Safety:
 *   - Never touches orders or order_items tables.
 *   - Loads ALL order_items product_id references before any write.
 *   - Hard-deletes only products with zero order_items references.
 *   - Archives products that have at least one order_items reference.
 *   - Category hard-delete only if no product in that taxonomy is order-linked.
 *   - All writes use SUPABASE_SERVICE_ROLE_KEY — never anon key.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type ProductRow = Record<string, unknown>;
type CategoryRow = Record<string, unknown>;
type BucketId = 'coffee_machines' | 'coffee' | 'kitchen' | 'home' | 'personal';

const TAG = '[catalog-hard-delete]';
const RUN_TS = new Date().toISOString();

// ─── ENV LOADER ──────────────────────────────────────────────────────────────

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

// ─── STRING HELPERS ──────────────────────────────────────────────────────────

function s(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\t/g, ' ').trim() : '';
}

function norm(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\t/g, ' ')
    .trim()
    .toLowerCase();
}

// ─── BRAND ALIAS MAP ─────────────────────────────────────────────────────────

const BRAND_ALIAS: Record<string, string> = {
  soniffer:           'sonifer',
  zanusi:             'zanussi',
  'siwss pro+':       'swiss pro+',
  'siwss pro +':      'swiss pro+',
  'hoist fitnes':     'hoist fitness',
  'assult fitness':   'assault fitness',
  assault:            'assault fitness',
  assult:             'assault fitness',
  alzaem:             'el zaeem',
  'el zaeem':         'el zaeem',
  'touch elznoky':    'touch el zenouki',
  'touch el zenouki': 'touch el zenouki',
  'touch el zenoky':  'touch el zenouki',
  'westing house':    'westinghouse',
  westinghouse:       'westinghouse',
  armidllo:           'armadillo',
  armadillo:          'armadillo',
};

function canonBrand(raw: string): string {
  const n = norm(raw);
  return BRAND_ALIAS[n] ?? n;
}

function canonSetFromList(csv: string): Set<string> {
  const out = new Set<string>();
  for (const line of csv.split('\n')) {
    const stripped = line.split('#')[0]?.trim();
    if (!stripped) continue;
    for (const part of stripped.split(',')) {
      const t = part.trim();
      if (t) out.add(canonBrand(t));
    }
  }
  return out;
}

// ─── BLOCKED BRAND LISTS ─────────────────────────────────────────────────────

const BLOCKED_BRANDS: Record<BucketId, Set<string>> = {
  coffee_machines: canonSetFromList(`
gotech, brandi, fresh, jamaky, media tech, moulinex, raf, sonai, sonifer
  `),
  coffee: canonSetFromList(`
el zaeem, segafredo, davidoff, caffitaly
  `),
  kitchen: canonSetFromList(`
akai, akel, akwrj, ariete, ario, armadillo, assault fitness, ata, axis, beko, beliva, bergen,
bismarck, black and white, black line, body tone, bomidi, c-max, calpeda, carnival, castle, city,
cool sta, cybrex, deemax, dps, dream, dsp, elba, entercise, flamingo, galanz, general, golden,
gotech, grand, grandi, gorenje, grouhy, hoho, hoist fitness, hosaki, hummer, hummer fit, humotec,
hyundai, ido, jamaky, kitchen line, ks, line fitness, luma bella, luxella, matrix fit, media tech,
nour, nuticook, one life, oraimo, palson, penguin, pluto, pro fit, proform, raf, rovo, runq, sary,
sinbo, smeg, sonifer, sparrow, sprint, star max, super active, swiss pro+, taurus, tec vera,
techno gym, tesla, touch el zenouki, ultra, urage, visual land, warranty world, westinghouse,
white point, winning star, zanussi
  `),
  home: canonSetFromList(`
akai, anker, ariete, arion, ariston, armadillo, arora, aura, aurora, begnice, bh fitness,
black line, boman, bravo, camry, carnival, casio, castle, city, daewoo, derma, dsp, el zaeem,
elctro gold, emtop, entercise, forever, general, golden, gotech, grandi, grouhy, hama, heller,
hi way, hoizon, horizon fitness, hyundai, ido, ihome, jisu life, kandoz, karcak, kumtul,
life fitness, lenovo, luma bella, manhttan, marrix, maxel, maxell, media tech, miele,
nordic track, nour, oraimo, other, panatta, passap, pedrollo, penguin, phantom, pluto, porodo,
prifix, profit, pro wax, raf, rafal, rossmax, samsung, sasho, skyline, smart, sonai, sonifer,
sprint, super active, swiss pro+, tec vera, techno gym, teco, tesla, thermoflow, total,
touch el zenouki, ultra, umay, universal, utopia, valco, vieto, venezia, vents, xiaomi, zada,
zanussi, zgts
  `),
  personal: canonSetFromList(`
black and white, bubo, casio, ch&be, caniel klein, dash action, fossil, kimi, mac styler,
mienta, moehair, oraimo, remigton, reys, samel, sonar, sonifer, westinghouse, xiaomi
  `),
};

/** Blocked in any category_parent (supplier noise / prior cleanup list). */
const UNIVERSAL_BLOCKED_BRANDS = canonSetFromList(`
arshia, raya, cafelax, elalfy, el alfy, el-alfy, الالفي, arion, babylist, babylists,
black and white, black & white, black white, im zone, 2b, 2 b
`);

// ─── TAXONOMY DETECTION ──────────────────────────────────────────────────────

function taxBlob(row: ProductRow): string {
  return norm(`${s(row.category_parent)} ${s(row.category)} ${s(row.subcategory)}`);
}

function isCoffeeMachines(blob: string, row: ProductRow): boolean {
  const p = norm(s(row.category_parent));
  if (p.includes('coffee') && p.includes('machine')) return true;
  if (/\bcoffee\s*machines?\b/.test(blob)) return true;
  if (blob.includes('espresso') && blob.includes('machine')) return true;
  return false;
}

function isCoffee(blob: string, row: ProductRow): boolean {
  if (isCoffeeMachines(blob, row)) return false;
  const p = norm(s(row.category_parent));
  if (p === 'coffee' || p.endsWith(' coffee')) return true;
  if (blob.includes('coffee') && !/\bcoffee\s*machines?\b/.test(blob)) return true;
  return false;
}

function isKitchen(blob: string, row: ProductRow): boolean {
  const p = norm(s(row.category_parent));
  return (p.includes('kitchen') && p.includes('appliance')) || blob.includes('kitchen appliance');
}

function isHome(blob: string, row: ProductRow): boolean {
  const p = norm(s(row.category_parent));
  return (p.includes('home') && p.includes('appliance')) || blob.includes('home appliance');
}

function isPersonal(blob: string, row: ProductRow): boolean {
  const p = norm(s(row.category_parent));
  return (p.includes('personal') && p.includes('care')) || blob.includes('personal care');
}

function isHealthCare(blob: string): boolean {
  return /\bhealth\s*care\b/.test(blob) || blob.includes('healthcare');
}

function isAirConditioner(blob: string): boolean {
  const b = blob.toLowerCase();
  if (/\bair\s+conditioners?\b/.test(b)) return true;
  if (/\bair\s*conditioning\b/.test(b)) return true;
  if (/\bportable\s*ac\b/.test(b)) return true;
  if (/\bsplit\s*ac\b/.test(b)) return true;
  if (/\bducted\s*ac\b/.test(b)) return true;
  if (/\bwindow\s*ac\b/.test(b)) return true;
  if (b.includes('air conditioner')) return true;
  return false;
}

function bucketsForRow(row: ProductRow): BucketId[] {
  const blob = taxBlob(row);
  const result: BucketId[] = [];
  if (isCoffeeMachines(blob, row)) result.push('coffee_machines');
  if (isCoffee(blob, row))         result.push('coffee');
  if (isKitchen(blob, row))        result.push('kitchen');
  if (isHome(blob, row))           result.push('home');
  if (isPersonal(blob, row))       result.push('personal');
  return result;
}

// ─── CATEGORY ROW TAXONOMY ───────────────────────────────────────────────────
// Used for matching rows in the `categories` table (not products).

function catBlob(cat: CategoryRow): string {
  return norm(`${s(cat.name_en)} ${s(cat.name_ar)} ${s(cat.name)} ${s(cat.slug)} ${s(cat.parent_slug)}`);
}

function catIsHealthCare(cat: CategoryRow): boolean {
  const b = catBlob(cat);
  return /\bhealth\s*care\b/.test(b) || b.includes('healthcare');
}

function catIsAirConditioner(cat: CategoryRow): boolean {
  const b = catBlob(cat);
  return /\bair\s+conditioners?\b/.test(b);
}

// ─── HIT EVALUATION ──────────────────────────────────────────────────────────

type HitReason = {
  healthCare: boolean;
  airConditioner: boolean;
  brand: { bucket: BucketId; canon: string } | null;
  /** Brand blocked regardless of vertical (aligns with storefront denylist / cleanup). */
  universalBrand: string | null;
};

function evaluateHit(row: ProductRow): HitReason | null {
  const blob  = taxBlob(row);
  const canon = canonBrand(s(row.brand));

  const universal = UNIVERSAL_BLOCKED_BRANDS.has(canon) ? canon : null;

  const healthCare    = isHealthCare(blob);
  const airConditioner = isAirConditioner(blob);

  let brand: HitReason['brand'] = null;
  for (const bucket of bucketsForRow(row)) {
    if (BLOCKED_BRANDS[bucket].has(canon)) {
      brand = { bucket, canon };
      break;
    }
  }

  if (!healthCare && !airConditioner && !brand && !universal) return null;
  return { healthCare, airConditioner, brand, universalBrand: universal };
}

function reasonLabel(r: HitReason): string {
  const parts: string[] = [];
  if (r.healthCare)     parts.push('health_care_taxonomy');
  if (r.airConditioner) parts.push('air_conditioner_taxonomy');
  if (r.universalBrand) parts.push(`universal_blocked_brand:${r.universalBrand}`);
  if (r.brand)          parts.push(`blocked_brand:${r.brand.bucket}:${r.brand.canon}`);
  return parts.join(' | ');
}

// ─── ARCHIVE PAYLOAD BUILDERS ────────────────────────────────────────────────

function buildProductArchive(probe: ProductRow, reason: string): Record<string, unknown> {
  const tag = `[catalog-cleanup ${RUN_TS}]`;
  const patch: Record<string, unknown> = {
    is_active:      false,
    client_approved: false,
    visible:        false,
  };
  if ('needs_review'      in probe) patch.needs_review      = true;
  if ('hidden'            in probe) patch.hidden            = true;
  if ('archived'          in probe) patch.archived          = true;
  if ('activation_status' in probe) patch.activation_status = 'archived';
  if ('deleted_at'        in probe) patch.deleted_at        = RUN_TS;
  if ('correction_notes'  in probe) {
    const prev = typeof probe.correction_notes === 'string' ? probe.correction_notes.trim() : '';
    patch.correction_notes = prev ? `${prev}\n${tag}: ${reason}` : `${tag}: ${reason}`;
  }
  return patch;
}

function buildCategoryArchive(probe: CategoryRow): Record<string, unknown> {
  const tag = `[catalog-cleanup ${RUN_TS}]`;
  const patch: Record<string, unknown> = { is_active: false };
  if ('hidden' in probe) patch.hidden = true;
  if ('correction_notes' in probe) {
    const prev = typeof probe.correction_notes === 'string' ? probe.correction_notes.trim() : '';
    patch.correction_notes = prev
      ? `${prev}\n${tag}: category archived — health care / air conditioner cleanup`
      : `${tag}: category archived — health care / air conditioner cleanup`;
  }
  return patch;
}

// ─── BATCH CHUNKER ───────────────────────────────────────────────────────────

function inChunks<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// ─── PAGINATED FETCH ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll<T>(
  client: any,
  table: string,
  select: string,
): Promise<T[]> {
  const PAGE = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from(table).select(select).range(from, from + PAGE - 1);
    if (error) throw new Error(`fetchAll(${table}): ${error.message}`);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE) break;
  }
  return rows;
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  parseEnvLocal();

  const apply            = process.argv.includes('--apply');
  const confirmHardDelete = process.argv.includes('--confirm-hard-delete');

  if (confirmHardDelete && !apply) {
    console.error(`${TAG} ERROR: --confirm-hard-delete requires --apply. Aborting.`);
    process.exit(1);
  }

  const supabaseUrl  = (process.env.NEXT_PUBLIC_SUPABASE_URL  ?? process.env.SUPABASE_URL ?? '').trim();
  const serviceKey   = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const anonKey      = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const readKey      = serviceKey || anonKey;

  if (!supabaseUrl || !readKey) {
    throw new Error('Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY for read-only dry-run).');
  }
  if (apply && !serviceKey) {
    throw new Error('--apply requires SUPABASE_SERVICE_ROLE_KEY. Anon key cannot perform deletes or updates.');
  }

  const client = createClient(supabaseUrl, apply ? serviceKey : readKey);

  // ── 1. Load all products ────────────────────────────────────────────────────

  console.log(`${TAG} loading all products...`);
  const products = await fetchAll<ProductRow>(client, 'products', '*');
  console.log(`${TAG} ${products.length} products loaded`);

  // ── 2. Load all order_items product_ids ────────────────────────────────────
  //    Only product_id is needed — avoids pulling full order row payload.

  console.log(`${TAG} loading order_items (product_id refs)...`);
  const orderItemRefs = await fetchAll<{ product_id: string | null }>(
    client, 'order_items', 'product_id',
  );
  const orderedIds = new Set<string>(
    orderItemRefs.map((r) => r.product_id ?? '').filter(Boolean),
  );
  console.log(`${TAG} ${orderedIds.size} distinct product_ids referenced in order_items`);

  // ── 3. Load all categories ──────────────────────────────────────────────────

  console.log(`${TAG} loading categories...`);
  const categories = await fetchAll<CategoryRow>(client, 'categories', '*');
  console.log(`${TAG} ${categories.length} categories loaded`);

  // ── 4. Evaluate product hits ────────────────────────────────────────────────

  type ProductHit = { row: ProductRow; reason: HitReason };
  const hits: ProductHit[] = [];
  for (const row of products) {
    const reason = evaluateHit(row);
    if (reason) hits.push({ row, reason });
  }

  // ── 5. Split into hard-delete vs archive ────────────────────────────────────

  const toHardDelete: ProductHit[] = [];
  const toArchive:    ProductHit[] = [];

  for (const hit of hits) {
    const id = s(hit.row.id);
    if (!id) continue;
    (orderedIds.has(id) ? toArchive : toHardDelete).push(hit);
  }

  // ── 6. Category-level decisions ─────────────────────────────────────────────
  //    For each target category row:
  //      - find all products whose taxonomy matches that section
  //      - if ANY of those products are in orderedIds → archive the category
  //      - otherwise → hard-delete the category

  // Product-level taxonomy sets (all products, not just matched hits)
  const allHealthCareProductIds = new Set(
    products.filter((p) => isHealthCare(taxBlob(p))).map((p) => s(p.id)).filter(Boolean),
  );
  const allAirConProductIds = new Set(
    products.filter((p) => isAirConditioner(taxBlob(p))).map((p) => s(p.id)).filter(Boolean),
  );

  const healthCareHasOrderRef  = Array.from(allHealthCareProductIds).some((id) => orderedIds.has(id));
  const airConHasOrderRef      = Array.from(allAirConProductIds).some((id) => orderedIds.has(id));

  type CatAction = {
    cat:    CategoryRow;
    action: 'hard-delete' | 'archive';
    section: 'health_care' | 'air_conditioner';
    productsInSection: number;
    orderedProductsBlocking: number;
  };

  const catActions: CatAction[] = [];

  for (const cat of categories) {
    const section: 'health_care' | 'air_conditioner' | null =
      catIsHealthCare(cat)     ? 'health_care'
      : catIsAirConditioner(cat) ? 'air_conditioner'
      : null;
    if (!section) continue;

    const [hasOrderRef, sectionProductCount, orderedCount] =
      section === 'health_care'
        ? [healthCareHasOrderRef, allHealthCareProductIds.size, Array.from(allHealthCareProductIds).filter((id) => orderedIds.has(id)).length]
        : [airConHasOrderRef,     allAirConProductIds.size,     Array.from(allAirConProductIds).filter((id) => orderedIds.has(id)).length];

    catActions.push({
      cat,
      action: hasOrderRef ? 'archive' : 'hard-delete',
      section,
      productsInSection: sectionProductCount,
      orderedProductsBlocking: orderedCount,
    });
  }

  // ── 7. Build report ─────────────────────────────────────────────────────────

  const sample50 = hits.slice(0, 50).map((h) => ({
    id:              s(h.row.id),
    name:            s(h.row.name_en) || s(h.row.name) || '(unnamed)',
    brand:           s(h.row.brand)         || null,
    category_parent: s(h.row.category_parent) || null,
    category:        s(h.row.category)        || null,
    fate:            orderedIds.has(s(h.row.id)) ? 'archive' : 'hard-delete',
    reason:          reasonLabel(h.reason),
  }));

  const catSummary = catActions.map((a) => ({
    id:                      s(a.cat.id),
    name:                    s(a.cat.name_en) || s(a.cat.name),
    slug:                    s(a.cat.slug),
    section:                 a.section,
    action:                  a.action,
    productsInSection:       a.productsInSection,
    orderedProductsBlocking: a.orderedProductsBlocking,
  }));

  const stats = {
    totalProductsFetched:        products.length,
    distinctOrderedProductIds:   orderedIds.size,
    matchedProducts:             hits.length,
    hardDeleteEligible:          toHardDelete.length,
    archiveFallback:             toArchive.length,
    categoriesTargeted:          catActions.length,
    categoriesHardDeleteEligible: catActions.filter((c) => c.action === 'hard-delete').length,
    categoriesArchiveFallback:    catActions.filter((c) => c.action === 'archive').length,
  };

  const dryRunReport = {
    generatedAt: RUN_TS,
    mode: 'dry-run',
    stats,
    categories: catSummary,
    sample50Products: sample50,
  };

  // ── 8. Print summary ────────────────────────────────────────────────────────

  const HR = '═'.repeat(64);
  console.log(`\n${HR}`);
  console.log(`${TAG} DRY-RUN SUMMARY`);
  console.log(HR);
  console.log(`  Total products fetched:           ${stats.totalProductsFetched}`);
  console.log(`  Distinct ordered product IDs:     ${stats.distinctOrderedProductIds}`);
  console.log(`  Matched (blocked) products:       ${stats.matchedProducts}`);
  console.log(`  ├─ Hard-delete eligible:          ${stats.hardDeleteEligible}  (no order_items ref)`);
  console.log(`  └─ Archive fallback:              ${stats.archiveFallback}  (has order_items ref — NOT deleted)`);
  console.log(`  Categories targeted:              ${stats.categoriesTargeted}`);
  console.log(`  ├─ Category hard-delete eligible: ${stats.categoriesHardDeleteEligible}`);
  console.log(`  └─ Category archive fallback:     ${stats.categoriesArchiveFallback}`);
  console.log('');
  if (catActions.length > 0) {
    console.log('  Category actions:');
    for (const a of catSummary) {
      const flag = a.action === 'hard-delete' ? 'DELETE' : 'ARCHIVE';
      console.log(`    [${flag}] ${a.name} (${a.slug}) — ${a.productsInSection} section products, ${a.orderedProductsBlocking} order-linked`);
    }
    console.log('');
  }
  console.log(`  Sample (up to 50) matched products:`);
  for (const p of sample50) {
    const flag = p.fate === 'hard-delete' ? 'DELETE' : 'ARCHIVE';
    console.log(`    [${flag}] ${p.name} | brand=${p.brand ?? '-'} | ${p.category_parent ?? '-'} / ${p.category ?? '-'}`);
  }
  console.log(HR);

  // ── 9. Write dry-run report ─────────────────────────────────────────────────

  const reportsDir = path.join(process.cwd(), 'reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

  const dryRunPath = path.join(reportsDir, 'catalog-hard-delete-dry-run.json');
  fs.writeFileSync(dryRunPath, JSON.stringify(dryRunReport, null, 2), 'utf8');
  const finalDryPath = path.join(reportsDir, 'final-hard-delete-dry-run.json');
  fs.writeFileSync(finalDryPath, JSON.stringify(dryRunReport, null, 2), 'utf8');
  console.log(`\n${TAG} dry-run report: ${dryRunPath}`);
  console.log(`${TAG} dry-run report (final delivery): ${finalDryPath}`);

  // ── 10. Guard — require both flags ─────────────────────────────────────────

  if (!apply || !confirmHardDelete) {
    console.log(`\n${TAG} DRY RUN COMPLETE — no changes made.`);
    console.log(`${TAG} To apply permanently:\n`);
    console.log(`  npx tsx scripts/catalog/delete-blocked-catalog-products.ts --apply --confirm-hard-delete\n`);
    return;
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  APPLY — destructive from here
  // ══════════════════════════════════════════════════════════════════════════

  console.log(`\n${HR}`);
  console.log(`${TAG} *** APPLYING — ${toHardDelete.length} hard deletes + ${toArchive.length} archives ***`);
  console.log(HR);

  const applyStats = {
    hardDeleted:       { count: 0, errors: 0, ids: [] as string[] },
    archived:          { count: 0, errors: 0 },
    catHardDeleted:    { count: 0, errors: 0, ids: [] as string[] },
    catArchived:       { count: 0, errors: 0 },
  };

  // ── 10a. Hard-delete products (batch 500) ─────────────────────────────────

  const hardDeleteIds = toHardDelete.map((h) => s(h.row.id)).filter(Boolean);
  if (hardDeleteIds.length > 0) {
    console.log(`${TAG} hard-deleting ${hardDeleteIds.length} products in batches of 500 (children first)...`);
    for (const batch of inChunks(hardDeleteIds, 500)) {
      const tables = ['product_reviews', 'product_images', 'bundle_items', 'product_variants'] as const;
      for (const tbl of tables) {
        const { error: chErr } = await client.from(tbl).delete().in('product_id', batch);
        if (chErr && !/does not exist|42P01|schema cache/i.test(chErr.message)) {
          console.warn(`${TAG} ${tbl} delete warning: ${chErr.message}`);
        }
      }
      const { error } = await client.from('products').delete().in('id', batch);
      if (error) {
        console.error(`${TAG} batch delete error: ${error.message}`);
        applyStats.hardDeleted.errors += batch.length;
      } else {
        applyStats.hardDeleted.count += batch.length;
        applyStats.hardDeleted.ids.push(...batch);
      }
    }
    console.log(`${TAG} hard-deleted ${applyStats.hardDeleted.count} (errors: ${applyStats.hardDeleted.errors})`);
  }

  // ── 10b. Soft-archive order-linked products ──────────────────────────────

  if (toArchive.length > 0) {
    console.log(`${TAG} archiving ${toArchive.length} order-linked products...`);
    for (const hit of toArchive) {
      const id = s(hit.row.id);
      if (!id) { applyStats.archived.errors += 1; continue; }
      const payload = buildProductArchive(hit.row, reasonLabel(hit.reason));
      const { error } = await client.from('products').update(payload).eq('id', id);
      if (error) {
        console.error(`${TAG} archive ${id}: ${error.message}`);
        applyStats.archived.errors += 1;
      } else {
        applyStats.archived.count += 1;
      }
    }
    console.log(`${TAG} archived ${applyStats.archived.count} (errors: ${applyStats.archived.errors})`);
  }

  // ── 10c. Category actions ────────────────────────────────────────────────
  //    Load full category rows first so probe-based column checks work.

  const targetCatIds = catActions.map((a) => s(a.cat.id)).filter(Boolean);
  const catFullById = new Map<string, CategoryRow>();

  if (targetCatIds.length > 0) {
    const { data: fullCats, error: fcErr } = await client
      .from('categories').select('*').in('id', targetCatIds);
    if (fcErr) {
      console.error(`${TAG} could not load full category rows: ${fcErr.message}`);
    } else {
      for (const c of (fullCats ?? []) as CategoryRow[]) catFullById.set(s(c.id), c);
    }
  }

  for (const action of catActions) {
    const catId  = s(action.cat.id);
    if (!catId) continue;
    const fullRow = catFullById.get(catId) ?? action.cat;

    if (action.action === 'hard-delete') {
      const { error } = await client.from('categories').delete().eq('id', catId);
      if (error) {
        console.error(`${TAG} category delete ${catId}: ${error.message}`);
        applyStats.catHardDeleted.errors += 1;
      } else {
        applyStats.catHardDeleted.count += 1;
        applyStats.catHardDeleted.ids.push(catId);
        console.log(`${TAG} category deleted: ${s(action.cat.name_en) || s(action.cat.name)} (${s(action.cat.slug)})`);
      }
    } else {
      const payload = buildCategoryArchive(fullRow);
      const { error } = await client.from('categories').update(payload).eq('id', catId);
      if (error) {
        console.error(`${TAG} category archive ${catId}: ${error.message}`);
        applyStats.catArchived.errors += 1;
      } else {
        applyStats.catArchived.count += 1;
        console.log(`${TAG} category archived: ${s(action.cat.name_en) || s(action.cat.name)} (${s(action.cat.slug)})`);
      }
    }
  }

  // ── 10d. Write apply report ────────────────────────────────────────────────

  const applyReport = {
    ...dryRunReport,
    mode: 'apply',
    appliedAt: RUN_TS,
    applyStats,
  };
  const applyPath = path.join(reportsDir, 'catalog-hard-delete-apply.json');
  fs.writeFileSync(applyPath, JSON.stringify(applyReport, null, 2), 'utf8');
  const finalApplyPath = path.join(reportsDir, 'final-hard-delete-apply.json');
  fs.writeFileSync(finalApplyPath, JSON.stringify(applyReport, null, 2), 'utf8');

  console.log(`\n${HR}`);
  console.log(`${TAG} APPLY COMPLETE`);
  console.log(HR);
  console.log(`  Products hard-deleted:    ${applyStats.hardDeleted.count}  (errors: ${applyStats.hardDeleted.errors})`);
  console.log(`  Products archived:        ${applyStats.archived.count}  (errors: ${applyStats.archived.errors})`);
  console.log(`  Categories hard-deleted:  ${applyStats.catHardDeleted.count}  (errors: ${applyStats.catHardDeleted.errors})`);
  console.log(`  Categories archived:      ${applyStats.catArchived.count}  (errors: ${applyStats.catArchived.errors})`);
  console.log(`  Apply report:             ${applyPath}`);
  console.log(`  Apply report (final):     ${finalApplyPath}`);
  console.log(HR + '\n');
}

main().catch((e) => {
  console.error(TAG, e instanceof Error ? e.message : String(e));
  process.exit(1);
});
