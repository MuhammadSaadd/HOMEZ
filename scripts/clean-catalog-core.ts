/**
 * One-off safe catalog hygiene: brand canonicalization, hide denylist brands,
 * backfill model tokens, improve clearly generic spare names.
 *
 *   npx tsx scripts/clean-catalog-core.ts
 *   npx tsx scripts/clean-catalog-core.ts --apply
 *
 * Writes catalog-cleanup-audit.json + .csv (no deletes).
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isDeniedPublicBrand, sanitizeBrandForStore, publicBrandLabel } from '@/lib/brandDisplay';
import { repairSearchMojibake } from '@/lib/server/adminCatalogSearchNormalize';
import { rowIsStorefrontPublicVisible } from '@/lib/server/storefrontPublicVisibility';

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

const MODEL_RX = /[a-z]{2,}\d{2,}/gi;

/** Extract model-like tokens from free text */
function extractModelTokensFromBlob(blob: string): string[] {
  const m = repairSearchMojibake(blob).match(MODEL_RX) ?? [];
  return Array.from(new Set(m.map((x) => x.toLowerCase())));
}

function canonicalBrandPatch(raw: string | null): string | null {
  if (raw == null || !String(raw).trim()) return null;
  let t = repairSearchMojibake(String(raw).trim());
  const low = t.toLowerCase().replace(/\s+/g, ' ');
  if (/^delonghi$|^de\s*longhi$/i.test(low) || /^de\s*'?\s*longhi$/i.test(low)) return 'De’Longhi';
  if (/deâ€™?\s*longhi/i.test(t)) return 'De’Longhi';
  const s = sanitizeBrandForStore(t);
  return s || t.trim();
}

function shouldHideByBrand(raw: string | null | undefined): boolean {
  if (!raw?.trim()) return false;
  const repaired = repairSearchMojibake(String(raw).trim());
  return isDeniedPublicBrand(repaired) || isDeniedPublicBrand(raw.trim());
}

const GENERIC_SPARE =
  /\bim\s*zone\s*spare\b|\bspare\s*parts?\s*(only|catalog)?\s*$|\u0642\u0637\u0639\s*\u063A\u064A\u0627\u0631\s*\u0639\u0627\u0645/i;

function inferPartType(blob: string): string {
  if (/\b(?:filter|فلتر)\b/.test(blob)) return 'Water filter';
  if (/\b(?:tank|خزان|reservoir)\b/.test(blob)) return 'Tank';
  if (/\b(?:drip\s*tray|tray)\b/i.test(blob)) return 'Tray';
  if (/\b(?:seal|gasket|o-?ring)\b/i.test(blob)) return 'Seal';
  if (/\b(?:portafilter|handle)\b/i.test(blob)) return 'Portafilter';
  return 'Spare part';
}

function proposeSpareTitle(row: Record<string, unknown>): string | null {
  const name = String(row.name ?? '');
  const nameEn = String(row.name_en ?? '');
  const nameAr = String(row.name_ar ?? '');
  if (!(GENERIC_SPARE.test(name) || GENERIC_SPARE.test(nameEn) || GENERIC_SPARE.test(nameAr))) return null;

  const brand = publicBrandLabel(String(row.brand ?? '')).trim()
    || (canonicalBrandPatch(String(row.brand ?? ''))?.replace(/[^a-z\u0600-\u06FF\d\s'’+.]/gi, '').trim())
    || '';
  const merged = `${name}\n${nameEn}\n${nameAr}\n${row.description ?? ''}\n${row.model ?? ''}\n${row.sku ?? ''}\n${(row.compatibility as string) ?? ''}`;
  const tokens = extractModelTokensFromBlob(merged);
  const model = (String(row.model ?? '').trim()) || tokens.sort((a, b) => b.length - a.length)[0] || '';

  const part = inferPartType(merged);
  if (!brand && !model) return `${part}`;
  const pieces = [brand, model ? model.toUpperCase() : '', part].filter(Boolean);
  return pieces.join(' — ');
}

type AuditRow = {
  id: string;
  patches: Record<string, unknown>;
  reasons: string[];
};

function csvEscape(v: string) {
  return `"${String(v).replace(/"/g, '""')}"`;
}

function countVisible(rows: Record<string, unknown>[]) {
  return rows.filter((r) => rowIsStorefrontPublicVisible(r)).length;
}

async function main() {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const probe = await client.from('products').select('*').limit(1);
  const cols = new Set(Object.keys(((probe.data?.[0] as Record<string, unknown>) ?? {}) as Record<string, unknown>));
  const hasCompat = cols.has('compatibility');

  const baseCols = [
    'id',
    'name',
    'name_en',
    'name_ar',
    'sku',
    'model',
    'brand',
    'description',
    'hidden',
    'archived',
    'is_active',
    'client_approved',
    'deleted_at',
    'price',
    'price_egp',
    'image',
    'image_url',
    'images',
    'gallery_images',
  ];
  if (hasCompat) baseCols.splice(baseCols.indexOf('description') + 1, 0, 'compatibility');

  const selectList = Array.from(new Set(baseCols)).join(',');

  const allRows: Record<string, unknown>[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const q = client
      .from('products')
      .select(selectList)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const chunk = ((data ?? []) as unknown) as Record<string, unknown>[];
    allRows.push(...chunk);
    if (chunk.length < pageSize) break;
  }

  const beforeVisible = countVisible(allRows);

  const audit: AuditRow[] = [];

  for (const row of allRows) {
    const id = String(row.id ?? '');
    if (!id) continue;
    const patches: Record<string, unknown> = {};
    const reasons: string[] = [];

    const brandRaw = row.brand != null ? String(row.brand) : '';
    const canonBrand = canonicalBrandPatch(brandRaw);

    if (shouldHideByBrand(brandRaw)) {
      patches.hidden = true;
      patches.archived = true;
      patches.is_active = false;
      reasons.push('hide_blocked_brand');
    } else if (canonBrand && canonBrand !== brandRaw && !isDeniedPublicBrand(canonBrand)) {
      patches.brand = canonBrand;
      reasons.push('brand_canonical');
    }

    const textBlob = [
      row.name,
      row.name_en,
      row.name_ar,
      row.sku,
      row.model,
      row.description,
      hasCompat ? row.compatibility : '',
    ]
      .map((x) => (x != null ? String(x) : ''))
      .join('\n');

    const existingModel = String(row.model ?? '').trim();
    if (!existingModel) {
      const cand = extractModelTokensFromBlob(textBlob);
      if (cand.length === 1) {
        patches.model = cand[0]!.toUpperCase();
        reasons.push('model_single_token');
      }
    }

    const newTitle = proposeSpareTitle({ ...row, model: patches.model ?? row.model, brand: patches.brand ?? row.brand });
    if (newTitle && newTitle.trim() && newTitle.trim() !== String(row.name ?? '').trim()) {
      patches.name = newTitle.trim();
      reasons.push('generic_spare_rename');
    }

    if (!Object.keys(patches).length) continue;

    audit.push({ id, patches, reasons });
  }

  if (apply) {
    for (const { id, patches } of audit) {
      const { error } = await client.from('products').update(patches).eq('id', id);
      if (error) console.error(`Update failed ${id}:`, error.message);
    }
    console.log(`Applied ${audit.length} row updates.`);
  } else {
    console.log(`Dry-run: would update ${audit.length} rows.`);
  }

  const afterRows = audit.length && apply ? await refreshRows(client, selectList, pageSize) : allRows.map((r) => {
    const hit = audit.find((a) => a.id === String(r.id));
    if (!hit) return r;
    return { ...r, ...hit.patches };
  });

  const afterVisible = audit.length ? countVisible(afterRows) : beforeVisible;

  const report = {
    generated_at: new Date().toISOString(),
    apply,
    products_scanned: allRows.length,
    rows_to_update: audit.length,
    visible_count_before: beforeVisible,
    visible_count_after_estimate: afterVisible,
  };

  const jsonPath = path.join(process.cwd(), 'catalog-cleanup-audit.json');
  const csvPath = path.join(process.cwd(), 'catalog-cleanup-audit.csv');
  fs.writeFileSync(jsonPath, JSON.stringify({ report, audit }, null, 2));
  fs.writeFileSync(
    csvPath,
    ['id', 'reasons', 'patch_json']
      .join(',')
      .concat('\n')
      .concat(
        audit
          .map((a) =>
            [csvEscape(a.id), csvEscape(a.reasons.join(';')), csvEscape(JSON.stringify(a.patches))].join(','),
          )
          .join('\n'),
      ),
  );

  console.log('\n=== Catalog cleanup summary ===');
  console.log(JSON.stringify(report, null, 2));
  console.log(`Wrote ${jsonPath}`);
  console.log(`Wrote ${csvPath}`);
  if (!apply) console.log('Re-run with --apply to persist.');
}

async function refreshRows(client: SupabaseClient, selectList: string, pageSize: number) {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client
      .from('products')
      .select(selectList)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const chunk = ((data ?? []) as unknown) as Record<string, unknown>[];
    out.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return out;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
