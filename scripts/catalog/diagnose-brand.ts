/**
 * DB audit for storefront/admin visibility gaps on a brand (or brand-like substring).
 *
 * npx tsx scripts/catalog/diagnose-brand.ts --brand briva
 *
 * Prefer SUPABASE_SERVICE_ROLE_KEY (full row visibility vs RLS). Falls back to anon for
 * read-only diagnostics when permitted. Writes are never performed from this script.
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
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

function parseArg(flag: string): string | null {
  const hit = process.argv.find((a) => a === flag || a.startsWith(`${flag}=`));
  if (!hit) return null;
  if (hit.includes('=')) return hit.split('=').slice(1).join('=').trim() || null;
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('-')) {
    return process.argv[idx + 1].trim();
  }
  return null;
}

function s(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function asBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (v === 1 || v === '1' || v === 'true') return true;
  if (v === 0 || v === '0' || v === 'false') return false;
  return null;
}

function escapeIlike(p: string): string {
  return p.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/** Approximate storefront “could appear” gate (aligned with admin public_live heuristic). */
function approxPublicSafe(row: Row): boolean {
  const ia = asBool(row.is_active);
  const ca = asBool(row.client_approved);
  const vis = typeof row.visible === 'boolean'
    ? row.visible
    : row.visible === null || row.visible === undefined
      ? true
      : asBool(row.visible);
  const price = Number(row.price ?? row.price_egp ?? 0);
  const img = resolveStorefrontPrimaryImageUrl(row).length > 0;
  return ia === true
    && ca === true
    && vis !== false
    && img
    && price > 0
    && Number.isFinite(price);
}

function whyNotApproxPublicSafe(row: Row): string[] {
  const reasons: string[] = [];
  if (asBool(row.is_active) !== true) reasons.push('is_active is not true');
  if (asBool(row.client_approved) !== true) reasons.push('client_approved is not true');
  const vis = row.visible === null || row.visible === undefined ? true : asBool(row.visible);
  if (vis === false) reasons.push('visible is false');
  const price = Number(row.price ?? row.price_egp ?? 0);
  if (!(price > 0) || !Number.isFinite(price)) reasons.push('price missing or ≤ 0');
  if (resolveStorefrontPrimaryImageUrl(row).length === 0) {
    reasons.push('no storefront-resolvable image (image / image_url / gallery JSON)');
  }
  if (asBool(row.needs_review) === true) reasons.push('needs_review is true');
  const act = s(row.activation_status);
  if (act && /hold|paused|inactive|blocked|draft/i.test(act)) reasons.push(`activation_status suggests gate: "${act}"`);
  if (s(row.deleted_at)) reasons.push(`deleted_at is set (${s(row.deleted_at)})`);
  if (row.hidden !== undefined && asBool(row.hidden) === true) reasons.push('hidden is true');
  return Array.from(new Set(reasons));
}

function suggestionForRow(reasons: string[]): string[] {
  const out = new Set<string>();
  if (reasons.some((r) => r.includes('price'))) out.add('Set a storefront price (> 0) or price_egp.');
  if (reasons.some((r) => r.includes('image'))) {
    out.add('Attach storefront image via image/image_url or gallery JSON (images column).');
  }
  if (reasons.some((r) => r.includes('visible'))) out.add('Set visible=true for storefront PDP/list routes that respect visibility.');
  if (reasons.some((r) => r.includes('is_active'))) out.add('Set is_active=true after QA.');
  if (reasons.some((r) => r.includes('client_approved'))) out.add('Mark client_approved=true or run your usual approval workflow.');
  if (reasons.some((r) => r.includes('needs_review'))) out.add('Clear needs_review=false after correcting source data.');
  if (reasons.some((r) => r.includes('deleted_at'))) out.add('Clear deleted_at if this SKU should remain in catalog.');
  if (reasons.some((r) => r.includes('hidden'))) out.add('Set hidden=false if the column participates in storefront RLS/policy.');
  return Array.from(out);
}

async function main(): Promise<void> {
  parseEnvLocal();
  const apply = process.argv.includes('--apply');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = serviceKey || anonKey;
  if (!supabaseUrl || !key) {
    throw new Error('Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }

  const brandCli = parseArg('--brand') ?? 'briva';

  /** Search fragments for typo coverage (brivia, “briva coffee”, etc.). */
  const needles = Array.from(new Set([
    brandCli.trim(),
    brandCli.trim().replace(/\s+/g, ''),
    `${brandCli} coffee`.trim(),
    `${brandCli}`.replace(/a$/i, 'ia'),
    'brivia',
    'brivia coffee',
  ].filter(Boolean)));

  console.log(`${'='.repeat(60)}\ndiagnose-brand needles: ${needles.join(' | ')}\n${'='.repeat(60)}`);

  const admin = createClient(supabaseUrl, key);

  const selectCols = [
    'id',
    'name',
    'name_en',
    'name_ar',
    'brand',
    'category_parent',
    'category',
    'subcategory',
    'price',
    'price_egp',
    'image',
    'image_url',
    'is_active',
    'client_approved',
    'visible',
    'needs_review',
    'activation_status',
    'hidden',
    'deleted_at',
    'correction_notes',
    'source_notes',
  ].join(',');

  const rowById = new Map<string, Row>();
  for (const rawNeedle of needles.slice(0, 10)) {
    const needle = rawNeedle.trim().toLowerCase();
    if (needle.length < 2) continue;
    const p = `%${escapeIlike(needle)}%`;
    const clause = [`brand.ilike.${p}`, `name.ilike.${p}`, `name_en.ilike.${p}`, `name_ar.ilike.${p}`].join(',');
    const { data: chunk, error: errOr } = await admin.from('products').select(selectCols).or(clause);
    if (errOr) throw new Error(`${errOr.message} (clause ${needle})`);
    for (const r of ((chunk ?? []) as unknown as Row[])) {
      rowById.set(s(r.id), r);
    }
  }

  const rows = Array.from(rowById.values());

  const byParent: Record<string, number> = {};
  for (const r of rows) {
    const p = s(r.category_parent) || '(no parent)';
    byParent[p] = (byParent[p] ?? 0) + 1;
  }

  const samplesDetailed = rows.slice(0, 12).map((r) => {
    const blockers = whyNotApproxPublicSafe(r);
    const id = s(r.id);
    return {
      id,
      name: s(r.name_en) || s(r.name),
      brand: s(r.brand),
      category_parent: s(r.category_parent),
      category: s(r.category),
      subcategory: s(r.subcategory),
      notes: suggestionForRow(blockers),
      approxPublicLooksOk: approxPublicSafe(r),
      blockersLikelyVsStorefrontApproximation: blockers,
    };
  });

  const priced = rows.filter((r) => Number(r.price ?? r.price_egp ?? 0) > 0).length;
  const imaged = rows.filter((r) => resolveStorefrontPrimaryImageUrl(r).length > 0).length;
  const activeTrue = rows.filter((r) => asBool(r.is_active) === true).length;
  const clientOk = rows.filter((r) => asBool(r.client_approved) === true).length;
  const approxPub = rows.filter((r) => approxPublicSafe(r)).length;

  const report = {
    keyMode: serviceKey ? 'service_role' : 'anon',
    brandArg: brandCli,
    needleCount: needles.length,
    matchedRowsTotal: rows.length,
    pricedCount: priced,
    imagedCount: imaged,
    isActiveTrue: activeTrue,
    clientApprovedTrue: clientOk,
    approxPublicSafeCountApproximation: approxPub,
    countsByCategoryParent: byParent,
    sampleProducts: samplesDetailed,
    codeSearchHint: [
      `Search codebase for '${brandCli}' and related import keys (cafelax, competitor_name, correction_notes).`,
      'Inspect public product listing filters in src/lib/catalog and PDP loaders for extra gates.',
      'Inspect Supabase policies on public.products selects if gated rows disappear while admin shows them.',
    ],
    applyFlagSeen: apply,
    remediationNote:
      `--apply does not mutate rows; reconcile via admin tooling or audited SQL.`,
  };

  console.log(JSON.stringify(report, null, 2));

  if (apply) {
    console.log('\n[diagnose-brand] --apply was ignored (no automatic updates).');
  }
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
