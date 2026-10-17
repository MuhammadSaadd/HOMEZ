/**
 * Deactivate legacy appliance/demo catalog rows before Raya refresh.
 *
 * Default: dry-run (no writes). Pass --apply to persist.
 *
 *   npx tsx scripts/deactivate-old-appliance-products.ts
 *   npx tsx scripts/deactivate-old-appliance-products.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type ProductRow = Record<string, unknown>;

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
  return typeof v === 'string' ? v.trim() : '';
}

/** Categories/subcategories from the legacy appliance import (narrow; does not match Raya `reference_source`). */
const LEGACY_APPLIANCE_SNIPPETS = [
  'small appliances',
  'kitchen appliances',
  'large appliances',
  'coffee machines',
  'floor care',
  'vacuum',
  'steam mop',
  'kitchen appliance',
];

function isRayaRow(row: ProductRow): boolean {
  return s(row.reference_source).toLowerCase() === 'raya';
}

function matchesLegacyApplianceOrDemo(row: ProductRow): boolean {
  const catBlob = `${s(row.category)} ${s(row.subcategory)}`.toLowerCase();
  const applianceHit = LEGACY_APPLIANCE_SNIPPETS.some((k) => catBlob.includes(k));

  const nameBlob = `${s(row.name)} ${s(row.name_en)} ${s(row.source_notes)}`.toLowerCase();
  const demoHit = /\b(demo|test|validation|probe|placeholder|sample\s+row)\b/i.test(nameBlob);

  return applianceHit || demoHit;
}

function rowNeedsDeactivation(row: ProductRow): boolean {
  if (isRayaRow(row)) return false;
  return matchesLegacyApplianceOrDemo(row);
}

async function main(): Promise<void> {
  parseEnvLocal();

  const apply = process.argv.includes('--apply');
  const dryRun = !apply;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey || anonKey;
  if (!supabaseUrl || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  const supabase = createClient(supabaseUrl, key);

  const { data: orderItems, error: oiErr } = await supabase.from('order_items').select('product_id');
  if (oiErr) {
    throw new Error(`order_items: ${oiErr.message}`);
  }
  const orderedIds = new Set(
    (orderItems ?? [])
      .map((r) => s((r as Record<string, unknown>).product_id))
      .filter(Boolean),
  );

  const { data: products, error: pErr } = await supabase.from('products').select('*');
  if (pErr) throw new Error(pErr.message);

  const rows = (products ?? []) as ProductRow[];

  let totalMatched = 0;
  let skippedOrdered = 0;
  let updated = 0;
  let errors = 0;

  /** Rows that match filters and would receive an update (excludes order-linked SKUs). */
  const wouldDeactivate: ProductRow[] = [];

  const payloadBase: Record<string, unknown> = {
    is_active: false,
  };

  const probe = rows[0];
  if (probe && Object.prototype.hasOwnProperty.call(probe, 'client_approved')) payloadBase.client_approved = false;
  if (probe && Object.prototype.hasOwnProperty.call(probe, 'needs_review')) payloadBase.needs_review = true;
  if (probe && Object.prototype.hasOwnProperty.call(probe, 'image_status')) payloadBase.image_status = 'needs_review';

  for (const row of rows) {
    if (!rowNeedsDeactivation(row)) continue;
    totalMatched += 1;
    const id = s(row.id);
    if (!id) {
      errors += 1;
      continue;
    }
    if (orderedIds.has(id)) {
      skippedOrdered += 1;
      continue;
    }

    if (dryRun) {
      wouldDeactivate.push(row);
      updated += 1;
      continue;
    }

    const { error: upErr } = await supabase.from('products').update(payloadBase).eq('id', id);
    if (upErr) {
      errors += 1;
      console.error(`[deactivate] ${id}: ${upErr.message}`);
    } else {
      updated += 1;
    }
  }

  const summary: Record<string, unknown> = {
    mode: dryRun ? 'dry-run' : 'apply',
    totalMatched,
    skippedOrdered,
    updated,
    errors,
  };

  if (dryRun) {
    summary.sampleMatched = wouldDeactivate.slice(0, 10).map((row) => ({
      id: s(row.id),
      name: s(row.name_en) || s(row.name) || null,
      category: s(row.category) || null,
      is_active:
        typeof row.is_active === 'boolean'
          ? row.is_active
          : row.is_active === 1 || row.is_active === 'true'
            ? true
            : row.is_active === 0 || row.is_active === 'false'
              ? false
              : null,
      client_approved:
        typeof row.client_approved === 'boolean'
          ? row.client_approved
          : row.client_approved === 1 || row.client_approved === 'true'
            ? true
            : row.client_approved === 0 || row.client_approved === 'false'
              ? false
              : null,
    }));

    const categoryDistribution: Record<string, number> = {};
    for (const row of wouldDeactivate) {
      const cat = s(row.category) || '(uncategorized)';
      categoryDistribution[cat] = (categoryDistribution[cat] ?? 0) + 1;
    }
    summary.categoryDistribution = categoryDistribution;
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
