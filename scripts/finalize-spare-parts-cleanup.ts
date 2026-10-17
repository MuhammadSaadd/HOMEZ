/**
 * Soft-remove legacy spare-part rows and normalize the new SPARE-IMPORT-* review dataset.
 *
 * Usage:
 *   npx tsx scripts/finalize-spare-parts-cleanup.ts
 *   npx tsx scripts/finalize-spare-parts-cleanup.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

type CountResult = {
  oldSpareParts: number;
  importedSpareParts: number;
  oldStillPublicLike: number;
  importedReviewReady: number;
};

async function exactCount(query: PromiseLike<{ count: number | null; error: { message?: string } | null }>) {
  const { count, error } = await query;
  if (error) throw new Error(error.message ?? 'Count failed');
  return count ?? 0;
}

async function collectCounts(client: SupabaseClient): Promise<CountResult> {
  const oldBase = client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_parent', 'Spare Parts')
    .not('sku', 'like', 'SPARE-IMPORT-%');

  const importedBase = client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .like('sku', 'SPARE-IMPORT-%');

  const oldPublicLike = client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_parent', 'Spare Parts')
    .not('sku', 'like', 'SPARE-IMPORT-%')
    .eq('is_active', true)
    .eq('client_approved', true)
    .eq('hidden', false)
    .eq('archived', false)
    .is('deleted_at', null);

  const importedReady = client
    .from('products')
    .select('id', { count: 'exact', head: true })
    .like('sku', 'SPARE-IMPORT-%')
    .eq('category', 'Spare Parts')
    .eq('category_parent', 'Spare Parts')
    .eq('subcategory', 'Replacement Parts')
    .eq('hidden', false)
    .eq('archived', false)
    .is('deleted_at', null)
    .eq('needs_review', true)
    .eq('review_status', 'pending')
    .eq('activation_status', 'review');

  const [oldSpareParts, importedSpareParts, oldStillPublicLike, importedReviewReady] =
    await Promise.all([
      exactCount(oldBase),
      exactCount(importedBase),
      exactCount(oldPublicLike),
      exactCount(importedReady),
    ]);

  return { oldSpareParts, importedSpareParts, oldStillPublicLike, importedReviewReady };
}

async function main() {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const before = await collectCounts(client);

  if (apply) {
    const oldPatch = {
      is_active: false,
      client_approved: false,
      hidden: true,
      archived: true,
      needs_review: true,
      activation_status: 'archived',
      review_status: 'old_spare_parts_removed',
    };
    const importedPatch = {
      category: 'Spare Parts',
      category_parent: 'Spare Parts',
      subcategory: 'Replacement Parts',
      hidden: false,
      archived: false,
      deleted_at: null,
      needs_review: true,
      review_status: 'pending',
      activation_status: 'review',
    };

    const oldUpdate = await client
      .from('products')
      .update(oldPatch)
      .eq('category_parent', 'Spare Parts')
      .not('sku', 'like', 'SPARE-IMPORT-%');
    if (oldUpdate.error) throw new Error(`Old spare-part update failed: ${oldUpdate.error.message}`);

    const importedUpdate = await client
      .from('products')
      .update(importedPatch)
      .like('sku', 'SPARE-IMPORT-%');
    if (importedUpdate.error) throw new Error(`Imported spare-part update failed: ${importedUpdate.error.message}`);
  }

  const after = await collectCounts(client);
  const summary = {
    generated_at: new Date().toISOString(),
    apply,
    before,
    after,
    rows_updated: {
      old_spare_parts_soft_removed: apply ? before.oldSpareParts : 0,
      imported_spare_parts_normalized: apply ? before.importedSpareParts : 0,
    },
  };

  const outPath = path.join(process.cwd(), 'spare-parts-cleanup-audit.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Wrote ${outPath}`);
  if (!apply) console.log('Dry-run only. Re-run with --apply to update production rows.');
  if (apply && after.oldStillPublicLike !== 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
