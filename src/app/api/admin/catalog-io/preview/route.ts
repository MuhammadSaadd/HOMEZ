import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { parseJsonBody } from '@/lib/server/httpJson';
import { loadCatalogForIo, planFingerprint, planFor, readCsvBody } from '@/lib/server/catalogIo';

export const dynamic = 'force-dynamic';
const BODY_MAX = 3 * 1024 * 1024;

/** Owner-only (middleware): validate a CSV and describe what an import would change. Writes nothing. */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const parsed = await parseJsonBody(request, BODY_MAX);
  if (!parsed.ok) return parsed.response;
  const body = readCsvBody(parsed.data);
  if ('error' in body) return NextResponse.json({ ok: false, error: body.error }, { status: 400 });
  try {
    const catalog = await loadCatalogForIo(getAdminServiceSupabase());
    const plan = planFor(body.csv, catalog);
    return NextResponse.json({
      ok: true,
      filename: body.filename,
      headerErrors: plan.headerErrors,
      ignoredColumns: plan.ignoredColumns,
      summary: plan.summary,
      rows: plan.rows,
      fingerprint: plan.headerErrors.length || plan.summary.error ? null : planFingerprint(plan, catalog.products, catalog.variants),
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not read the catalogue.' }, { status: 500 });
  }
}
