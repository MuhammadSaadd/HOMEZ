import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';

const BATCH = 1000;

/** Distinct category / brand labels for admin filters (slim column scan, no full-row payload). */
export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    getAdminServiceSupabase();
  } catch (e) {
    console.error('[imzone-admin] catalog/facets:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const admin = getAdminServiceSupabase();
  const categories = new Set<string>();
  const brands = new Set<string>();

  for (let from = 0; from < 120_000; from += BATCH) {
    const to = from + BATCH - 1;
    const { data, error } = await admin.from('products').select('category, brand').range(from, to);
    if (error) {
      console.error('[imzone-admin] catalog/facets query:', error.message);
      return NextResponse.json({ ok: false, error: 'Could not load facets.' }, { status: 400 });
    }
    const rows = (data ?? []) as { category?: string | null; brand?: string | null }[];
    if (rows.length === 0) break;
    for (const row of rows) {
      const c = (row.category ?? '').trim();
      if (c) categories.add(c);
      const b = (row.brand ?? '').trim();
      if (b) brands.add(b);
    }
    if (rows.length < BATCH) break;
  }

  return NextResponse.json({
    ok: true,
    categories: Array.from(categories).sort((a, b) => a.localeCompare(b)),
    brands: Array.from(brands).sort((a, b) => a.localeCompare(b)),
  });
}
