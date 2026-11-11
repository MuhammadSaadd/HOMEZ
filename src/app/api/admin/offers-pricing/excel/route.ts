import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { rejectAdminMutationIfInvalid } from '@/lib/server/adminMutationGuard';
import { planEdits } from '@/lib/offersPricing';
import { loadPricingRows } from '@/lib/server/offersPricingStore';
import { MAX_UPLOAD_BYTES, ParseError, buildPricingWorkbook, parsePricingWorkbook } from '@/lib/server/offersPricingExcel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function ownerOnly(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  if (request.headers.get('x-hx-staff-role') !== 'owner') return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  return null;
}

/** Download: real .xlsx of all products with editable (yellow) and read-only (grey) columns. */
export async function GET(request: NextRequest) {
  const deny = ownerOnly(request);
  if (deny) return deny;
  const buf = await buildPricingWorkbook(await loadPricingRows(getAdminServiceSupabase()));
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="homeX-prices-offers-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

/** Upload → parse → validate against live data → preview. Nothing is written here; apply goes through /api/admin/offers-pricing. */
export async function POST(request: NextRequest) {
  const forbid = rejectAdminMutationIfInvalid(request);
  if (forbid) return forbid;
  const deny = ownerOnly(request);
  if (deny) return deny;
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES) return NextResponse.json({ ok: false, error: 'File too large (max 3 MB).' }, { status: 413 });
  const buf = Buffer.from(await request.arrayBuffer());
  if (!buf.length || buf.length > MAX_UPLOAD_BYTES) return NextResponse.json({ ok: false, error: 'Upload an .xlsx file up to 3 MB.' }, { status: 400 });
  try {
    const { edits, rowErrors } = await parsePricingWorkbook(buf);
    const plan = planEdits(await loadPricingRows(getAdminServiceSupabase()), edits);
    const changed = plan.filter((p) => p.changes.length || p.errors.length);
    return NextResponse.json({
      ok: true, rows_read: edits.length + rowErrors.length, unchanged: plan.length - changed.length, plan: changed, row_errors: rowErrors,
      edits: edits.filter((e) => changed.some((p) => p.id === e.id && p.row === e.row)),
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof ParseError ? e.message : 'Could not read the workbook.' }, { status: 400 });
  }
}
