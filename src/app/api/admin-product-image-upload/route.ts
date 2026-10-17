import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { assertMultipartBodySize } from '@/lib/server/httpJson';

export const runtime = 'nodejs';

/** Reject body before buffering multipart; finalized file capped separately. */
const MULTIPART_BODY_MAX_BYTES = 6 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function sniffRaster(bytes: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'png';
  if (bytes.length >= 12 && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function safeSegment(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;

  const sizeReject = assertMultipartBodySize(request, MULTIPART_BODY_MAX_BYTES);
  if (sizeReject) return sizeReject;

  const form = await request.formData();
  const file = form.get('file');
  const categoryRaw = String(form.get('category') ?? '');
  const filenameRaw = String(form.get('filename') ?? '');

  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: 'Missing file' }, { status: 400 });
  }
  if (!categoryRaw.trim() || !filenameRaw.trim()) {
    return NextResponse.json({ ok: false, error: 'Missing category or filename' }, { status: 400 });
  }
  const declaredType = String(file.type ?? '').toLowerCase();
  if (declaredType.includes('svg') || declaredType === 'application/xml' || declaredType === 'image/svg+xml') {
    return NextResponse.json({ ok: false, error: 'SVG and script-like uploads are not allowed' }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: 'Product image must be between 1 byte and 5 MB' }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  const sniffed = sniffRaster(bytes);
  if (!sniffed) {
    return NextResponse.json({ ok: false, error: 'Only JPEG, PNG, or WebP images are accepted' }, { status: 400 });
  }

  const category = safeSegment(categoryRaw) || 'uncategorized';
  const filenameStem = filenameRaw.replace(/\.(webp|jpe?g|png)$/i, '');
  const ext = sniffed === 'jpeg' ? 'jpg' : sniffed === 'png' ? 'png' : 'webp';
  const filename = `${safeSegment(filenameStem) || 'product-image'}.${ext}`;
  const catalogRoot = path.resolve(process.cwd(), 'public', 'catalog');
  const targetDir = path.resolve(catalogRoot, category);
  const targetPath = path.resolve(targetDir, filename);
  const relativeToRoot = path.relative(catalogRoot, targetPath);
  if (!relativeToRoot || relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
    return NextResponse.json({ ok: false, error: 'Invalid path.' }, { status: 400 });
  }

  await mkdir(targetDir, { recursive: true });
  await writeFile(targetPath, bytes);

  return NextResponse.json({
    ok: true,
    imageUrl: `/catalog/${category}/${filename}`,
    category,
    filename,
  });
}
