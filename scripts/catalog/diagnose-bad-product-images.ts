/**
 * Reports products whose primary/display image looks like a brand logo placeholder
 * vs a typical packshot — does not mutate the database.
 *
 *   npx tsx scripts/catalog/diagnose-bad-product-images.ts
 *
 * Prefer SUPABASE_SERVICE_ROLE_KEY read-only diagnostics (aligned with PDP image resolution).
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { resolveStorefrontPrimaryImageUrl } from '@/lib/storefrontNormalize';

type Row = Record<string, unknown>;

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

const LOGO_PATH_HINTS =
  /\b(?:\/logo\/|_logo\.|logo\.(?:png|jpg|webp)|watermark|placeholder|no[-_]?image|missing[-_]?image|default[-_]?product|icon-?only|sprite|badge|trust[_-]?mark)\b/i;
const SAME_URL_WARN_THRESHOLD = 40;

function urlStem(u: string): string {
  try {
    const x = new URL(u);
    return `${x.hostname}${x.pathname}`.toLowerCase();
  } catch {
    return u.toLowerCase();
  }
}

async function main() {
  parseEnvLocal();
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !key) {
    console.error('Need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or anon) in env.');
    process.exit(2);
    return;
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const out: Row[] = [];
  const BATCH = 500;

  for (let from = 0; from < 200000; from += BATCH) {
    const to = from + BATCH - 1;
    const { data, error } = await admin
      .from('products')
      .select(
        ['id', 'brand', 'name', 'image', 'image_url', 'images', 'gallery_images', 'needs_review', 'image_quality'].join(','),
      )
      .range(from, to);
    if (error) {
      console.error('Query error:', error.message);
      process.exit(1);
      return;
    }
    const rows = (Array.isArray(data) ? data : []) as unknown as Row[];
    if (!rows.length) break;
    out.push(...rows);
    if (rows.length < BATCH) break;
  }

  const picks: { id: unknown; reasons: string[]; url: string }[] = [];
  const urlUses = new Map<string, number>();

  for (const row of out) {
    const u = resolveStorefrontPrimaryImageUrl(row as Row);
    if (!u) continue;
    const stem = urlStem(u);
    urlUses.set(stem, (urlUses.get(stem) ?? 0) + 1);
  }

  for (const row of out) {
    const urlRaw = resolveStorefrontPrimaryImageUrl(row as Row);
    if (!urlRaw) continue;
    const reasons: string[] = [];

    const low = urlRaw.toLowerCase();
    if (LOGO_PATH_HINTS.test(urlRaw)) reasons.push('url_path_logo_or_placeholder_hint');

    const stem = urlStem(urlRaw);
    const uses = urlUses.get(stem) ?? 0;
    if (uses >= SAME_URL_WARN_THRESHOLD) reasons.push(`same_image_url_heavy_hit_${uses}x`);

    let galleryLen = 0;
    const g = row.images ?? row.gallery ?? row.gallery_images;
    if (Array.isArray(g)) galleryLen = g.filter((x) => typeof x === 'string' && x.trim()).length;

    const primaryBlank = !(typeof row.image === 'string' && row.image.trim())
      && !(typeof row.image_url === 'string' && row.image_url.trim());
    if (primaryBlank && galleryLen > 0) reasons.push('primary_empty_but_gallery_present');

    if (reasons.length) {
      picks.push({ id: row.id, reasons, url: urlRaw.slice(0, 150) });
    }
  }

  console.log(JSON.stringify({
    scannedRows: out.length,
    flagged: picks.length,
    sample: picks.slice(0, 30),
    topDuplicatedUrls: Array.from(urlUses.entries())
      .filter(([, n]) => n >= SAME_URL_WARN_THRESHOLD)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15),
  }, null, 2));
}

void main();
