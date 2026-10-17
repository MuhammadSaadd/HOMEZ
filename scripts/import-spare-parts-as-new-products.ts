/**
 * Create NEW spare-part product rows from local image filenames (no DB matching).
 * Storage: default product bucket (`public-assets`) at `products/spare-parts-import/*`.
 *
 *   npx tsx scripts/import-spare-parts-as-new-products.ts --dir "D:/Website/Spare parts"
 *   npx tsx scripts/import-spare-parts-as-new-products.ts --dir "..." --apply
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_BUCKET } from '@/lib/import/raya/images';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const d = argv.indexOf('--dir');
  const dir =
    d >= 0 && argv[d + 1] ? path.normalize(argv[d + 1]!) : path.join(process.cwd(), 'Spare parts');
  return { apply, dir };
}

const MODEL_RX = /[a-z]{2,}\d{2,}/gi;

/** Latin model/SKU-ish tokens */
function extractModelTokens(stem: string): string[] {
  const raw = stem.match(MODEL_RX) ?? [];
  return Array.from(new Set(raw.map((x) => x.toLowerCase())));
}

function extractArabicPrefix(stem: string): string {
  const idx = stem.search(/[a-z]{2,}\d{2,}/i);
  const ar = idx > 0 ? stem.slice(0, idx) : stem;
  return ar.replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripExt(filename: string): string {
  return filename.replace(/\.[^.]+$/i, '');
}

function safeStorageSegment(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').slice(0, 120) || 'image';
}

function mimeForExt(ext: string): string {
  const m: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    jfif: 'image/jpeg',
    avif: 'image/avif',
  };
  return m[ext.toLowerCase()] ?? 'image/jpeg';
}

function inferBrand(stemLower: string, tokens: string[]): string | null {
  const blob = `${stemLower} ${tokens.join(' ')}`;
  if (/\bsamsung\b|dj97/i.test(blob)) return 'Samsung';
  if (/\bpanasonic\b|p-6jrc|tk-cs|mwl425/i.test(blob)) return 'Panasonic';
  if (/\btank\b/i.test(stemLower) && !/de\s*longhi|kenwood|delonghi/.test(blob)) return 'Tank';
  if (
    /\becam|esam|ec685|ec850|ec860|ec221|ec9\b|bco421|dedica|dinamica|primadonna|ecam|ec9|fpp235|fp690|fp730|fp735|fp920|fpm270|fdp|hfp30|hfp50|fh1396|fh2133|ec44|ecam290|vbp80|sjm290/i.test(blob)
  ) {
    return 'De’Longhi';
  }
  if (
    /\bkvl|kmm|km280|khh30|k4100|fp690|fp730|mg510|hm330|hdp10|hmp30|kmm710|chef|kenwood/i.test(blob)
  ) {
    return 'Kenwood';
  }
  if (/\bvc7050|vc2786|vc6800|vc850|vcc4540/i.test(blob)) return 'Samsung';
  if (/\bphilips|mwl425|air\s*fry/i.test(blob)) return 'Philips';
  return null;
}

function buildDisplayName(arPart: string, brand: string | null, tokens: string[]): string {
  const modelBit = tokens.length ? tokens.map((t) => t.toUpperCase()).join(', ') : '';
  const ar = arPart.replace(/\s+/g, ' ').trim();
  const brandBit = brand ? `${brand} ` : '';
  if (ar && modelBit) return `${ar} — ${brandBit}spare part (${modelBit})`.replace(/\s+/g, ' ').trim();
  if (ar) return `${ar} — ${brandBit}replacement part`.replace(/\s+/g, ' ').trim();
  if (modelBit) return `${brandBit}Spare part (${modelBit})`.replace(/\s+/g, ' ').trim();
  return `${brandBit}Spare part — IM ZONE import`.replace(/\s+/g, ' ').trim();
}

function dedupeKey(name: string, tokens: string[], filename: string): string {
  const norm = name.toLowerCase().replace(/\s+/g, ' ').trim();
  const mt = Array.from(new Set(tokens)).sort().join(',');
  return `${norm}|${mt}|${filename.toLowerCase()}`;
}

function shortImportSku(key: string): string {
  const h = crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
  return `SPARE-IMPORT-${h}`;
}

async function uploadLocal(
  client: SupabaseClient,
  bucket: string,
  localPath: string,
  storagePath: string,
  mime: string,
): Promise<string | null> {
  let buf = fs.readFileSync(localPath);
  let finalMime = mime;
  let pathOut = storagePath;
  if (/\.avif$/i.test(localPath) || mime === 'image/avif') {
    try {
      buf = Buffer.from(await sharp(Buffer.from(buf)).jpeg({ quality: 88 }).toBuffer());
      finalMime = 'image/jpeg';
      pathOut = storagePath.replace(/\.avif$/i, '.jpg');
    } catch (e) {
      console.error(`  [upload] AVIF convert failed ${localPath}: ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }
  const { error } = await client.storage.from(bucket).upload(pathOut, buf, {
    contentType: finalMime,
    upsert: false,
  });
  if (error) {
    console.error(`  [upload] ${bucket}/${pathOut}: ${error.message}`);
    return null;
  }
  const { data } = client.storage.from(bucket).getPublicUrl(pathOut);
  return data.publicUrl ?? null;
}

type Row = Record<string, unknown>;

async function main() {
  parseEnvLocal();
  const { apply, dir } = parseArgs();

  if (!fs.existsSync(dir)) {
    console.error(`Directory not found: ${dir}`);
    process.exit(1);
  }

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const bucket = DEFAULT_BUCKET;
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: probe } = await client.from('products').select('*').limit(1);
  const cols = new Set(Object.keys(((probe?.[0] as Row) ?? {}) as Row));

  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(jpg|jpeg|png|webp|jfif|avif)$/i.test(f))
    .sort();

  const seenKeys = new Set<string>();
  const audit: Row = {
    generated_at: new Date().toISOString(),
    apply,
    dir,
    inserted: [] as Row[],
    skipped_duplicates: [] as Row[],
    failed_uploads: [] as Row[],
    generated_names: [] as Row[],
    inferred: [] as Row[],
  };

  let insertedCount = 0;
  let skippedDup = 0;
  let failedUp = 0;

  for (const filename of files) {
    const stem = stripExt(filename);
    const stemLower = stem.toLowerCase();
    const tokens = extractModelTokens(stem);
    const arPrefix = extractArabicPrefix(stem);
    const brand = inferBrand(stemLower, tokens);
    const name = buildDisplayName(arPrefix, brand, tokens);
    const sku = shortImportSku(dedupeKey(name, tokens, filename));

    const keyDedupe = dedupeKey(name, tokens, filename);
    if (seenKeys.has(keyDedupe)) {
      skippedDup += 1;
      (audit.skipped_duplicates as Row[]).push({ filename, reason: 'duplicate in batch', key: keyDedupe });
      continue;
    }
    seenKeys.add(keyDedupe);

    if (cols.has('sku')) {
      const { data: exists } = await client.from('products').select('id').eq('sku', sku).maybeSingle();
      if (exists?.id) {
        skippedDup += 1;
        (audit.skipped_duplicates as Row[]).push({ filename, sku, reason: 'sku already exists' });
        continue;
      }
    }

    (audit.generated_names as Row[]).push({ filename, name, sku });
    (audit.inferred as Row[]).push({ filename, brand, models: tokens });

    const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mime = mimeForExt(ext);
    /** Path inside bucket — `products/spare-parts-import/...` (same layout as other product imports). */
    const storagePath = `products/spare-parts-import/${Date.now()}-${safeStorageSegment(stem)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    let publicUrl: string | null = null;
    if (apply) {
      const localPath = path.join(dir, filename);
      publicUrl = await uploadLocal(client, bucket, localPath, storagePath, mime);
      if (!publicUrl) {
        failedUp += 1;
        (audit.failed_uploads as Row[]).push({ filename, storagePath });
        continue;
      }
    } else {
      publicUrl = `dry-run://${storagePath}`;
    }

    const payload: Row = {};
    if (cols.has('name')) payload.name = name;
    if (cols.has('name_ar')) payload.name_ar = arPrefix || name;
    if (cols.has('name_en')) payload.name_en = name;
    if (cols.has('brand') && brand) payload.brand = brand;
    if (cols.has('model') && tokens.length) payload.model = tokens[0]!.toUpperCase();
    if (cols.has('compatibility') && tokens.length) payload.compatibility = tokens.join(', ');
    if (cols.has('sku')) payload.sku = sku;
    if (cols.has('category')) payload.category = 'Spare Parts';
    if (cols.has('category_parent')) payload.category_parent = 'Spare Parts';
    if (cols.has('subcategory')) payload.subcategory = 'Replacement Parts';
    if (cols.has('category_slug')) payload.category_slug = 'spare-parts';
    if (cols.has('is_active')) payload.is_active = false;
    if (cols.has('client_approved')) payload.client_approved = false;
    if (cols.has('needs_review')) payload.needs_review = true;
    if (cols.has('review_status')) payload.review_status = 'pending';
    if (cols.has('activation_status')) payload.activation_status = 'review';
    if (cols.has('stock')) payload.stock = 0;
    if (cols.has('stock_count')) payload.stock_count = 0;
    if (cols.has('in_stock')) payload.in_stock = false;
    if (cols.has('price')) payload.price = 1;
    if (cols.has('price_egp')) payload.price_egp = 1;
    if (cols.has('hidden')) payload.hidden = false;
    if (cols.has('archived')) payload.archived = false;

    const gallery = publicUrl && !String(publicUrl).startsWith('dry-run:') ? [publicUrl] : [];
    if (cols.has('image') && publicUrl && !String(publicUrl).startsWith('dry-run:')) payload.image = publicUrl;
    if (cols.has('image_url') && publicUrl && !String(publicUrl).startsWith('dry-run:'))
      payload.image_url = publicUrl;
    if (cols.has('gallery_images') && gallery.length) payload.gallery_images = gallery;

    if (cols.has('description'))
      payload.description = `Imported spare part from filename “${filename}”. Models: ${tokens.join(', ') || '—'}.`;
    if (cols.has('description_en')) payload.description_en = payload.description;
    if (cols.has('description_ar')) payload.description_ar = payload.description;

    if (!apply) {
      insertedCount += 1;
      (audit.inserted as Row[]).push({ filename, name, sku, storagePath });
      continue;
    }

    const { error } = await client.from('products').insert(payload);
    if (error) {
      console.error(`  [insert fail] ${filename}: ${error.message}`);
      failedUp += 1;
      (audit.failed_uploads as Row[]).push({ filename, reason: error.message });
      continue;
    }
    insertedCount += 1;
    (audit.inserted as Row[]).push({
      filename,
      name,
      sku,
      storagePath,
      publicUrl,
    });
  }

  audit.summary = { inserted_count: insertedCount, skipped_duplicates: skippedDup, failed: failedUp, files: files.length };
  const outPath = path.join(process.cwd(), 'spare-parts-new-products-audit.json');
  fs.writeFileSync(outPath, JSON.stringify(audit, null, 2), 'utf8');
  console.log(JSON.stringify(audit.summary, null, 2));
  console.log(`Wrote ${outPath}`);
  if (!apply) console.log('Dry-run only — pass --apply to insert + upload.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
