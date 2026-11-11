import sharp from 'sharp';

export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function sniffRaster(bytes: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'png';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * Validates a JPEG/PNG/WebP product photo (magic bytes, size, decodable, sane dimensions) and re-encodes it as an
 * auto-rotated WebP capped at 1600 px. Throws a user-readable Error when the file is not acceptable.
 */
export async function processProductImage(file: File): Promise<{ bytes: Buffer; contentType: 'image/webp'; width: number; height: number }> {
  const t = String(file.type ?? '').toLowerCase();
  if (t.includes('svg') || t.includes('xml')) throw new Error(`${file.name}: SVG/XML files are not allowed.`);
  if (file.size <= 0 || file.size > PRODUCT_IMAGE_MAX_BYTES) throw new Error(`${file.name}: images must be up to 5 MB.`);
  const original = Buffer.from(await file.arrayBuffer());
  if (!sniffRaster(original)) throw new Error(`${file.name}: only JPEG, PNG or WebP images are accepted.`);
  const img = sharp(original, { limitInputPixels: 40_000_000, failOn: 'error' });
  const meta = await img.metadata().catch(() => null);
  if (!meta?.width || !meta?.height) throw new Error(`${file.name}: the image could not be read.`);
  if (Math.min(meta.width, meta.height) < 300) throw new Error(`${file.name}: too small (${meta.width}×${meta.height}); use at least 300 px.`);
  const { data, info } = await img.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  return { bytes: data, contentType: 'image/webp', width: info.width, height: info.height };
}
