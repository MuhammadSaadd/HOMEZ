/**
 * Spare parts image matcher + Supabase Storage uploader.
 *
 *   npx tsx scripts/import-spare-parts-images.ts [--apply] [--dir "D:/Website/Spare parts"]
 *
 * Dry-run default. --apply uploads + updates products.
 * Audits: spare-parts-audit.json / spare-parts-audit.csv
 *
 * Rules: singleton model-token match preferred; fuzzy filename↔blob ≥0.95 only if no anchors;
 * never overwrite solid art.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const idx = t.indexOf('=');
    if (idx <= 0) continue;
    const k = t.slice(0, idx).trim();
    const v = t.slice(idx + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const dirIdx = argv.indexOf('--dir');
  const dir =
    dirIdx >= 0 && argv[dirIdx + 1]
      ? argv[dirIdx + 1]!
      : path.join(process.cwd(), 'Spare parts');
  return { apply, dir };
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[ً-ْ]/g, '')
    .replace(/[^؀-ۿa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Anchors extracted from filenames (letters+digits SKU-like codes). */
const MODEL_TOKEN_RX = /[a-z]{2,}\d{2,}/gi;

function extractFilenameTokens(stem: string): string[] {
  const raw = stem.match(MODEL_TOKEN_RX) ?? [];
  return Array.from(new Set(raw.map((x) => x.toLowerCase())));
}

/** SKU-like hyphen tokens e.g. AS-1234 (filename hints) */
function extractSkus(stem: string): string[] {
  const rx = /\b[a-z]{1,12}[\-.]?\d[a-z\d.\-]{2,}\b/gi;
  const m = stem.match(rx) ?? [];
  return Array.from(new Set(m.map((s) => s.toLowerCase().replace(/\.$/, ''))));
}

function extractArabicName(stem: string): string {
  const modelIdx = stem.search(/[a-z]{2,}\d{2,}/i);
  const arabicPart = modelIdx > 0 ? stem.slice(0, modelIdx) : stem;
  return arabicPart.replace(/[^ء-ي\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

type ProductRow = {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  sku: string | null;
  model: string | null;
  description: string | null;
  description_ar: string | null;
  description_en: string | null;
  compatibility?: string | null;
  image_url: string | null;
  image: string | null;
};

const WEAK_IMG = /(?:placeholder|dummyimage|via\.placeholder|picsum|logo[-_]banner|^\/(?:_next|\blogo\b)|\.svg(\?|$)|im.?zone[^\n]{0,30}(?:hero|landing))/i;

function looksLikeGoodArt(url: string | null | undefined): boolean {
  const u = (url ?? '').trim();
  return u.length > 12 && !WEAK_IMG.test(u);
}

function hasGoodExistingImage(p: ProductRow): boolean {
  return looksLikeGoodArt(p.image_url) || looksLikeGoodArt(p.image);
}

function productBlob(p: ProductRow): string {
  return [
    p.name,
    p.name_ar ?? '',
    p.name_en ?? '',
    p.sku ?? '',
    p.model ?? '',
    p.description ?? '',
    p.description_ar ?? '',
    p.description_en ?? '',
    p.compatibility ?? '',
  ].join('\n');
}

/** Latin SKU/model shards hidden inside punctuation-heavy importer text */
function latinAlphanumericStream(blob: string): string {
  const pieces = blob.match(/[a-z]{2,}[a-z\d.\-_]*\d+[a-z0-9.\-_]*/gi) ?? [];
  return `${pieces.join(' ')} ${blob.replace(/[^\u0020-\u007e]/g, ' ')}`.toLowerCase();
}

function extractProductModelIndexTokens(p: ProductRow): string[] {
  const out = new Set<string>();
  const rawBlob = productBlob(p);
  const blob = normalizeText(rawBlob).toLowerCase();
  const rx = new RegExp(MODEL_TOKEN_RX.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = rx.exec(blob)) !== null) out.add(m[0].toLowerCase());
  const latin = latinAlphanumericStream(`${rawBlob} ${p.model ?? ''} ${p.sku ?? ''}`);
  rx.lastIndex = 0;
  while ((m = rx.exec(latin)) !== null) out.add(m[0].toLowerCase());

  if (p.model?.trim()) {
    const mv = p.model.trim().toLowerCase().replace(/\s+/g, '');
    if (mv.length >= 3) out.add(mv);
    const rxm = new RegExp(MODEL_TOKEN_RX.source, 'gi');
    let mm: RegExpExecArray | null;
    while ((mm = rxm.exec(p.model.trim().toLowerCase())) !== null) out.add(mm[0].toLowerCase());
  }
  if (p.sku?.trim()) {
    const s = p.sku.trim().toLowerCase().replace(/\s+/g, '');
    if (s.length >= 4) out.add(s);
    const rxs = new RegExp(MODEL_TOKEN_RX.source, 'gi');
    let sm: RegExpExecArray | null;
    while ((sm = rxs.exec(s)) !== null) out.add(sm[0].toLowerCase());
    /* Hyphen SKU e.g. FDP-030 */
    const dehyphen = s.replace(/[^a-z0-9]/g, '');
    if (dehyphen.length >= 5) out.add(dehyphen);
  }
  return Array.from(out);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const row = Array.from({ length: b.length + 1 }, () => 0);
  for (let i = 1; i <= a.length; i += 1) {
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = row[j];
  }
  return prev[b.length]!;
}

function fuzzyStemToProductConfidence(stem: string, product: ProductRow): number {
  const a = normalizeText(stem).replace(/\s+/g, '').slice(0, 200);
  const b = normalizeText(productBlob(product)).replace(/\s+/g, '').slice(0, 200);
  if (a.length < 10 || b.length < 10) return 0;
  const mx = Math.max(a.length, b.length, 1);
  return Math.round((1 - levenshtein(a, b) / mx) * 10000) / 100;
}

const TOKEN_MATCH_CONF = 97;
const SKU_MATCH_CONF = 96;
const FUZZ_THRESHOLD = 95;

function buildTokenProductIndex(pool: ProductRow[]): Map<string, string[]> {
  const tokenToIds = new Map<string, string[]>();
  for (const p of pool) {
    for (const tok of extractProductModelIndexTokens(p)) {
      if (!tok?.trim()) continue;
      const key = tok.toLowerCase();
      const list = tokenToIds.get(key) ?? [];
      if (!list.includes(p.id)) list.push(p.id);
      tokenToIds.set(key, list);
    }
  }
  return tokenToIds;
}

type ResolveOut =
  | { kind: 'match'; product: ProductRow; conf: number; fields: string[]; reason: string }
  | { kind: 'ambiguous'; reason: string }
  | { kind: 'none'; reason: string; hintConf: number };

/** Direct substring fallback when regex tokenization misses dirty punctuation (e.g. FDP‑30). */
const SUBSTRING_HIT_CONF = 94;

function resolveFilenameToProduct(
  stem: string,
  fileTokens: string[],
  skus: string[],
  normArabic: string,
  pool: ProductRow[],
  tokenToIds: Map<string, string[]>,
): ResolveOut {
  for (const ft of fileTokens) {
    const hit = ft.length >= 4 ? pool.filter((p) => productBlob(p).toLowerCase().includes(ft.toLowerCase())) : [];
    if (hit.length === 1) {
      return {
        kind: 'match',
        product: hit[0]!,
        conf: SUBSTRING_HIT_CONF,
        fields: [`substr:${ft}`],
        reason: 'filename token appears in exactly one spare row blob',
      };
    }
    if (hit.length > 1) {
      return { kind: 'ambiguous', reason: `substring ${ft} hits ${hit.length} spare rows` };
    }
  }

  const singletonTargets = new Set<string>();
  for (const ft of fileTokens) {
    const ids = tokenToIds.get(ft);
    if (ids?.length === 1) singletonTargets.add(ids[0]!);
  }

  if (singletonTargets.size > 1) {
    return { kind: 'ambiguous', reason: `conflicting singleton tokens → ${Array.from(singletonTargets).slice(0, 6)}` };
  }
  if (singletonTargets.size === 1) {
    const id = Array.from(singletonTargets)[0]!;
    const product = pool.find((pp) => pp.id === id);
    if (!product) return { kind: 'none', reason: 'singleton missing product row', hintConf: 0 };
    return {
      kind: 'match',
      product,
      conf: TOKEN_MATCH_CONF,
      fields: fileTokens.filter((ft) => (tokenToIds.get(ft)?.length ?? 0) === 1).map((t) => `token:${t}`),
      reason: 'filename token maps to single SKU/model index',
    };
  }

  const union = new Set<string>();
  for (const ft of fileTokens) {
    for (const id of tokenToIds.get(ft) ?? []) union.add(id);
  }
  if (fileTokens.length > 0 && union.size === 1) {
    const id = Array.from(union)[0]!;
    const product = pool.find((pp) => pp.id === id);
    if (!product) return { kind: 'none', reason: 'union missing product row', hintConf: 0 };
    return {
      kind: 'match',
      product,
      conf: TOKEN_MATCH_CONF - 1,
      fields: fileTokens.map((t) => `token:${t}`),
      reason: 'all filename tokens attach to one catalog row',
    };
  }

  if (fileTokens.length > 0 && union.size > 1) {
    return { kind: 'ambiguous', reason: `tokens hit ${union.size} different products` };
  }

  for (const sku of skus) {
    const skuNorm = normalizeText(sku).replace(/\s+/g, '');
    if (skuNorm.length < 4) continue;
    const hits = pool.filter((p) => {
      const ps = normalizeText(p.sku ?? '').replace(/\s+/g, '');
      return ps.length >= 4 && (ps.includes(skuNorm) || skuNorm.includes(ps));
    });
    if (hits.length === 1) {
      return { kind: 'match', product: hits[0]!, conf: SKU_MATCH_CONF, fields: [`sku:${sku}`], reason: 'filename SKU aligns with single row' };
    }
    if (hits.length > 1) {
      return { kind: 'ambiguous', reason: `sku ${skuNorm} aligns with ${hits.length} rows` };
    }
  }

  let bestP: ProductRow | null = null;
  let bestScore = 0;
  let second = 0;
  for (const p of pool) {
    const sc = fuzzyStemToProductConfidence(stem, p);
    if (sc > bestScore) {
      second = bestScore;
      bestScore = sc;
      bestP = p;
    } else if (sc > second) second = sc;
  }
  const margin = bestScore - second;

  if (bestP && bestScore >= FUZZ_THRESHOLD && margin >= 1.5) {
    const arHit = normArabic.length >= 4 && normalizeText(productBlob(bestP)).includes(normArabic);
    const confRounded = Math.round(bestScore * 10) / 10;
    return {
      kind: 'match',
      product: bestP,
      conf: Math.min(99, confRounded),
      fields: arHit ? [`fuzzy:${confRounded}%`, `arabic:${normArabic}`] : [`fuzzy:${confRounded}%`],
      reason: `fuzzy stem↔catalog ≥${FUZZ_THRESHOLD}% (best ${bestScore}% margin ${margin.toFixed(1)})`,
    };
  }

  return {
    kind: 'none',
    reason: 'no singleton token union / sku anchor; fuzzy below threshold or ambiguous',
    hintConf: bestScore,
  };
}

const STORAGE_BUCKET = 'products';
const STORAGE_PREFIX = 'spare-parts-import';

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

async function uploadImage(
  client: SupabaseClient,
  localPath: string,
  storagePath: string,
  mimeType: string,
): Promise<string | null> {
  const buf = fs.readFileSync(localPath);
  const { error } = await client.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buf, { contentType: mimeType, upsert: true });
  if (error) {
    console.error(`  [upload fail] ${storagePath}: ${error.message}`);
    return null;
  }
  const { data: urlData } = client.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  return urlData.publicUrl ?? null;
}

type AuditStatus =
  | 'uploaded'
  | 'dry-run-match'
  | 'no-match'
  | 'skipped-has-image'
  | 'upload-fail'
  | 'rejected-no-model-match'
  | 'rejected-low-confidence'
  | 'ambiguous-multi-match';

type AuditRow = {
  filename: string;
  arabic_name: string;
  models: string[];
  matched_product_id: string | null;
  matched_product_name: string | null;
  confidence_score: number;
  matched_fields: string[];
  reason: string;
  status: AuditStatus;
  storage_url: string | null;
};

function toCsv(rows: AuditRow[]): string {
  const headers = [
    'filename',
    'arabic_name',
    'models',
    'matched_product_id',
    'matched_product_name',
    'confidence_score',
    'matched_fields',
    'reason',
    'status',
    'storage_url',
  ];
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return [
    headers.join(','),
    ...rows.map((r) =>
      [
        esc(r.filename),
        esc(r.arabic_name),
        esc(r.models.join(';')),
        esc(r.matched_product_id ?? ''),
        esc(r.matched_product_name ?? ''),
        String(r.confidence_score),
        esc(r.matched_fields.join('; ')),
        esc(r.reason),
        esc(r.status),
        esc(r.storage_url ?? ''),
      ].join(','),
    ),
  ].join('\n');
}

async function main() {
  parseEnvLocal();
  const { apply, dir } = parseArgs();

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
  }

  const client = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!fs.existsSync(dir)) {
    console.error(`Image directory not found: ${dir}`);
    process.exit(1);
  }

  const { data: probe } = await client.from('products').select('*').limit(1);
  const cols = new Set(Object.keys(((probe?.[0] as Record<string, unknown>) ?? {}) as Record<string, unknown>));

  console.log('Loading spare-parts products from DB…');
  const spareOr = [
    'category.ilike.%spare%',
    'category_slug.ilike.%spare%',
    'category_parent.ilike.%spare%',
    'subcategory.ilike.%spare%',
    'name.ilike.%قطع%',
    'name_ar.ilike.%قطع%',
    'name_en.ilike.%spare%',
  ].join(',');

  async function loadPool(select: string): Promise<ProductRow[]> {
    const { data, error } = await client.from('products').select(select).or(spareOr);
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown) as ProductRow[];
  }

  let pool: ProductRow[];
  const spareSelect = cols.has('compatibility')
    ? 'id,name,name_ar,name_en,sku,model,description,description_ar,description_en,compatibility,image_url,image'
    : 'id,name,name_ar,name_en,sku,model,description,description_ar,description_en,image_url,image';
  try {
    pool = await loadPool(spareSelect);
  } catch {
    try {
      pool = await loadPool('id,name,name_ar,name_en,sku,model,description,description_ar,description_en,image_url,image');
    } catch {
      try {
        pool = await loadPool('id,name,name_ar,name_en,sku,model,image_url,image');
      } catch {
        pool = await loadPool('id,name,name_ar,name_en,sku,image_url,image');
      }
    }
  }
  console.log(`  Found ${pool.length} spare-parts candidate products (any activation state)`);

  const spareIds = new Set(pool.map((p) => p.id));
  const indexSelect = cols.has('compatibility')
    ? 'id,name,name_ar,name_en,sku,model,description,description_ar,description_en,compatibility'
    : 'id,name,name_ar,name_en,sku,model,description,description_ar,description_en';

  console.log('  Building catalogue-wide token index (restricted to spare rows)…');
  const sparseIndexRows: ProductRow[] = [];
  for (let from = 0; ; from += 800) {
    const { data, error } = await client
      .from('products')
      .select(indexSelect)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, from + 799);
    if (error) throw new Error(error.message);
    const chunk = ((data ?? []) as unknown) as ProductRow[];
    sparseIndexRows.push(...chunk);
    if (chunk.length < 800) break;
  }
  const fullTokenMap = buildTokenProductIndex(sparseIndexRows);
  const tokenToIds = new Map<string, string[]>();
  fullTokenMap.forEach((ids, tok) => {
    const onlySpare = ids.filter((id) => spareIds.has(id));
    if (onlySpare.length) tokenToIds.set(tok, onlySpare);
  });

  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(jpg|jpeg|png|webp|jfif|avif)$/i.test(f));
  console.log(`  Found ${files.length} images in: ${dir}`);

  const audit: AuditRow[] = [];

  for (const filename of files) {
    const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
    const stem = filename.replace(/\.[^.]+$/, '');
    const arabicName = extractArabicName(stem);
    const anchorTokens = extractFilenameTokens(stem);
    const skus = extractSkus(stem);
    const normArabic = normalizeText(arabicName);

    const resolved = resolveFilenameToProduct(stem, anchorTokens, skus, normArabic, pool, tokenToIds);

    if (resolved.kind === 'ambiguous') {
      audit.push({
        filename,
        arabic_name: arabicName,
        models: anchorTokens,
        matched_product_id: null,
        matched_product_name: null,
        confidence_score: 0,
        matched_fields: [],
        reason: resolved.reason,
        status: 'ambiguous-multi-match',
        storage_url: null,
      });
      continue;
    }

    if (resolved.kind === 'none') {
      audit.push({
        filename,
        arabic_name: arabicName,
        models: anchorTokens,
        matched_product_id: null,
        matched_product_name: null,
        confidence_score: resolved.hintConf,
        matched_fields: [],
        reason: resolved.reason,
        status: resolved.hintConf > 0 ? 'rejected-low-confidence' : 'no-match',
        storage_url: null,
      });
      continue;
    }

    const product = resolved.product;
    const conf = resolved.conf;
    const fields = resolved.fields;
    const reason = resolved.reason;

    if (hasGoodExistingImage(product)) {
      audit.push({
        filename,
        arabic_name: arabicName,
        models: anchorTokens,
        matched_product_id: product.id,
        matched_product_name: product.name,
        confidence_score: conf,
        matched_fields: fields,
        reason: 'already has usable image — skipped',
        status: 'skipped-has-image',
        storage_url: null,
      });
      continue;
    }

    if (!apply) {
      audit.push({
        filename,
        arabic_name: arabicName,
        models: anchorTokens,
        matched_product_id: product.id,
        matched_product_name: product.name,
        confidence_score: conf,
        matched_fields: fields,
        reason,
        status: 'dry-run-match',
        storage_url: null,
      });
      continue;
    }

    const storagePath = `${STORAGE_PREFIX}/${product.id}_${Date.now()}.${ext}`;
    const localPath = path.join(dir, filename);
    const publicUrl = await uploadImage(client, localPath, storagePath, mimeForExt(ext));
    if (!publicUrl) {
      audit.push({
        filename, arabic_name: arabicName, models: anchorTokens,
        matched_product_id: product.id, matched_product_name: product.name,
        confidence_score: conf, matched_fields: fields,
        reason: 'upload failed', status: 'upload-fail', storage_url: null,
      });
      continue;
    }

    try {
      const galSelect = cols.has('gallery_images') ? 'gallery_images' : null;
      let galleryPatch: Record<string, unknown> = {};

      if (galSelect) {
        const prev = await client.from('products').select('gallery_images').eq('id', product.id).maybeSingle();
        const existing = prev.data?.gallery_images;
        let arr: string[] = [];
        if (Array.isArray(existing)) {
          arr = existing.filter((u) => typeof u === 'string') as string[];
        } else if (typeof existing === 'string') {
          try {
            arr = JSON.parse(existing) as string[];
          } catch {
            arr = [];
          }
        }
        arr = [publicUrl, ...arr.filter((u) => u !== publicUrl)].slice(0, 24);
        galleryPatch.gallery_images = arr;
      }

      const patch: Record<string, unknown> = { image_url: publicUrl, ...galleryPatch };
      if (cols.has('image')) patch.image = publicUrl;

      const { error } = await client.from('products').update(patch).eq('id', product.id);
      if (error) throw new Error(error.message);

      audit.push({
        filename, arabic_name: arabicName, models: anchorTokens,
        matched_product_id: product.id, matched_product_name: product.name,
        confidence_score: conf, matched_fields: fields,
        reason, status: 'uploaded', storage_url: publicUrl,
      });
      console.log(`  ✓ ${filename} → ${product.name} (confidence:${conf})`);
    } catch (e) {
      audit.push({
        filename, arabic_name: arabicName, models: anchorTokens,
        matched_product_id: product.id, matched_product_name: product.name,
        confidence_score: conf, matched_fields: fields,
        reason: e instanceof Error ? e.message : 'db update failed',
        status: 'upload-fail', storage_url: publicUrl,
      });
    }
  }

  const jsonPath = path.join(process.cwd(), 'spare-parts-audit.json');
  const csvPath = path.join(process.cwd(), 'spare-parts-audit.csv');
  fs.writeFileSync(jsonPath, JSON.stringify(audit, null, 2), 'utf8');
  fs.writeFileSync(csvPath, toCsv(audit), 'utf8');

  const matched = audit.filter((r) => r.matched_product_id);
  const uploaded = audit.filter((r) => r.status === 'uploaded');
  const dryMatch = audit.filter((r) => r.status === 'dry-run-match');
  const low = audit.filter((r) =>
    ['rejected-low-confidence', 'rejected-no-model-match', 'no-match', 'ambiguous-multi-match'].includes(r.status),
  );
  const skipped = audit.filter((r) => r.status === 'skipped-has-image');
  const unmatchedProducts = pool.filter(
    (p) => !audit.some((a) => a.matched_product_id === p.id && (a.status === 'uploaded' || a.status === 'dry-run-match')),
  );

  const summary = {
    generated_at: new Date().toISOString(),
    total_images: files.length,
    matched_rows: matched.length,
    uploaded,
    dry_run_matches: dryMatch.length,
    skipped_has_image: skipped.length,
    low_confidence_or_no_match: low.length,
    unmatched_products_count: unmatchedProducts.length,
    unmatched_product_ids_sample: unmatchedProducts.slice(0, 40).map((p) => ({ id: p.id, name: p.name })),
    unmatched_image_files: audit.filter((a) => !a.matched_product_id).map((a) => a.filename),
  };

  fs.writeFileSync(path.join(process.cwd(), 'spare-parts-audit-summary.json'), JSON.stringify(summary, null, 2), 'utf8');

  console.log('\n=== Audit Summary ===');
  console.log(`  Total images:             ${files.length}`);
  console.log(`  Matched (token/SKU/fuzzy rules): ${matched.length}`);
  console.log(`  Uploaded:                 ${uploaded.length}`);
  console.log(`  Dry-run matches:          ${dryMatch.length}`);
  console.log(`  Skipped (has image):      ${skipped.length}`);
  console.log(`  No safe match:            ${low.length}`);
  console.log(`  Unmatched products (est): ${unmatchedProducts.length}`);
  console.log(`  Audit JSON: ${jsonPath}`);
  console.log(`  Audit CSV:  ${csvPath}`);
  console.log(`  Summary:    spare-parts-audit-summary.json`);
  if (!apply) console.log('\n  Run with --apply to upload matched images.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
