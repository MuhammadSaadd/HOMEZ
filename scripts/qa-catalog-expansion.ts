/**
 * Post-import QA — duplicate checks, placeholders, lineage noise, taxonomy smoke.
 *
 * npx tsx scripts/qa-catalog-expansion.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inferBrandFromTitle } from '@/lib/catalog/brandNormalizer';
import { isDeniedPublicBrand, publicBrandLabel } from '@/lib/brandDisplay';
import { normalizeSearchText } from '@/lib/search';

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

function normNameCat(r: Row): string {
  const brand = normalizeSearchText(String(r.brand ?? '').trim());
  const name = normalizeSearchText(String(r.name_en ?? r.name ?? ''));
  const catParent = normalizeSearchText(String(r.category_parent ?? ''));
  if (name.replace(/\s/g, '').length < 10) return '';
  return `${brand}|${name}|${catParent}`;
}

function normUrl(url: unknown): string {
  try {
    const u = new URL(String(url || ''));
    u.hash = '';
    if (u.pathname.endsWith('/') && u.pathname.length > 1) u.pathname = u.pathname.slice(0, -1);
    return u.toString().toLowerCase();
  } catch {
    return String(url ?? '').trim().toLowerCase();
  }
}

async function fetchProducts(client: SupabaseClient<any, 'public'>): Promise<Row[]> {
  const out: Row[] = [];
  let from = 0;
  const chunk = 1000;
  while (true) {
    const { data, error } = await client
      .from('products')
      .select(
        'id, name_en, name, category, category_parent, subcategory, category_slug, reference_url, image_url, image, reference_source, price, brand, is_active',
      )
      .range(from, from + chunk - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < chunk) break;
    from += chunk;
  }
  return out;
}

async function main(): Promise<void> {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing credentials');
  const client = createClient(url, key);
  const rows = await fetchProducts(client);

  const refUrlBuckets = new Map<string, Row[]>();
  const nameBuckets = new Map<string, Row[]>();

  let activeMissingImg = 0;
  let activeMissingPrice = 0;
  let badPublicHints = 0;
  let elalfySuspect = 0;
  let supplierFeedRefs = 0;

  const dist: Record<string, number> = {};

  for (const row of rows) {
    const ref = normUrl(row.reference_url);
    const active = row.is_active !== false;
    const rawRef = row.reference_url;
    if (typeof rawRef === 'string' && rawRef.trim().length > 6) {
      const key = normUrl(rawRef);
      refUrlBuckets.set(key, [...(refUrlBuckets.get(key) ?? []), row]);
    }
    const nk = normNameCat(row);
    if (nk.includes('|') && nk.length > 20) nameBuckets.set(nk, [...(nameBuckets.get(nk) ?? []), row]);

    const parent = String(row.category_parent ?? '').trim() || '?';
    dist[parent] = (dist[parent] ?? 0) + 1;

    if (active && !String(row.image_url ?? row.image ?? '').trim()) activeMissingImg += 1;
    if (active && !(Number(row.price) > 0)) activeMissingPrice += 1;

    const hay = `${row.name_en ?? ''} ${row.name ?? ''} ${row.reference_source ?? ''}`.toLowerCase();
    if (/\belalfy\b|الالفي\b|elalfyeg/i.test(String(row.brand))) badPublicHints += 1;

    const pubBrand = String(row.brand ?? '');
    const pubLbl = publicBrandLabel(pubBrand);
    if (/elalfy|الالفي|\b2b\b|rayshop|cafelax/i.test(pubLbl)) badPublicHints += 1;

    if (hay.includes('elalfy') || hay.includes('elalfyeg')) elalfySuspect += 1;
    const rs = String(row.reference_source ?? '').toLowerCase();
    if (rs.includes('supplier') || rs.includes('elalf')) supplierFeedRefs += 1;

    /* Deny-listed brand surfaced */
    if (pubBrand.trim() && isDeniedPublicBrand(pubBrand)) badPublicHints += 1;
  }

  const duplicateRefUrls = Array.from(refUrlBuckets.entries()).filter(([k, v]) => k && v.length > 1).slice(0, 80);
  const duplicateNameTuples = Array.from(nameBuckets.entries()).filter(([, v]) => v.length > 1).slice(0, 80);

  const coffeeMachinesBleedCoffee = rows.filter((r) => String(r.category_parent) === 'Coffee Machines').filter((r) => {
    const leaf = `${r.category ?? ''}${r.subcategory ?? ''}`.toLowerCase();
    return /\b(bean|grounds|capsule|coffee beans|NESpresso-compatible)\b/i.test(leaf);
  }).length;

  const coffeeBleedMachines = rows.filter((r) => String(r.category_parent) === 'Coffee').filter((r) => {
    const blob = `${r.category ?? ''}${r.subcategory ?? ''}${r.name_en ?? ''}`.toLowerCase();
    return /\b(machine|grinder|espresso\s*mach|maker\b)\b/i.test(blob);
  }).length;

  const brandInferSamples = rows
    .filter((_, i) => i % Math.max(1, Math.floor(rows.length / 200)) === 0)
    .slice(0, 20)
    .map((row) => ({
      id: row.id,
      name: String(row.name_en ?? ''),
      inferred: inferBrandFromTitle(String(row.name_en ?? '')),
      dbBrand: row.brand,
    }));

  const report = {
    scanned: rows.length,
    duplicate_reference_url_clusters: duplicateRefUrls.length ? duplicateRefUrls : [],
    duplicate_name_brand_cat_clusters_preview: duplicateNameTuples.map(([sig, lst]) => ({ sig, count: lst.length, ids: lst.map((x) => x.id) })),
    active_missing_image_approx: activeMissingImg,
    active_missing_price_approx: activeMissingPrice,
    public_field_source_noise_flags: badPublicHints,
    elalfy_keyword_in_title_or_refs: elalfySuspect,
    supplier_feed_reference_sources: supplierFeedRefs,
    category_parent_distribution_preview: Object.fromEntries(
      Object.entries(dist)
        .sort((a, b) => (b[1] as number) - (a[1] as number))
        .slice(0, 20),
    ),
    taxonomyBleedCoffeeMachinesWithConsumableLeafSignals: coffeeMachinesBleedCoffee,
    taxonomyBleedCoffeeShelfWithHardwareSignals: coffeeBleedMachines,
    inferredBrandDrySamples: brandInferSamples,
    sanitySearchChecks: ['philips', 'espresso machine', 'beans', 'vacuum', 'black decker', 'karcher'].map((q) => ({
      query: q,
      note:
        q === 'beans'
          ? 'Expect `/products?q=beans` prioritises Coffee Beans / Ground variants when live data contains them.'
          : 'Smoke via UI after deploy.',
    })),
    exitRecommendation: duplicateRefUrls.length || badPublicHints > 500 ? 'review_required' : 'ok_to_ship',
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
