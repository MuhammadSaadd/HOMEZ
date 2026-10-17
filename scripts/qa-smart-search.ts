/**
 * Smart search QA — compares query behaviour against canned expectations (read-only catalog).
 *
 * npx tsx scripts/qa-smart-search.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expandSearchQuery, getSearchQueryCorrection, smartSearchProducts } from '@/lib/catalog/smartSearch';
import type { Product } from '@/types';
import { sanitizeProductForPublic } from '@/lib/productSanitize';
import { publicBrandLabel } from '@/lib/brandDisplay';

/** Same grid-safe columns as `HOMEPAGE_PRODUCT_SELECT` (avoid importing `storefront.ts` before env). */
const RICH_PRODUCT_SELECT =
  [
    'id',
    'name',
    'name_en',
    'name_ar',
    'category',
    'category_ar',
    'category_slug',
    'price',
    'price_egp',
    'market_price',
    'brand',
    'image',
    'image_url',
    'is_active',
    'stock',
    'stock_count',
    'subcategory',
    'category_parent',
    'images',
    'created_at',
    'is_featured',
    'is_on_sale',
    'old_price_egp',
  ].join(',');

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

async function fetchActiveProducts(
  client: SupabaseClient<any, 'public'>,
  normalizeProduct: (row: Record<string, unknown>) => Product,
): Promise<Product[]> {
  const out: Product[] = [];
  let from = 0;
  const chunk = 1000;
  const richSelect = RICH_PRODUCT_SELECT;
  const baseSelect = 'id,name,brand,price,category,category_slug,is_active';
  while (true) {
    let data: Record<string, unknown>[] | null = null;
    let err = null;
    const primary = await client.from('products').select(richSelect).eq('is_active', true).range(from, from + chunk - 1);
    if (primary.error) {
      const fallback = await client.from('products').select(baseSelect).eq('is_active', true).range(from, from + chunk - 1);
      data = fallback.data as unknown as Record<string, unknown>[] | null;
      err = fallback.error;
    } else {
      data = primary.data as unknown as Record<string, unknown>[] | null;
    }
    if (err) throw err;
    const rows = (data ?? []).map((row) => sanitizeProductForPublic(normalizeProduct(row as Record<string, unknown>)));
    out.push(...rows);
    if (rows.length < chunk) break;
    from += chunk;
  }
  return out;
}

type CaseRow = {
  query: string;
  check: (
    query: string,
    top: Product[],
  ) => { pass: boolean; detail: string };
};

function hasBrand(top: Product[], needle: RegExp): boolean {
  return top.some((p) => needle.test(publicBrandLabel(p.brand) ?? ''));
}

function topHasEspressoGearBeforeCoffeeBeans(top: Product[]): boolean {
  const idxGear = top.findIndex(
    (p) =>
      (p.categoryParent ?? '') === 'Coffee Machines'
      && /espresso|coffee\s+mach/i.test(`${p.category ?? ''} ${p.subcategory ?? ''}`),
  );
  const idxBean = top.findIndex(
    (p) =>
      /bean|ground|خليط/i.test(`${p.name} ${p.category ?? ''}`)
      || ((p.categoryParent ?? '') === 'Coffee' && /bean|grind|_capsule|coffee(?! machines)/i.test(`${p.category} ${p.subcategory ?? ''}`)),
  );
  if (idxGear === -1) return top.length > 0;
  if (idxBean === -1) return true;
  return idxGear < idxBean;
}

function airFryerInTop(top: Product[]): boolean {
  return top.some(
    (p) =>
      /air\s*fry/i.test(`${p.category ?? ''} ${p.subcategory ?? ''} ${p.name}`)
      || /\bAir\s+Fry/i.test(publicBrandLabel(p.brand) ?? ''),
  );
}

const CASES: CaseRow[] = [
  {
    query: 'philip',
    check: (_q, top) => ({
      pass: hasBrand(top, /^philips$/i),
      detail: 'Philips brand in top 5',
    }),
  },
  {
    query: 'phillips',
    check: (_q, top) => ({
      pass: hasBrand(top, /^philips$/i),
      detail: 'Philips brand in top 5',
    }),
  },
  {
    query: 'philips',
    check: (_q, top) => ({
      pass: hasBrand(top, /^philips$/i),
      detail: 'Philips brand in top 5',
    }),
  },
  {
    query: 'black decker',
    check: (_q, top) => ({
      pass: hasBrand(top, /black/i) && top.some((p) => /decker|black/i.test(publicBrandLabel(p.brand) ?? '')),
      detail: 'Black+Decker family in top 5',
    }),
  },
  {
    query: 'black and decker',
    check: (_q, top) => ({
      pass: hasBrand(top, /black/i) && top.some((p) => /decker|black/i.test(publicBrandLabel(p.brand) ?? '')),
      detail: 'Black+Decker family in top 5',
    }),
  },
  {
    query: 'delongi',
    check: (_q, top) => ({
      pass: hasBrand(top, /longhi/i),
      detail: 'De’Longhi in top 5',
    }),
  },
  {
    query: 'airfryer',
    check: (_q, top) => ({
      pass: airFryerInTop(top),
      detail: 'Air fryer shelf signal in top 5',
    }),
  },
  {
    query: 'air frier',
    check: (_q, top) => ({
      pass: airFryerInTop(top),
      detail: 'Air fryer shelf signal in top 5',
    }),
  },
  {
    query: 'cofee',
    check: (_q, top) => ({
      pass: top.some((p) => (p.categoryParent ?? '') === 'Coffee' || /coffee|قهوة/i.test(p.name)),
      detail: 'Coffee-related in top 5',
    }),
  },
  {
    query: 'expresso machine',
    check: (_q, top) => ({
      pass: topHasEspressoGearBeforeCoffeeBeans(top),
      detail: 'Espresso hardware before consumables where both appear',
    }),
  },
  {
    query: 'espresso machine',
    check: (_q, top) => ({
      pass: topHasEspressoGearBeforeCoffeeBeans(top),
      detail: 'Espresso hardware before consumables where both appear',
    }),
  },
  {
    query: 'nespreso',
    check: (_q, top) => ({
      pass: hasBrand(top, /nespresso/i),
      detail: 'Nespresso brand in top 5',
    }),
  },
  {
    query: 'karcher',
    check: (_q, top) => ({
      pass: top.some((p) => /karcher|kärcher/i.test(publicBrandLabel(p.brand) ?? '') || /karcher|vacuum/i.test(p.name)),
      detail: 'Kärcher or vacuum cue',
    }),
  },
  {
    query: 'lavaza',
    check: (_q, top) => ({
      pass: hasBrand(top, /^lavazza$/i),
      detail: 'Lavazza brand in top 5',
    }),
  },
  {
    query: 'coffee beans',
    check: (_q, top) => ({
      pass: top.filter((p) => (p.categoryParent ?? '') === 'Coffee Machines').length
        <= top.filter((p) => (p.categoryParent ?? '') === 'Coffee').length,
      detail: 'Coffee shelf count ≥ Coffee Machines among top 5',
    }),
  },
  {
    query: 'vacuum',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          /vacuum|cleaner|karcher|مكنسة/i.test(`${p.category ?? ''} ${p.subcategory ?? ''} ${p.name}`)
          || ((p.categoryParent ?? '') === 'Small Appliances'),
      ),
      detail: 'Vacuum / small-appliance cue',
    }),
  },

  /* Arabic glossary → English scoring */
  {
    query: 'قلايه هواء',
    check: (_q, top) => ({
      pass: airFryerInTop(top),
      detail: 'Arabic air fryer phrase → air fryer relevance in top 5',
    }),
  },
  {
    query: 'فيليبس',
    check: (_q, top) => ({
      pass: hasBrand(top, /^philips$/i),
      detail: 'Arabic Philips spelling → Philips brand in top 5',
    }),
  },
  {
    query: 'ماكينة قهوة',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          (p.categoryParent ?? '') === 'Coffee Machines'
          || /espresso|coffee\s*mach|coffee machine/i.test(`${p.category ?? ''} ${p.subcategory ?? ''} ${p.name}`),
      ),
      detail: 'Arabic coffee machine → coffee machine / espresso hardware in top 5',
    }),
  },
  {
    query: 'خلاط',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          /blender|hand\s*blender|مخفق|خلاط/i.test(`${p.category ?? ''} ${p.subcategory ?? ''} ${p.name}`),
      ),
      detail: 'Arabic blender → blender shelf signal',
    }),
  },
  {
    query: 'مكنسة',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          /vacuum|cleaner|مكنسة/i.test(`${p.category ?? ''} ${p.subcategory ?? ''} ${p.name}`)
          || ((p.categoryParent ?? '') === 'Small Appliances'),
      ),
      detail: 'Arabic vacuum → vacuum / small appliance cue',
    }),
  },
  {
    query: 'بلاك اند ديكر',
    check: (_q, top) => ({
      pass: hasBrand(top, /black/i) && top.some((p) => /decker|black/i.test(publicBrandLabel(p.brand) ?? '')),
      detail: 'Arabic Black+Decker → brand family in top 5',
    }),
  },
  {
    query: 'ديلونجي',
    check: (_q, top) => ({
      pass: hasBrand(top, /longhi/i),
      detail: 'Arabic De’Longhi → brand in top 5',
    }),
  },
  {
    query: 'بن',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          (p.categoryParent ?? '') === 'Coffee'
          && /bean|حبوب|قهوة|coffee|ground|grind/i.test(`${p.name} ${p.category ?? ''}`),
      ),
      detail: 'Arabic بن → coffee beans / coffee shelf relevance',
    }),
  },
  {
    query: 'كبسولات',
    check: (_q, top) => ({
      pass: top.some(
        (p) =>
          /capsule|كبسول|nespresso|dolce|\bpods?\b/i.test(`${p.name} ${p.category ?? ''} ${p.subcategory ?? ''}`)
          || ((p.categoryParent ?? '') === 'Coffee' && /capsule/i.test(`${p.category} ${p.subcategory}`)),
      ),
      detail: 'Arabic كبسولات → capsules / compatible coffee cues',
    }),
  },
];

const WHITESPACE_EQUIVS: { baseline: string; variants: string[] }[] = [
  {
    baseline: 'philips',
    variants: ['philips ', ' philips'],
  },
  {
    baseline: 'black decker',
    variants: ['black  decker', 'black decker  ', ' black decker '],
  },
  {
    baseline: 'airfryer',
    variants: [' airfryer ', 'airfryer  '],
  },
  {
    baseline: 'expresso machine',
    variants: ['expresso  machine ', ' expresso  machine ', 'expresso\tmachine\r\n'],
  },
];

async function main(): Promise<void> {
  parseEnvLocal();
  const { normalizeProduct } = await import('@/lib/storefront');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase env');
  const client = createClient(url, key);
  const products = await fetchActiveProducts(client, normalizeProduct);

  const report: unknown[] = [];
  let failures = 0;

  for (const c of CASES) {
    const ranked = smartSearchProducts(products, c.query);
    const top = ranked.slice(0, 5);
    const expanded = expandSearchQuery(c.query);
    const verdict = c.check(c.query, top);
    if (!verdict.pass) failures += 1;
    report.push({
      query: c.query,
      correctedQuery: expanded.normalized !== expanded.synonymExpanded ? expanded.synonymExpanded : null,
      expansionNote: expanded.didExpand ? 'synonym/expansion pipeline applied' : 'normalized only',
      resultCount: ranked.length,
      top5: top.map((p) => ({
        name: p.name_en || p.name,
        brand: publicBrandLabel(p.brand),
        categoryParent: p.categoryParent,
        category: p.category ?? p.subcategory,
      })),
      passExpectation: verdict.pass,
      expectationDetail: verdict.detail,
    });
  }

  const wsReport: unknown[] = [];
  for (const group of WHITESPACE_EQUIVS) {
    const baseRank = smartSearchProducts(products, group.baseline);
    const baseSlice = baseRank.slice(0, 5).map((p) => String(p.id));
    const baseCorr = getSearchQueryCorrection(group.baseline);
    for (const variant of group.variants) {
      const vRank = smartSearchProducts(products, variant);
      const vSlice = vRank.slice(0, 5).map((p) => String(p.id));
      const countOk = vRank.length === baseRank.length;
      const topsOk = JSON.stringify(vSlice) === JSON.stringify(baseSlice);
      const vCorr = getSearchQueryCorrection(variant);
      const corrOk = (baseCorr?.labelEn ?? '') === (vCorr?.labelEn ?? '');
      const pass = countOk && topsOk && corrOk;
      if (!pass) failures += 1;
      wsReport.push({
        baseline: group.baseline,
        variant,
        baselineCount: baseRank.length,
        variantCount: vRank.length,
        topIdsMatch: topsOk && countOk,
        correctionConsistentWithBaseline: corrOk,
        correctionVariant: vCorr?.labelEn ?? null,
        passExpectation: pass,
      });
    }
  }

  console.log(
    JSON.stringify({ scannedProducts: products.length, failures, results: report, whitespaceParity: wsReport }, null, 2),
  );
  process.exit(failures > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
