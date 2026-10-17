/**
 * Match BRIVA catalogue rows with El Alfy listing imagery (download → Supabase Storage).
 * Allowed sources as configured via ELALFY_PAGES env (comma URLs) else defaults below.
 *
 *   npx tsx scripts/import-briva-elalfy-images.ts
 *   npx tsx scripts/import-briva-elalfy-images.ts --apply --limit 120
 */

import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { createClient } from '@supabase/supabase-js';
import { downloadImage, uploadBufferDeterministic } from '@/lib/import/raya/images';
import { sanitizeFolderKey } from '@/lib/import/raya/normalize';
import { resolveStorefrontPrimaryImageUrl } from '@/lib/storefrontNormalize';

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith('#') && t.includes('=')) {
      const idx = t.indexOf('=');
      const k = t.slice(0, idx).trim();
      const v = t.slice(idx + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

function parseArgs() {
  const argv = process.argv.slice(2);
  let limit = 200;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--limit' && argv[i + 1]) limit = Number(argv[i + 1]) || limit;
  }
  return { apply: argv.includes('--apply'), limit };
}

const UA = 'Mozilla/5.0 (compatible; IM-ZONE-catalog/1.0; +https://imzoneonline.com/)';

/** Very light normalisation for loose title match */
function blob(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type RemoteHit = { title: string; img: string; href: string };

async function scrapePage(pageUrl: string, cap: number): Promise<RemoteHit[]> {
  const res = await fetch(pageUrl, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`fetch ${pageUrl} ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: RemoteHit[] = [];
  $('a.product, li.product a, .woocommerce-LoopProduct-link, ul.products li.product a').each((_, el) => {
    if (out.length >= cap) return false;
    const a = $(el);
    let title = (a.find('h2,.woocommerce-loop-product__title').first().text() || a.attr('aria-label') || a.text()).trim();
    let imgEl = a.find('img').first().attr('src') || '';
    const href = new URL(a.attr('href') || pageUrl, pageUrl).toString();
    if (!title || !imgEl) return;
    imgEl = new URL(imgEl, pageUrl).toString();
    out.push({ title, img: imgEl, href });
    return undefined;
  });
  return out;
}

function similarityTokens(a: string, b: string): number {
  const A = new Set(blob(a).split(/\s+/).filter((t) => t.length >= 3));
  const B = blob(b).split(/\s+/).filter((t) => t.length >= 3);
  if (!B.length) return 0;
  let hit = 0;
  const alist = Array.from(A);
  for (const t of B) if (alist.some((aa) => aa.includes(t) || t.includes(aa))) hit += 1;
  return hit / B.length;
}

function levenshteinDist(a: string, b: string): number {
  if (a === b) return 0;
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

function similarityCompact(a: string, b: string): number {
  const A = blob(a).replace(/\s+/g, '').slice(0, 220);
  const B = blob(b).replace(/\s+/g, '').slice(0, 220);
  if (A.length < 8 || B.length < 8) return 0;
  const d = levenshteinDist(A, B);
  return 1 - d / Math.max(A.length, B.length, 1);
}

/** Require strong agreement (≥0.90) via token overlap and/or normalized string similarity. */
function combinedSimilarity(a: string, b: string): number {
  return Math.max(similarityTokens(a, b), similarityCompact(a, b));
}

const MATCH_THRESHOLD = 0.9;

const WEAK = /(?:placeholder|logo[-_]banner|^data:|\.svg(\?|$))/i;

async function main() {
  parseEnvLocal();
  const { apply, limit } = parseArgs();

  const defaultPages =
    process.env.ELALFY_PAGES ??
    [
      'https://elalfyeg.com/shop?product_cat=coffee-machines',
      'https://elalfyeg.com/shop?product_cat=espresso-machines',
    ].join(',');
  const pages = defaultPages.split(',').map((s) => s.trim()).filter(Boolean);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) {
    console.error('Missing Supabase env');
    process.exit(1);
  }
  const client = createClient(url, key);

  const remotePool: RemoteHit[] = [];
  for (const p of pages) {
    try {
      const chunk = await scrapePage(p, limit);
      remotePool.push(...chunk);
      console.log(`Scraped ${chunk.length} from ${p}`);
    } catch (e) {
      console.warn(String(e));
    }
  }

  const { data: brivaRows } = await client
    .from('products')
    .select('id,name,name_en,name_ar,brand,image,image_url')
    .ilike('name', '%briva%');

  const audit: Record<string, unknown>[] = [];

  const candidates = ((brivaRows ?? []) as Record<string, unknown>[]).slice(0, limit);

  for (const row of candidates) {
    const combined = `${row.name ?? ''} ${row.name_en ?? ''} ${row.name_ar ?? ''}`;
    let best: { hit: RemoteHit; score: number } | null = null;
    for (const hit of remotePool) {
      const s = combinedSimilarity(combined, hit.title);
      if (!best || s > best.score) best = { hit, score: s };
    }
    const current = resolveStorefrontPrimaryImageUrl(row);
    const weakCurrent = WEAK.test(current || '') || current.length < 12;

    if (!best || best.score < MATCH_THRESHOLD) {
      audit.push({ id: row.id, status: 'unmatched-product', combined, score: best?.score ?? 0 });
      continue;
    }
    if (!weakCurrent && current) {
      audit.push({ id: row.id, status: 'skipped-has-image', matched: best.hit.title });
      continue;
    }
    if (!apply) {
      audit.push({ id: row.id, status: 'dry-run', matched: best.hit.title, confidence: best.score });
      continue;
    }
    try {
      const { buffer, contentType } = await downloadImage(best.hit.img);
      const slug = sanitizeFolderKey(String(row.id ?? 'briva'));
      const pub = await uploadBufferDeterministic(client, buffer, contentType, `briva-elalfy/${slug}`, 0);
      let upd = await client.from('products').update({ image_url: pub, image: pub }).eq('id', row.id);
      if (upd.error?.message?.includes('image')) {
        upd = await client.from('products').update({ image_url: pub }).eq('id', row.id);
      }
      if (upd.error) throw new Error(upd.error.message);
      audit.push({ id: row.id, status: 'uploaded', url: pub });
      console.log('✓', row.id);
    } catch (e) {
      audit.push({ id: row.id, status: 'fail', reason: String(e) });
    }
  }

  fs.writeFileSync(path.join(process.cwd(), 'briva-elalfy-audit.json'), JSON.stringify(audit, null, 2));
  console.log('Wrote briva-elalfy-audit.json — run with --apply to write images.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
