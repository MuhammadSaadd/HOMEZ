import type { SupabaseClient } from '@supabase/supabase-js';

/** Match admin merchandising uploads (bytes). */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const DEFAULT_BUCKET = 'public-assets';

function extFromContentType(ct: string): string {
  const s = ct.split(';')[0]?.trim().toLowerCase() ?? '';
  if (s.includes('jpeg') || s.endsWith('/jpg')) return 'jpg';
  if (s.includes('png')) return 'png';
  if (s.includes('webp')) return 'webp';
  if (s.includes('gif')) return 'gif';
  return 'bin';
}

function safeSegment(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80);
}

export interface DownloadImageResult {
  buffer: Buffer;
  contentType: string;
}

export async function downloadImage(url: string): Promise<DownloadImageResult> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; IM-ZONE-catalog-import/1.0)',
      Accept: 'image/*,*/*',
    },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching image`);
  }
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('image/')) {
    throw new Error(`Not an image Content-Type: ${contentType}`);
  }
  const ab = await res.arrayBuffer();
  const buffer = Buffer.from(ab);
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(`Image too large: ${buffer.length}b (max ${MAX_IMAGE_BYTES})`);
  }
  if (buffer.length < 128) {
    throw new Error('Image payload too small');
  }
  return { buffer, contentType };
}

export async function uploadBufferToProductsFolder(
  supabase: SupabaseClient,
  buffer: Buffer,
  contentType: string,
  suggestedBaseName: string,
  bucket = DEFAULT_BUCKET,
): Promise<string> {
  const ext = extFromContentType(contentType);
  const path = `products/raya-import/${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${safeSegment(suggestedBaseName)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType: contentType.split(';')[0]?.trim() || 'application/octet-stream',
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Missing public URL after upload');
  return data.publicUrl;
}

/**
 * Deterministic Storage path for idempotent re-imports:
 * `products/raya-import/{folderKey}/{index}.{ext}`
 */
/** Elalfy import layout: `products/elalfy-import/{key}/{index}.{ext}` */
export async function uploadBufferElalfyImport(
  supabase: SupabaseClient,
  buffer: Buffer,
  contentType: string,
  folderKey: string,
  index: number,
  bucket = DEFAULT_BUCKET,
): Promise<string> {
  const ext = extFromContentType(contentType);
  const folder = safeSegment(folderKey).slice(0, 100) || 'product';
  const path = `products/elalfy-import/${folder}/${index}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType: contentType.split(';')[0]?.trim() || 'application/octet-stream',
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Missing public URL after upload');
  return data.publicUrl;
}

export async function uploadBufferDeterministic(
  supabase: SupabaseClient,
  buffer: Buffer,
  contentType: string,
  folderKey: string,
  index: number,
  bucket = DEFAULT_BUCKET,
): Promise<string> {
  const ext = extFromContentType(contentType);
  const folder = safeSegment(folderKey).slice(0, 100) || 'product';
  const path = `products/raya-import/${folder}/${index}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType: contentType.split(';')[0]?.trim() || 'application/octet-stream',
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Missing public URL after upload');
  return data.publicUrl;
}

export { DEFAULT_BUCKET };
