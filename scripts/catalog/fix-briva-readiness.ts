/**
 * Normalize BRIVA vendor label and optionally activate rows that meet completeness gates.
 *
 * Default: dry-run. Writes require SUPABASE_SERVICE_ROLE_KEY and --apply.
 * Does not change category. Does not DELETE rows. Never activates without price > 0
 * and a storefront-resolvable image (see resolveStorefrontPrimaryImageUrl).
 *
 * npx tsx scripts/catalog/fix-briva-readiness.ts
 * npx tsx scripts/catalog/fix-briva-readiness.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { resolveStorefrontPrimaryImageUrl } from '@/lib/storefrontNormalize';

type Row = Record<string, unknown>;
const TAG = '[fix-briva-readiness]';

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

function nameBlob(row: Row): string {
  return `${s(row.name)} ${s(row.name_en)} ${s(row.name_ar)}`.toLowerCase();
}

/** Name/title cues or brand cues per task spec (union). */
function isLikelyBrivaRow(row: Row): boolean {
  const blob = nameBlob(row);
  const nameHit = /\bbriva\b|\bbrivia\b/i.test(blob);
  const brand = s(row.brand);
  const brandHit = /\bbriva\b|\bbrivia\b/i.test(brand);
  return nameHit || brandHit;
}

function hasPositivePrice(row: Row): boolean {
  const raw = row.price ?? row.price_egp;
  if (raw === null || raw === undefined) return false;
  const p = Number(raw);
  return Number.isFinite(p) && p > 0;
}

/** Coffee / espresso vertical only — do not remap categories; used for reporting. */
function coffeeVerticalOk(row: Row): boolean {
  const parent = s(row.category_parent).toLowerCase();
  const cat = s(row.category).toLowerCase();
  const sub = s(row.subcategory).toLowerCase();
  const hay = `${parent} ${cat} ${sub}`;
  if (hay.includes('coffee machine') || parent.includes('coffee machine')) return true;
  if ((parent.includes('coffee') || cat.includes('coffee') || sub.includes('coffee'))
    && !hay.includes('coffee machine')) return true;
  return false;
}

function buildActivationPayload(sample: Row): Record<string, unknown> {
  const o: Record<string, unknown> = {
    client_approved: true,
    is_active: true,
    needs_review: false,
  };
  if (Object.prototype.hasOwnProperty.call(sample, 'activation_status')) {
    o.activation_status = 'approved';
  }
  if (Object.prototype.hasOwnProperty.call(sample, 'review_status')) {
    o.review_status = 'approved';
  }
  return o;
}

async function main(): Promise<void> {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const readKey = serviceKey || anonKey;

  if (!supabaseUrl || !readKey) {
    console.error(`${TAG} Missing NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.`);
    process.exit(1);
  }

  if (apply && !serviceKey) {
    console.error(`${TAG} --apply requires SUPABASE_SERVICE_ROLE_KEY locally.`);
    process.exit(1);
  }

  const client = createClient(supabaseUrl, readKey);
  const writeClient = serviceKey ? createClient(supabaseUrl, serviceKey) : null;

  const pageSize = 1000;
  const all: Row[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client.from('products').select('*').range(from, from + pageSize - 1);
    if (error) {
      console.error(`${TAG} fetch error: ${error.message}`);
      process.exit(1);
    }
    const chunk = (data ?? []) as Row[];
    all.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  const brivaRows = all.filter(isLikelyBrivaRow);
  const schemaProbe = all[0] ?? {};
  const needsBrandCanonical = brivaRows.filter((r) => s(r.brand).toLowerCase() !== 'briva');

  type RowBrief = {
    id: string;
    name?: string | null;
    brand?: string | null;
    category_parent?: string | null;
    category?: string | null;
  };

  function brief(row: Row): RowBrief {
    return {
      id: s(row.id),
      name: s(row.name_en) || s(row.name) || null,
      brand: s(row.brand) || null,
      category_parent: s(row.category_parent) || null,
      category: s(row.category) || null,
    };
  }

  const withPrice = brivaRows.filter(hasPositivePrice);
  const withImage = brivaRows.filter((r) => resolveStorefrontPrimaryImageUrl(r).length > 0);
  const activationReady = brivaRows.filter(
    (r) => hasPositivePrice(r) && resolveStorefrontPrimaryImageUrl(r).length > 0,
  );
  const notReady = brivaRows.filter(
    (r) => !(hasPositivePrice(r) && resolveStorefrontPrimaryImageUrl(r).length > 0),
  );

  const blockedReasons = notReady.map((r) => {
    const reasons: string[] = [];
    if (!hasPositivePrice(r)) reasons.push('price null or ≤ 0');
    if (!resolveStorefrontPrimaryImageUrl(r)) reasons.push('no resolvable storefront image');
    return { row: brief(r), blockedBecause: reasons };
  });

  const coffeeOk = brivaRows.filter(coffeeVerticalOk);
  const notCoffeeVertical = brivaRows.filter((r) => !coffeeVerticalOk(r)).map(brief);

  const summary = {
    mode: apply ? 'apply' : 'dry-run',
    keyMode: serviceKey ? 'service_role_reads' : 'anon_reads',
    totalProductsScanned: all.length,
    brivaRowsMatched: brivaRows.length,
    matchedSample: brivaRows.slice(0, 20).map(brief),
    rowsNeedingBrandBriva: needsBrandCanonical.length,
    idsNeedingBrand: needsBrandCanonical.map((r) => s(r.id)),
    pricedCount: withPrice.length,
    imagedCount: withImage.length,
    activationEligibleCount: activationReady.length,
    activationEligible: activationReady.map(brief),
    notActivationEligibleSample: blockedReasons.slice(0, 25),
    notActivationEligibleTotal: notReady.length,
    coffeeVerticalClassification: {
      inCoffeeCoffeeMachinesBuckets: coffeeOk.length,
      otherVerticalsReportingOnly: notCoffeeVertical,
    },
    applyWould: {
      setBrandCanonicalIds: apply ? '(executing)' : needsBrandCanonical.map((r) => s(r.id)),
      activateEligibleIds:
        apply ? '(executing)' : activationReady.map((r) => s(r.id)),
    },
    notes: [
      'Category fields are never updated by this script.',
      'Activation fields only patch rows that already have price>0 AND resolvable storefront image.',
    ],
  };

  console.log(JSON.stringify(summary, null, 2));

  if (!apply) {
    console.log(`${TAG} dry-run OK. Pass --apply with SUPABASE_SERVICE_ROLE_KEY to persist (still skips incomplete activation).`);
    return;
  }

  if (!writeClient) return;

  const activationIdSet = new Set(activationReady.map((r) => s(r.id)));

  let brandUpdates = 0;
  let brandErrors = 0;
  let actUpdates = 0;
  let actErrors = 0;

  for (const row of brivaRows) {
    const id = s(row.id);
    if (!id) continue;

    if (s(row.brand).toLowerCase() !== 'briva') {
      const { error } = await writeClient.from('products').update({ brand: 'Briva' }).eq('id', id);
      if (error) {
        brandErrors += 1;
        console.error(`${TAG} brand update ${id}: ${error.message}`);
      } else {
        brandUpdates += 1;
      }
    }

    if (activationIdSet.has(id)) {
      const patch = buildActivationPayload(schemaProbe);
      const { error } = await writeClient.from('products').update(patch).eq('id', id);
      if (error) {
        actErrors += 1;
        console.error(`${TAG} activate ${id}: ${error.message}`);
      } else {
        actUpdates += 1;
      }
    }
  }

  console.log(JSON.stringify({
    applies: `${TAG} wrote brand=${brandUpdates} brandErrors=${brandErrors} activated=${actUpdates} activateErrors=${actErrors}`,
  }));
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
