// Product photo validation/optimisation (shared by the gallery upload API).
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { processProductImage } from '../src/lib/server/productImageProcessing';

(async () => {
  const big = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#c7644f' } }).jpeg().toBuffer();
  const out = await processProductImage(new File([new Uint8Array(big)], 'a.jpg', { type: 'image/jpeg' }));
  assert.equal(out.contentType, 'image/webp'); assert.equal(out.width, 1600); assert.ok(out.bytes.length < big.length);
  const tiny = await sharp({ create: { width: 120, height: 120, channels: 3, background: '#000' } }).png().toBuffer();
  await assert.rejects(processProductImage(new File([new Uint8Array(tiny)], 't.png', { type: 'image/png' })), /too small/);
  await assert.rejects(processProductImage(new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'x.svg', { type: 'image/svg+xml' })), /SVG/);
  await assert.rejects(processProductImage(new File(['GIF89a....'], 'x.jpg', { type: 'image/jpeg' })), /only JPEG/);
  await assert.rejects(processProductImage(new File([new Uint8Array(6 * 1024 * 1024)], 'h.jpg', { type: 'image/jpeg' })), /5 MB/);
  console.log('product-image-processing: 5 checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
