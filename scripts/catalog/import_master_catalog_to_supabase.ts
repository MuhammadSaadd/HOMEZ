import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type MasterRow = Record<string, unknown>;
type DbRow = Record<string, unknown>;

function parseEnvLocal() {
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

function s(v: unknown) {
  return typeof v === 'string' ? v.trim() : '';
}

function lower(v: unknown) {
  return s(v).toLowerCase();
}

function hasValue(v: unknown) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return v.trim() !== '';
  return true;
}

function modelKey(row: { brand?: unknown; model?: unknown; category?: unknown }) {
  const model = lower(row.model);
  if (!model) return '';
  return `${lower(row.brand)}|${model}|${lower(row.category)}`;
}

function fallbackKey(row: { name?: unknown; brand?: unknown; category?: unknown }) {
  return `${lower(row.name)}|${lower(row.brand)}|${lower(row.category)}`;
}

function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function preferExisting<T>(existing: T | null | undefined, incoming: T | null | undefined): T | null {
  if (hasValue(existing)) return existing as T;
  if (hasValue(incoming)) return incoming as T;
  return null;
}

function buildPayload(source: MasterRow, existing?: DbRow) {
  const sourcePrice = toNumberOrNull(source.price_egp);
  const sourceMarketLowest = toNumberOrNull(source.market_lowest_price_egp);
  const sourceImage = s(source.image_url) || null;
  const sourceImageStatus = s(source.image_status) || (sourceImage ? 'ready' : 'missing');

  const existingPrice = existing ? toNumberOrNull(existing.price) : null;
  const existingMarketLowest = existing ? toNumberOrNull(existing.market_lowest_price_egp) : null;
  const existingImage = existing ? (s(existing.image_url) || s(existing.image) || null) : null;
  const existingImageStatus = existing ? (s(existing.image_status) || null) : null;

  const finalPrice = preferExisting(existingPrice, sourcePrice);
  const finalMarketLowest = preferExisting(existingMarketLowest, sourceMarketLowest);
  const finalImage = preferExisting(existingImage, sourceImage);
  const finalImageStatus = preferExisting(existingImageStatus, sourceImageStatus) || (finalImage ? 'ready' : 'missing');

  return {
    name: s(source.name),
    brand: s(source.brand) || null,
    model: s(source.model) || null,
    category: s(source.category) || null,
    price: finalPrice,
    market_lowest_price_egp: finalMarketLowest,
    market_reference_source: s(source.market_reference_source) || null,
    market_reference_url: s(source.market_reference_url) || null,
    description: s(source.description) || null,
    specifications: hasValue(source.specs) ? source.specs : null,
    image_url: finalImage,
    image: finalImage,
    product_page_url: s(source.product_page_url) || null,
    needs_price: !(hasValue(finalPrice) || hasValue(finalMarketLowest)),
    needs_image: !hasValue(finalImage),
    needs_client_approval: true,
    client_approved: false,
    hidden: false,
    manual_upload_required: !hasValue(finalImage),
    image_status: finalImageStatus,
    review_status: 'pending_client_review',
    source_confidence: s(source.source_confidence) || 'medium',
    source_notes: s(source.source_notes) || null,
    expected_local_filename: s(source.expected_local_filename) || null,
    deleted_at: null,
    is_active: false,
  };
}

async function main() {
  parseEnvLocal();
  const dryRun = process.argv.includes('--dry-run');
  const apply = process.argv.includes('--apply');
  const restoreDeleted = process.argv.includes('--restore-deleted');

  if (!dryRun && !apply) {
    console.log('Use --dry-run or --apply');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  const inputPath = path.join(process.cwd(), 'master_product_catalog_review.json');
  const rows: MasterRow[] = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const supabase = createClient(supabaseUrl, supabaseKey);

  const existingRes = await supabase
    .from('products')
    .select('id,name,brand,model,category,price,market_lowest_price_egp,image_url,image,image_status,deleted_at');

  if (existingRes.error) throw new Error(existingRes.error.message);
  const existingRows = existingRes.data ?? [];

  const byModel = new Map<string, DbRow>();
  const byFallback = new Map<string, DbRow>();
  for (const r of existingRows) {
    const mk = modelKey(r);
    if (mk) byModel.set(mk, r);
    byFallback.set(fallbackKey(r), r);
  }

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (const source of rows) {
    const sourceDeleted = hasValue(source.deleted_at);
    if (sourceDeleted && !restoreDeleted) {
      skipped += 1;
      continue;
    }

    const mk = modelKey(source);
    const fk = fallbackKey(source);
    const matched = (mk && byModel.get(mk)) || byFallback.get(fk);

    if (matched && hasValue(matched.deleted_at) && !restoreDeleted) {
      skipped += 1;
      continue;
    }

    const payload = buildPayload(source, matched);

    if (dryRun) {
      if (matched) updated += 1;
      else inserted += 1;
      continue;
    }

    if (!apply) continue;

    if (matched) {
      const res = await supabase.from('products').update(payload).eq('id', matched.id).select('id').maybeSingle();
      if (res.error) {
        errors += 1;
      } else {
        updated += 1;
      }
    } else {
      const res = await supabase.from('products').insert(payload).select('id').maybeSingle();
      if (res.error) {
        errors += 1;
      } else {
        inserted += 1;
      }
    }
  }

  console.log(JSON.stringify({ mode: dryRun ? 'dry-run' : 'apply', inserted, updated, skipped, errors }));
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
