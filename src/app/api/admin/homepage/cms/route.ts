import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_BULK_JSON_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { revalidateStorefrontHomepage } from '@/lib/server/storefrontCacheInvalidation';

const CMS_SECTION_TYPES = new Set([
  'hero_carousel',
  'featured_products',
  'category_products',
  'product_carousel',
  'trust_strip',
  'custom_banner',
]);

function clampStr(v: unknown, max: number): string | null {
  if (v === null || v === undefined) return null;
  const s = typeof v === 'string' ? v.trim() : String(v).trim();
  if (!s) return null;
  return s.slice(0, max);
}

function sanitizeRow(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;

  const sectionType =
    clampStr(r.section_type, 120)
    ?? clampStr(r.section_key, 120)
    ?? clampStr(r.type, 120);

  if (!sectionType || !CMS_SECTION_TYPES.has(sectionType)) return null;

  const out: Record<string, unknown> = {
    section_key: sectionType,
    section_type: sectionType,
    type: sectionType,
    title: clampStr(r.title, 4000),
    title_ar: clampStr(r.title_ar, 4000),
    subtitle: clampStr(r.subtitle, 8000),
    subtitle_ar: clampStr(r.subtitle_ar, 8000),
    source_type: clampStr(r.source_type, 200),
    source_value: clampStr(r.source_value, 2000),
    limit_count: (() => {
      const n = Number(r.limit_count);
      return Number.isFinite(n) ? Math.max(1, Math.min(200, Math.floor(n))) : 8;
    })(),
    is_active: typeof r.is_active === 'boolean' ? r.is_active : true,
    sort_order: (() => {
      const n = Number(r.sort_order);
      return Number.isFinite(n) ? Math.floor(n) : 0;
    })(),
    metadata:
      typeof r.metadata === 'object' && r.metadata !== null && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : {},
  };

  return out;
}

function toLegacyPayload(rows: Record<string, unknown>[]) {
  return rows.map((row) => ({
    section_key: row.section_type,
    title: row.title ?? null,
    subtitle: row.subtitle ?? null,
    is_active: row.is_active ?? true,
    sort_order: row.sort_order ?? 0,
    metadata: {
      source_type: row.source_type,
      source_value: row.source_value,
      limit_count: row.limit_count,
      title_ar: row.title_ar,
      subtitle_ar: row.subtitle_ar,
    },
  }));
}

export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const parsed = await parseJsonBody(request, ADMIN_BULK_JSON_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.data as { rows?: unknown } | null;
  const rawRows = raw?.rows;
  if (!Array.isArray(rawRows)) {
    return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
  }

  const rows = rawRows.map(sanitizeRow).filter(Boolean) as Record<string, unknown>[];

  const admin = getAdminServiceSupabase();

  const { error: deleteError } = await admin
    .from('homepage_sections')
    .delete()
    .in('section_type', ['hero_carousel', 'featured_products', 'category_products', 'product_carousel', 'trust_strip', 'custom_banner']);

  if (deleteError && (deleteError as { code?: string }).code !== '42P01') {
    if (process.env.NODE_ENV !== 'production') console.warn(deleteError);
    return NextResponse.json({ ok: false, error: 'Could not reset CMS homepage rows.' }, { status: 400 });
  }

  // The delete already changed public data; invalidate even if a following insert fails.
  revalidateStorefrontHomepage();

  if (rows.length === 0) {
    return NextResponse.json({ ok: true });
  }

  let { error: insertError } = await admin.from('homepage_sections').insert(rows);
  if (insertError && (insertError as { code?: string }).code === '42703') {
    const retry = await admin.from('homepage_sections').insert(toLegacyPayload(rows));
    insertError = retry.error ?? null;
  }

  if (insertError) {
    if (process.env.NODE_ENV !== 'production') console.warn(insertError);
    return NextResponse.json({ ok: false, error: 'Could not save homepage CMS sections.' }, { status: 400 });
  }

  revalidateStorefrontHomepage();
  return NextResponse.json({ ok: true });
}
