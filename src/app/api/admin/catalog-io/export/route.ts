import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { ADMIN_BULK_JSON_MAX_BYTES } from '@/lib/server/adminApiLimits';
import { UUID_RE } from '@/lib/adminSessionTokenShared';
import { buildExportCsv } from '@/lib/catalogImport';
import { loadCatalogForIo } from '@/lib/server/catalogIo';

export const dynamic = 'force-dynamic';

/** Owner-only (middleware): catalogue CSV for all products, or for the given product IDs (selection / filtered view). */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const parsed = await parseJsonBody(request, ADMIN_BULK_JSON_MAX_BYTES);
  if (!parsed.ok) return parsed.response;
  const rawIds = (parsed.data as { ids?: unknown } | null)?.ids;
  let ids: Set<string> | null = null;
  if (Array.isArray(rawIds)) {
    if (rawIds.length > 5000 || rawIds.some((x) => typeof x !== 'string' || !UUID_RE.test(x))) {
      return NextResponse.json({ ok: false, error: 'Invalid selection.' }, { status: 400 });
    }
    ids = new Set((rawIds as string[]).map((x) => x.toLowerCase()));
  }
  try {
    const { products, variants } = await loadCatalogForIo(getAdminServiceSupabase());
    const rows = ids ? products.filter((p) => ids!.has(p.id.toLowerCase())) : products;
    return new NextResponse(buildExportCsv(rows, variants), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="homex-products-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'no-store',
        'X-Row-Count': String(rows.length),
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not export products.' }, { status: 500 });
  }
}
