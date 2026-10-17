/**
 * IM ZONE production storage recovery.
 *
 * Dry-run:
 *   npx tsx scripts/production-storage-recovery.ts
 *
 * Apply safe cleanup + optimization:
 *   npx tsx scripts/production-storage-recovery.ts --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';

type AnyRow = Record<string, any>;

type StorageObject = {
  bucket: string;
  path: string;
  name: string;
  size: number;
  createdAt: string | null;
  updatedAt: string | null;
  lastModified: string | null;
  contentType: string | null;
  publicUrl: string;
};

type RefRecord = {
  table: string;
  id: string;
  row: AnyRow;
  imageColumns: string[];
  active: boolean;
};

type StorageRef = {
  bucket: string;
  path: string;
  table: string;
  id: string;
  column: string;
  active: boolean;
  url: string;
};

type DuplicateRow = {
  hash: string;
  bucket: string;
  path: string;
  size: number;
  width: number | null;
  height: number | null;
  newest: string | null;
  referenced: boolean;
  keep: boolean;
  action: string;
};

type ApplyStats = {
  deleted: StorageObject[];
  optimized: Array<{
    bucket: string;
    oldPath: string;
    newPath: string;
    oldSize: number;
    newSize: number;
  }>;
  referenceUpdates: number;
  errors: string[];
};

const REPORT_DIR = path.join(process.cwd(), 'reports');
const IMAGE_EXT = /\.(avif|gif|jpe?g|jfif|png|webp)$/i;
const LOSSY_OR_SOURCE_EXT = /\.(jpe?g|jfif|png)$/i;
const DEAD_PATH_RX = /(?:^|[\/_-])(?:test|tmp|temp|audit|screenshot|migration|placeholder|dummy|sample|backup|copy)(?:[\/_.-]|$)/i;
const LOGO_PLACEHOLDER_RX = /(?:briva|logo|placeholder|dummy|imzone)/i;
const STORAGE_PUBLIC_RX = /\/storage\/v1\/object\/public\/([^/?#]+)\/([^?#]+)/i;
const STORAGE_SIGN_RX = /\/storage\/v1\/object\/sign\/([^/?#]+)\/([^?#]+)/i;

const TABLE_CONFIG: Array<{ table: string; columns: string[]; imageColumns: string[] }> = [
  {
    table: 'products',
    columns: [
      'id',
      'image',
      'image_url',
      'images',
      'gallery_images',
      'brand_logo',
      'brand_logo_url',
      'is_active',
      'client_approved',
      'hidden',
      'archived',
      'deleted_at',
      'category_slug',
      'category_parent',
      'name',
      'brand',
    ],
    imageColumns: ['image', 'image_url', 'images', 'gallery_images', 'brand_logo', 'brand_logo_url'],
  },
  {
    table: 'product_images',
    columns: ['id', 'product_id', 'image_url', 'url', 'path', 'is_active', 'deleted_at'],
    imageColumns: ['image_url', 'url', 'path'],
  },
  {
    table: 'homepage_sections',
    columns: [
      'id',
      'section_key',
      'section_type',
      'type',
      'image',
      'image_url',
      'desktop_image',
      'mobile_image',
      'mobile_image_url',
      'image_mobile',
      'metadata',
      'is_active',
      'active',
      'public_safe',
    ],
    imageColumns: ['image', 'image_url', 'desktop_image', 'mobile_image', 'mobile_image_url', 'image_mobile', 'metadata'],
  },
  {
    table: 'bundles',
    columns: ['id', 'image', 'image_url', 'desktop_image', 'mobile_image', 'logo_url', 'metadata', 'is_active', 'active', 'deleted_at'],
    imageColumns: ['image', 'image_url', 'desktop_image', 'mobile_image', 'logo_url', 'metadata'],
  },
  {
    table: 'categories',
    columns: ['id', 'image', 'image_url', 'logo', 'logo_url', 'icon_url', 'banner_image', 'is_active', 'active', 'deleted_at'],
    imageColumns: ['image', 'image_url', 'logo', 'logo_url', 'icon_url', 'banner_image'],
  },
  {
    table: 'brands',
    columns: ['id', 'logo', 'logo_url', 'image', 'image_url', 'banner_image', 'is_active', 'active', 'deleted_at'],
    imageColumns: ['logo', 'logo_url', 'image', 'image_url', 'banner_image'],
  },
];

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const idx = t.indexOf('=');
    const key = t.slice(0, idx).trim();
    const value = t.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function argFlag(flag: string): boolean {
  return process.argv.slice(2).includes(flag);
}

function ensureReportsDir(): void {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
}

function asIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : value.trim();
}

function newestDate(values: Array<string | null>): string | null {
  const sorted = values.filter(Boolean).sort();
  return sorted[sorted.length - 1] ?? null;
}

function oldestDate(values: Array<string | null>): string | null {
  const sorted = values.filter(Boolean).sort();
  return sorted[0] ?? null;
}

function csvEscape(value: unknown): string {
  const s = Array.isArray(value) ? value.join(';') : String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function writeCsv(filePath: string, headers: string[], rows: AnyRow[]): void {
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8');
}

function safeGetPublicUrl(client: SupabaseClient, bucket: string, objectPath: string): string {
  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

function decodePathPart(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeObjectPath(value: string): string {
  return decodePathPart(value)
    .replace(/^\/+/, '')
    .replace(/\\/g, '/')
    .replace(/\?.*$/, '')
    .replace(/#.*$/, '');
}

function extractStrings(value: unknown): string[] {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
      try {
        return extractStrings(JSON.parse(trimmed));
      } catch {
        return [trimmed];
      }
    }
    return [trimmed];
  }
  if (Array.isArray(value)) return value.flatMap((item) => extractStrings(item));
  if (value && typeof value === 'object') {
    return Object.values(value as AnyRow).flatMap((item) => extractStrings(item));
  }
  return [];
}

function storageLocatorFromUrl(raw: string, buckets: Set<string>): { bucket: string; path: string } | null {
  const value = raw.trim();
  if (!value) return null;

  const match = value.match(STORAGE_PUBLIC_RX) ?? value.match(STORAGE_SIGN_RX);
  if (match?.[1] && match[2]) {
    return { bucket: decodePathPart(match[1]), path: normalizeObjectPath(match[2]) };
  }

  const withoutOrigin = value.replace(/^https?:\/\/[^/]+\//i, '');
  const pathOnly = normalizeObjectPath(withoutOrigin);
  const parts = pathOnly.split('/').filter(Boolean);
  if (parts.length >= 2 && buckets.has(parts[0]!)) {
    return { bucket: parts[0]!, path: parts.slice(1).join('/') };
  }

  return null;
}

function isRowActive(table: string, row: AnyRow): boolean {
  if (row.deleted_at) return false;
  if (row.archived === true) return false;
  if (row.hidden === true) return false;
  const activeRaw = row.is_active ?? row.active;
  if (activeRaw === false) return false;
  if (typeof activeRaw === 'string' && ['false', '0', 'no'].includes(activeRaw.toLowerCase())) return false;
  if (table === 'products') {
    const approved = row.client_approved;
    if (approved === false) return false;
    if (typeof approved === 'string' && ['false', '0', 'no'].includes(approved.toLowerCase())) return false;
  }
  return true;
}

async function fetchPaged(client: SupabaseClient, table: string, select: string): Promise<AnyRow[]> {
  const out: AnyRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select(select).range(from, from + 999);
    if (error) {
      if (['42P01', '42703', 'PGRST205', 'PGRST204'].includes((error as any).code)) return [];
      throw new Error(`${table}: ${error.message}`);
    }
    const chunk = (data ?? []) as AnyRow[];
    out.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return out;
}

async function loadReferenceRows(client: SupabaseClient): Promise<RefRecord[]> {
  const refs: RefRecord[] = [];
  for (const config of TABLE_CONFIG) {
    let rows: AnyRow[] = [];
    try {
      rows = await fetchPaged(client, config.table, config.columns.join(','));
    } catch {
      try {
        rows = await fetchPaged(client, config.table, '*');
      } catch {
        rows = [];
      }
    }
    for (const row of rows) {
      const id = String(row.id ?? row.product_id ?? '');
      if (!id) continue;
      refs.push({
        table: config.table,
        id,
        row,
        imageColumns: config.imageColumns.filter((c) => c in row),
        active: isRowActive(config.table, row),
      });
    }
  }
  return refs;
}

function buildStorageRefs(records: RefRecord[], buckets: Set<string>): StorageRef[] {
  const refs: StorageRef[] = [];
  for (const record of records) {
    for (const column of record.imageColumns) {
      for (const raw of extractStrings(record.row[column])) {
        const loc = storageLocatorFromUrl(raw, buckets);
        if (!loc) continue;
        refs.push({
          ...loc,
          table: record.table,
          id: record.id,
          column,
          active: record.active,
          url: raw,
        });
      }
    }
  }
  return refs;
}

function refKey(bucket: string, objectPath: string): string {
  return `${bucket}/${normalizeObjectPath(objectPath)}`.toLowerCase();
}

async function listStorageRecursive(
  client: SupabaseClient,
  bucket: string,
  prefix = '',
  out: StorageObject[] = [],
): Promise<StorageObject[]> {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.storage.from(bucket).list(prefix, {
      limit: 1000,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    const entries = data ?? [];
    for (const entry of entries as AnyRow[]) {
      const name = String(entry.name ?? '');
      if (!name || name === '.emptyFolderPlaceholder') continue;
      const objectPath = prefix ? `${prefix}/${name}` : name;
      const isFolder = !entry.id && !entry.metadata;
      if (isFolder) {
        await listStorageRecursive(client, bucket, objectPath, out);
        continue;
      }
      const metadata = entry.metadata ?? {};
      out.push({
        bucket,
        path: normalizeObjectPath(objectPath),
        name,
        size: Number(metadata.size ?? 0),
        createdAt: asIso(entry.created_at),
        updatedAt: asIso(entry.updated_at),
        lastModified: asIso(entry.updated_at ?? entry.created_at),
        contentType: typeof metadata.mimetype === 'string' ? metadata.mimetype : typeof metadata.contentType === 'string' ? metadata.contentType : null,
        publicUrl: safeGetPublicUrl(client, bucket, objectPath),
      });
    }
    if (entries.length < 1000) break;
  }
  return out;
}

async function listAllStorage(client: SupabaseClient): Promise<{ buckets: AnyRow[]; objects: StorageObject[] }> {
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) throw new Error(`list buckets: ${error.message}`);
  const objects: StorageObject[] = [];
  for (const bucket of buckets ?? []) {
    await listStorageRecursive(client, bucket.name, '', objects);
  }
  return { buckets: buckets ?? [], objects };
}

function auditRows(objects: StorageObject[]): AnyRow[] {
  const byBucket = new Map<string, StorageObject[]>();
  for (const obj of objects) {
    const arr = byBucket.get(obj.bucket) ?? [];
    arr.push(obj);
    byBucket.set(obj.bucket, arr);
  }
  return Array.from(byBucket.entries())
    .map(([bucket, rows]) => ({
      bucket,
      file_count: rows.length,
      total_size: rows.reduce((sum, r) => sum + r.size, 0),
      total_mb: Math.round((rows.reduce((sum, r) => sum + r.size, 0) / 1024 / 1024) * 100) / 100,
      oldest_file: oldestDate(rows.map((r) => r.lastModified)),
      newest_file: newestDate(rows.map((r) => r.lastModified)),
    }))
    .sort((a, b) => b.total_size - a.total_size);
}

function folderRankRows(objects: StorageObject[]): AnyRow[] {
  const map = new Map<string, { size: number; count: number; oldest: Array<string | null>; newest: Array<string | null> }>();
  for (const obj of objects) {
    const parts = obj.path.split('/');
    const folder = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join('/') : '(root)';
    const key = `${obj.bucket}/${folder}`;
    const agg = map.get(key) ?? { size: 0, count: 0, oldest: [], newest: [] };
    agg.size += obj.size;
    agg.count += 1;
    agg.oldest.push(obj.lastModified);
    agg.newest.push(obj.lastModified);
    map.set(key, agg);
  }
  return Array.from(map.entries())
    .map(([folder, agg]) => ({
      folder,
      file_count: agg.count,
      total_size: agg.size,
      total_mb: Math.round((agg.size / 1024 / 1024) * 100) / 100,
      oldest_file: oldestDate(agg.oldest),
      newest_file: newestDate(agg.newest),
    }))
    .sort((a, b) => b.total_size - a.total_size);
}

async function downloadObject(client: SupabaseClient, obj: StorageObject): Promise<Buffer> {
  const { data, error } = await client.storage.from(obj.bucket).download(obj.path);
  if (error || !data) throw new Error(`download ${obj.bucket}/${obj.path}: ${error?.message ?? 'empty response'}`);
  return Buffer.from(await data.arrayBuffer());
}

async function duplicateRows(
  client: SupabaseClient,
  objects: StorageObject[],
  referenced: Set<string>,
): Promise<{ rows: DuplicateRow[]; hashes: Map<string, string> }> {
  const hashToObjects = new Map<string, StorageObject[]>();
  const objectHash = new Map<string, string>();
  const dimensions = new Map<string, { width: number | null; height: number | null }>();

  for (const obj of objects.filter((o) => IMAGE_EXT.test(o.path))) {
    const buf = await downloadObject(client, obj);
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    const key = refKey(obj.bucket, obj.path);
    objectHash.set(key, hash);
    const arr = hashToObjects.get(hash) ?? [];
    arr.push(obj);
    hashToObjects.set(hash, arr);
    try {
      const meta = await sharp(buf).metadata();
      dimensions.set(key, { width: meta.width ?? null, height: meta.height ?? null });
    } catch {
      dimensions.set(key, { width: null, height: null });
    }
  }

  const rows: DuplicateRow[] = [];
  for (const [hash, group] of Array.from(hashToObjects.entries())) {
    if (group.length < 2) continue;
    const referencedRows = group.filter((obj) => referenced.has(refKey(obj.bucket, obj.path)));
    const candidates = referencedRows.length ? referencedRows : group;
    const keepObj = [...candidates].sort((a, b) => String(b.lastModified ?? '').localeCompare(String(a.lastModified ?? '')))[0]!;
    for (const obj of group) {
      const key = refKey(obj.bucket, obj.path);
      const dim = dimensions.get(key) ?? { width: null, height: null };
      const isReferenced = referenced.has(key);
      const keep = obj.bucket === keepObj.bucket && obj.path === keepObj.path;
      rows.push({
        hash,
        bucket: obj.bucket,
        path: obj.path,
        size: obj.size,
        width: dim.width,
        height: dim.height,
        newest: obj.lastModified,
        referenced: isReferenced,
        keep,
        action: keep ? 'keep' : isReferenced ? 'keep-referenced-duplicate' : 'delete-unused-duplicate',
      });
    }
  }
  return { rows, hashes: objectHash };
}

function isSpareImport(obj: StorageObject): boolean {
  return /(?:^|\/)spare-parts-import(?:\/|$)/i.test(obj.path);
}

function isBrivaCleanupCandidate(obj: StorageObject): boolean {
  return /briva/i.test(obj.path) || (/logo/i.test(obj.path) && LOGO_PLACEHOLDER_RX.test(obj.path));
}

function deletionCandidates(
  objects: StorageObject[],
  referenced: Set<string>,
  liveReferenced: Set<string>,
  duplicateReport: DuplicateRow[],
): StorageObject[] {
  const duplicateDelete = new Set(
    duplicateReport
      .filter((r) => r.action === 'delete-unused-duplicate')
      .map((r) => refKey(r.bucket, r.path)),
  );

  const candidates = new Map<string, StorageObject>();
  for (const obj of objects) {
    const key = refKey(obj.bucket, obj.path);
    const isImage = IMAGE_EXT.test(obj.path);
    const orphan = isImage && !referenced.has(key);
    const deadAsset = !referenced.has(key) && DEAD_PATH_RX.test(obj.path);
    const briva = isBrivaCleanupCandidate(obj) && !liveReferenced.has(key);
    const spareImport = isSpareImport(obj) && !liveReferenced.has(key);
    const duplicate = duplicateDelete.has(key);
    if (orphan || deadAsset || briva || spareImport || duplicate) {
      candidates.set(key, obj);
    }
  }
  return Array.from(candidates.values()).sort((a, b) => b.size - a.size);
}

function replaceValue(value: unknown, from: string, to: string): { value: unknown; changed: boolean } {
  if (typeof value === 'string') {
    if (value === from) return { value: to, changed: true };
    if (value.includes(from)) return { value: value.split(from).join(to), changed: true };
    return { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const r = replaceValue(item, from, to);
      changed = changed || r.changed;
      return r.value;
    });
    return { value: next, changed };
  }
  if (value && typeof value === 'object') {
    let changed = false;
    const next: AnyRow = {};
    for (const [k, v] of Object.entries(value as AnyRow)) {
      const r = replaceValue(v, from, to);
      changed = changed || r.changed;
      next[k] = r.value;
    }
    return { value: next, changed };
  }
  return { value, changed: false };
}

async function updateReferences(
  client: SupabaseClient,
  records: RefRecord[],
  fromUrl: string,
  toUrl: string,
): Promise<number> {
  let updates = 0;
  for (const record of records) {
    const patch: AnyRow = {};
    for (const column of record.imageColumns) {
      const current = record.row[column];
      const direct = replaceValue(current, fromUrl, toUrl);
      if (direct.changed) {
        patch[column] = direct.value;
        continue;
      }
      const decoded = replaceValue(current, decodePathPart(fromUrl), toUrl);
      if (decoded.changed) patch[column] = decoded.value;
    }
    if (!Object.keys(patch).length) continue;
    const { error } = await client.from(record.table).update(patch).eq('id', record.id);
    if (error) throw new Error(`update ${record.table}/${record.id}: ${error.message}`);
    updates += 1;
  }
  return updates;
}

async function optimizeReferencedImages(
  client: SupabaseClient,
  objects: StorageObject[],
  storageRefs: StorageRef[],
  records: RefRecord[],
  apply: boolean,
  stats: ApplyStats,
): Promise<void> {
  const activeRefKeys = new Set(storageRefs.filter((r) => r.active).map((r) => refKey(r.bucket, r.path)));
  const byKey = new Map(objects.map((o) => [refKey(o.bucket, o.path), o]));
  const unique = Array.from(activeRefKeys).map((key) => byKey.get(key)).filter(Boolean) as StorageObject[];

  for (const obj of unique) {
    if (!LOSSY_OR_SOURCE_EXT.test(obj.path)) continue;
    const lower = obj.path.toLowerCase();
    const isPng = lower.endsWith('.png');
    const threshold = isPng ? 500 * 1024 : 400 * 1024;
    if (obj.size <= threshold) continue;

    const oldBuffer = await downloadObject(client, obj);
    const optimized = await sharp(oldBuffer).rotate().webp({ quality: 82, effort: 5 }).toBuffer();
    if (optimized.length >= obj.size * 0.92) continue;

    const newPath = obj.path.replace(/\.(png|jpe?g|jfif)$/i, '.webp');
    if (newPath === obj.path) continue;
    const newUrl = safeGetPublicUrl(client, obj.bucket, newPath);

    if (apply) {
      const upload = await client.storage.from(obj.bucket).upload(newPath, optimized, {
        contentType: 'image/webp',
        upsert: true,
      });
      if (upload.error) throw new Error(`upload optimized ${obj.bucket}/${newPath}: ${upload.error.message}`);
      stats.referenceUpdates += await updateReferences(client, records, obj.publicUrl, newUrl);
      const remove = await client.storage.from(obj.bucket).remove([obj.path]);
      if (remove.error) throw new Error(`remove original ${obj.bucket}/${obj.path}: ${remove.error.message}`);
    }

    stats.optimized.push({
      bucket: obj.bucket,
      oldPath: obj.path,
      newPath,
      oldSize: obj.size,
      newSize: optimized.length,
    });
  }
}

async function removeObjects(client: SupabaseClient, candidates: StorageObject[], apply: boolean, stats: ApplyStats): Promise<void> {
  const byBucket = new Map<string, StorageObject[]>();
  for (const obj of candidates) {
    const arr = byBucket.get(obj.bucket) ?? [];
    arr.push(obj);
    byBucket.set(obj.bucket, arr);
  }
  for (const [bucket, rows] of Array.from(byBucket.entries())) {
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      if (apply) {
        const { error } = await client.storage.from(bucket).remove(chunk.map((r) => r.path));
        if (error) throw new Error(`remove ${bucket}: ${error.message}`);
      }
      stats.deleted.push(...chunk);
    }
  }
}

async function verifyReferencedStorage(client: SupabaseClient, refs: StorageRef[]): Promise<AnyRow[]> {
  const seen = new Set<string>();
  const broken: AnyRow[] = [];
  for (const ref of refs.filter((r) => r.active)) {
    const key = refKey(ref.bucket, ref.path);
    if (seen.has(key)) continue;
    seen.add(key);
    const { error } = await client.storage.from(ref.bucket).download(ref.path);
    if (error) {
      broken.push({ bucket: ref.bucket, path: ref.path, error: error.message });
    }
  }
  return broken;
}

function writeReports(params: {
  objects: StorageObject[];
  storageRefs: StorageRef[];
  referenced: Set<string>;
  liveReferenced: Set<string>;
  duplicates: DuplicateRow[];
  candidates: StorageObject[];
  buckets: AnyRow[];
  phase: string;
  stats: ApplyStats;
  broken: AnyRow[];
}): void {
  const { objects, storageRefs, referenced, duplicates, candidates, buckets, phase, stats, broken } = params;
  const audit = {
    generated_at: new Date().toISOString(),
    phase,
    buckets: auditRows(objects),
    largest_folders: folderRankRows(objects),
    total_files: objects.length,
    total_size: objects.reduce((sum, obj) => sum + obj.size, 0),
    total_mb: Math.round((objects.reduce((sum, obj) => sum + obj.size, 0) / 1024 / 1024) * 100) / 100,
    supabase_bucket_metadata: buckets.map((b) => ({
      name: b.name,
      public: b.public ?? null,
      file_size_limit: b.file_size_limit ?? null,
      allowed_mime_types: b.allowed_mime_types ?? null,
    })),
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'storage-audit.json'), JSON.stringify(audit, null, 2), 'utf8');
  writeCsv(path.join(REPORT_DIR, 'storage-audit.csv'), ['bucket', 'file_count', 'total_size', 'total_mb', 'oldest_file', 'newest_file'], audit.buckets);
  writeCsv(path.join(REPORT_DIR, 'storage-largest-folders.csv'), ['folder', 'file_count', 'total_size', 'total_mb', 'oldest_file', 'newest_file'], audit.largest_folders);

  const orphanRows = objects
    .filter((obj) => IMAGE_EXT.test(obj.path) && !referenced.has(refKey(obj.bucket, obj.path)))
    .sort((a, b) => b.size - a.size)
    .map((obj) => ({
      bucket: obj.bucket,
      file_path: obj.path,
      size: obj.size,
      last_modified: obj.lastModified,
      public_url: obj.publicUrl,
    }));
  writeCsv(path.join(REPORT_DIR, 'orphan-files.csv'), ['bucket', 'file_path', 'size', 'last_modified', 'public_url'], orphanRows);

  writeCsv(
    path.join(REPORT_DIR, 'duplicate-images.csv'),
    ['hash', 'bucket', 'path', 'size', 'width', 'height', 'newest', 'referenced', 'keep', 'action'],
    duplicates,
  );

  writeCsv(
    path.join(REPORT_DIR, 'storage-delete-plan.csv'),
    ['bucket', 'path', 'size', 'lastModified', 'publicUrl'],
    candidates.map((obj) => ({
      bucket: obj.bucket,
      path: obj.path,
      size: obj.size,
      lastModified: obj.lastModified,
      publicUrl: obj.publicUrl,
    })),
  );

  const summary = {
    generated_at: new Date().toISOString(),
    phase,
    storage_before_or_current_bytes: audit.total_size,
    storage_before_or_current_mb: audit.total_mb,
    referenced_storage_objects: storageRefs.length,
    orphan_count: orphanRows.length,
    orphan_reclaimable_bytes: orphanRows.reduce((sum, r) => sum + Number(r.size), 0),
    duplicate_groups: new Set(duplicates.map((r) => r.hash)).size,
    duplicate_delete_candidates: duplicates.filter((r) => r.action === 'delete-unused-duplicate').length,
    delete_candidates: candidates.length,
    delete_candidate_bytes: candidates.reduce((sum, obj) => sum + obj.size, 0),
    files_deleted: stats.deleted.length,
    bytes_deleted: stats.deleted.reduce((sum, obj) => sum + obj.size, 0),
    images_optimized: stats.optimized.length,
    optimization_bytes_reclaimed: stats.optimized.reduce((sum, row) => sum + (row.oldSize - row.newSize), 0),
    reference_updates: stats.referenceUpdates,
    broken_referenced_storage_images: broken,
    security: {
      public_buckets: buckets.filter((b) => b.public === true).map((b) => b.name),
      note: 'Runtime upload validation rejects SVG/script-like files, caps uploads at 5MB, and sniffs JPEG/PNG/WebP. Review reports/rls_audit_recommendations.sql and supabase/security SQL for policy state; direct pg_policies introspection is not available through PostgREST in this script.',
    },
    errors: stats.errors,
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'storage-recovery-summary.json'), JSON.stringify(summary, null, 2), 'utf8');
}

async function main() {
  parseEnvLocal();
  ensureReportsDir();
  const apply = argFlag('--apply');
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_KEY ?? '').trim();
  if (!url || !key) throw new Error('Missing Supabase URL or service role key');

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const stats: ApplyStats = { deleted: [], optimized: [], referenceUpdates: 0, errors: [] };

  console.log(`Storage recovery ${apply ? 'APPLY' : 'DRY-RUN'} started`);
  let initialListing: { buckets: AnyRow[]; objects: StorageObject[] };
  try {
    initialListing = await listAllStorage(client);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const blocked = {
      generated_at: new Date().toISOString(),
      phase: apply ? 'apply' : 'dry-run',
      blocked: true,
      reason: message,
      storage_before_or_current_bytes: null,
      storage_before_or_current_mb: null,
      files_deleted: 0,
      images_optimized: 0,
      reference_updates: 0,
      security: {
        note: 'Supabase API refused bucket/storage catalog access before audit could run. No files were deleted or modified.',
      },
      required_next_step:
        'Restore deletion-capable Supabase access without upgrading or buying anything, then rerun this script. If Supabase remains locked at quota, direct cleanup cannot be performed from this workspace.',
    };
    fs.writeFileSync(path.join(REPORT_DIR, 'storage-recovery-summary.json'), JSON.stringify(blocked, null, 2), 'utf8');
    fs.writeFileSync(path.join(REPORT_DIR, 'storage-audit.json'), JSON.stringify(blocked, null, 2), 'utf8');
    writeCsv(path.join(REPORT_DIR, 'storage-audit.csv'), ['bucket', 'file_count', 'total_size', 'total_mb', 'oldest_file', 'newest_file'], []);
    writeCsv(path.join(REPORT_DIR, 'orphan-files.csv'), ['bucket', 'file_path', 'size', 'last_modified', 'public_url'], []);
    writeCsv(
      path.join(REPORT_DIR, 'duplicate-images.csv'),
      ['hash', 'bucket', 'path', 'size', 'width', 'height', 'newest', 'referenced', 'keep', 'action'],
      [],
    );
    throw new Error(message);
  }
  const { buckets, objects } = initialListing;
  const bucketNames = new Set((buckets ?? []).map((b) => String(b.name)));
  console.log(`Listed ${objects.length} files across ${bucketNames.size} buckets`);

  const records = await loadReferenceRows(client);
  const storageRefs = buildStorageRefs(records, bucketNames);
  const referenced = new Set(storageRefs.map((r) => refKey(r.bucket, r.path)));
  const liveReferenced = new Set(storageRefs.filter((r) => r.active).map((r) => refKey(r.bucket, r.path)));
  console.log(`Resolved ${referenced.size} referenced storage objects (${liveReferenced.size} live)`);

  const { rows: duplicates } = await duplicateRows(client, objects, referenced);
  console.log(`Detected ${new Set(duplicates.map((r) => r.hash)).size} duplicate image groups`);

  const candidates = deletionCandidates(objects, referenced, liveReferenced, duplicates);
  console.log(`Delete candidates: ${candidates.length} files, ${Math.round(candidates.reduce((sum, o) => sum + o.size, 0) / 1024 / 1024)} MB`);

  await removeObjects(client, candidates, apply, stats);
  await optimizeReferencedImages(client, objects, storageRefs, records, apply, stats);

  const after = apply ? await listAllStorage(client) : { buckets, objects };
  const afterRecords = apply ? await loadReferenceRows(client) : records;
  const afterRefs = buildStorageRefs(afterRecords, new Set(after.buckets.map((b) => String(b.name))));
  const broken = await verifyReferencedStorage(client, afterRefs);

  writeReports({
    objects: after.objects,
    storageRefs: afterRefs,
    referenced: new Set(afterRefs.map((r) => refKey(r.bucket, r.path))),
    liveReferenced: new Set(afterRefs.filter((r) => r.active).map((r) => refKey(r.bucket, r.path))),
    duplicates,
    candidates,
    buckets: after.buckets,
    phase: apply ? 'apply' : 'dry-run',
    stats,
    broken,
  });

  const beforeBytes = objects.reduce((sum, obj) => sum + obj.size, 0);
  const afterBytes = after.objects.reduce((sum, obj) => sum + obj.size, 0);
  console.log(`Storage before/current: ${(beforeBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Storage after/current:  ${(afterBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Deleted: ${stats.deleted.length}`);
  console.log(`Optimized: ${stats.optimized.length}`);
  console.log(`Broken referenced storage images: ${broken.length}`);
  console.log(`Reports written to ${REPORT_DIR}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
