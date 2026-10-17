/**
 * Prepare imported Raya catalog rows for public launch.
 *
 * Default: dry-run. Use --apply to persist updates.
 *
 *   npx tsx scripts/prepare-catalog-launch.ts
 *   npx tsx scripts/prepare-catalog-launch.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

type MatchDiagnostics = {
  matchedByReferenceSource: number;
  matchedByReferenceUrl: number;
  matchedBySourceUrl: number;
  matchedByImage: number;
  matchedByImageUrl: number;
  matchedBySourceOriginalName: number;
};

type MatchResult = {
  isMatch: boolean;
  byReferenceSource: boolean;
  byReferenceUrl: boolean;
  bySourceUrl: boolean;
  byImage: boolean;
  byImageUrl: boolean;
  bySourceOriginalName: boolean;
};

function buildMatch(row: ProductRow, columns: Set<string>): MatchResult {
  const referenceSource = columns.has('reference_source') ? row.reference_source : undefined;
  const byReferenceSource =
    typeof referenceSource === 'string' && referenceSource.trim().toLowerCase() === 'raya';

  const referenceUrl = columns.has('reference_url') ? row.reference_url : undefined;
  const byReferenceUrl =
    typeof referenceUrl === 'string' && referenceUrl.toLowerCase().includes('rayashop.com');

  const sourceUrl = columns.has('source_url') ? row.source_url : undefined;
  const bySourceUrl =
    typeof sourceUrl === 'string' && sourceUrl.toLowerCase().includes('rayashop.com');

  const image = typeof row.image === 'string' ? row.image.toLowerCase() : '';
  const imageUrl = typeof row.image_url === 'string' ? row.image_url.toLowerCase() : '';
  const byImage = image.includes('/products/raya-import/');
  const byImageUrl = imageUrl.includes('/products/raya-import/');

  const sourceOriginalName = columns.has('source_original_name') ? row.source_original_name : undefined;
  const bySourceOriginalName = hasText(sourceOriginalName);

  return {
    isMatch:
      byReferenceSource ||
      byReferenceUrl ||
      bySourceUrl ||
      byImage ||
      byImageUrl ||
      bySourceOriginalName,
    byReferenceSource,
    byReferenceUrl,
    bySourceUrl,
    byImage,
    byImageUrl,
    bySourceOriginalName,
  };
}

function summarizeProduct(row: ProductRow): Record<string, unknown> {
  return {
    id: row.id ?? null,
    name: row.name_en ?? row.name ?? null,
    price: row.price ?? null,
    image: row.image ?? row.image_url ?? null,
    is_active: row.is_active ?? null,
  };
}

async function probeColumns(supabase: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await supabase.from('products').select('*').limit(1);
  if (error) throw error;
  const first = data?.[0] as ProductRow | undefined;
  return new Set(Object.keys(first ?? {}));
}

async function fetchAllProducts(supabase: SupabaseClient): Promise<ProductRow[]> {
  const pageSize = 1000;
  const out: ProductRow[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase.from('products').select('*').range(from, to);
    if (error) throw error;
    const chunk = (data ?? []) as ProductRow[];
    if (chunk.length === 0) break;
    out.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }

  return out;
}

function parseArgs() {
  const apply = process.argv.slice(2).includes('--apply');
  return { dryRun: !apply };
}

async function main(): Promise<void> {
  parseEnvLocal();
  const { dryRun } = parseArgs();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey || anonKey;
  if (!supabaseUrl || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  const supabase = createClient(supabaseUrl, key);
  const columns = await probeColumns(supabase);

  const allRows = await fetchAllProducts(supabase);
  const diagnostics: MatchDiagnostics = {
    matchedByReferenceSource: 0,
    matchedByReferenceUrl: 0,
    matchedBySourceUrl: 0,
    matchedByImage: 0,
    matchedByImageUrl: 0,
    matchedBySourceOriginalName: 0,
  };
  const matchedIds = new Set<string>();
  const matched: ProductRow[] = [];

  for (const row of allRows) {
    const match = buildMatch(row, columns);
    if (match.byReferenceSource) diagnostics.matchedByReferenceSource += 1;
    if (match.byReferenceUrl) diagnostics.matchedByReferenceUrl += 1;
    if (match.bySourceUrl) diagnostics.matchedBySourceUrl += 1;
    if (match.byImage) diagnostics.matchedByImage += 1;
    if (match.byImageUrl) diagnostics.matchedByImageUrl += 1;
    if (match.bySourceOriginalName) diagnostics.matchedBySourceOriginalName += 1;
    if (!match.isMatch) continue;
    const id = typeof row.id === 'string' ? row.id : String(row.id ?? '');
    if (!id || matchedIds.has(id)) continue;
    matchedIds.add(id);
    matched.push(row);
  }

  const summary = {
    dryRun,
    totalProductsScanned: allRows.length,
    totalRayaMatched: matched.length,
    totalMatched: matched.length,
    ...diagnostics,
    eligibleForActivation: 0,
    activated: 0,
    skippedMissingImage: 0,
    skippedMissingPrice: 0,
    skippedMissingName: 0,
    updatedStock: 0,
    errors: 0,
    sampleActivated: [] as Record<string, unknown>[],
    sampleSkipped: [] as Record<string, unknown>[],
  };

  for (const row of matched) {
    const id = typeof row.id === 'string' ? row.id : String(row.id ?? '');
    if (!id) {
      summary.errors += 1;
      continue;
    }

    const name = row.name_en ?? row.name;
    const image = row.image ?? row.image_url;
    const price = asNumber(row.price);
    const hasName = hasText(name);
    const hasImage = hasText(image);
    const hasPrice = price != null && price > 0;

    if (!hasName) summary.skippedMissingName += 1;
    if (!hasImage) summary.skippedMissingImage += 1;
    if (!hasPrice) summary.skippedMissingPrice += 1;

    const activate = hasName && hasImage && hasPrice;
    if (activate) summary.eligibleForActivation += 1;

    const payload: ProductRow = {};
    if (columns.has('stock')) payload.stock = 5;
    if (columns.has('stock_count')) payload.stock_count = 5;
    if (columns.has('client_approved')) payload.client_approved = true;
    if (columns.has('needs_review')) payload.needs_review = false;
    if (columns.has('image_status')) payload.image_status = 'approved';
    if (columns.has('is_active') && activate) payload.is_active = true;

    if (Object.prototype.hasOwnProperty.call(payload, 'stock') || Object.prototype.hasOwnProperty.call(payload, 'stock_count')) {
      summary.updatedStock += 1;
    }

    if (!activate && summary.sampleSkipped.length < 10) {
      const reasons: string[] = [];
      if (!hasImage) reasons.push('missing_image');
      if (!hasPrice) reasons.push('missing_price');
      if (!hasName) reasons.push('missing_name');
      summary.sampleSkipped.push({
        id: row.id ?? null,
        name: row.name_en ?? row.name ?? null,
        hasImage,
        hasPrice,
        hasName,
        reason: reasons.join('|') || 'not_eligible',
      });
    }
    if (activate && summary.sampleActivated.length < 10) {
      summary.sampleActivated.push(summarizeProduct(row));
    }

    if (dryRun) {
      if (activate) summary.activated += 1;
      continue;
    }

    const { error: updateError } = await supabase.from('products').update(payload).eq('id', id);
    if (updateError) {
      summary.errors += 1;
      console.error(`[update] ${id}: ${updateError.message}`);
      continue;
    }
    if (activate) summary.activated += 1;
  }

  console.log(
    JSON.stringify(
      {
        ...summary,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});
