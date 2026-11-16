import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { parseJsonBody, sanitizeApiError } from '@/lib/server/httpJson';
import { guardRateLimitedApi } from '@/lib/server/rateLimit';
import { executeTrustedCheckout, type CheckoutLineInput } from '@/lib/server/storeCheckout';
import { revalidateStorefrontCatalog } from '@/lib/server/storefrontCacheInvalidation';

function isCodOnly(method: unknown): method is 'cod' {
  return method === 'cod';
}

export async function POST(request: NextRequest) {
  // Kill switch: ordering stays closed until an operational order channel is verified.
  if (process.env.NEXT_PUBLIC_ORDERING_ENABLED !== 'true') {
    return NextResponse.json({ ok: false, error: 'Ordering is not open yet.' }, { status: 503 });
  }
  const guard = guardRateLimitedApi(request, {
    routeName: 'store/checkout',
    keyPrefix: 'checkout',
    maxPerWindow: 10,
    windowMs: 60 * 60 * 1000,
    message: 'Too many orders from this connection. Try again later.',
  });
  if (!guard.allowed) return guard.response;

  try {
    getAdminServiceSupabase();
  } catch {
    return NextResponse.json({ ok: false, error: 'Service unavailable.' }, { status: 503 });
  }

  const parsed = await parseJsonBody(request, 96 * 1024);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const linesRaw = body.items ?? body.lines;
  if (!Array.isArray(linesRaw) || linesRaw.length === 0) {
    return NextResponse.json({ ok: false, error: 'Invalid cart.' }, { status: 400 });
  }

  const lines = linesRaw.map((row): CheckoutLineInput | null => {
    if (!row || typeof row !== 'object') return null;
    const r = row as Record<string, unknown>;
    const productId = typeof r.productId === 'string' ? r.productId : typeof r.id === 'string' ? r.id : '';
    const variantId = typeof r.variantId === 'string' ? r.variantId.trim() : undefined;
    const quantity = typeof r.quantity === 'number' ? r.quantity : Number(r.quantity);
    if (!productId.trim() || !Number.isFinite(quantity)) return null;
    return { productId: productId.trim(), quantity, variantId };
  }).filter((x): x is CheckoutLineInput => x != null);

  if (lines.length !== linesRaw.length) {
    return NextResponse.json({ ok: false, error: 'Invalid cart lines.' }, { status: 400 });
  }

  const paymentMethod = body.paymentMethod;
  if (!isCodOnly(paymentMethod)) {
    return NextResponse.json({ ok: false, error: 'Unsupported payment method.' }, { status: 400 });
  }

  try {
    const orderId = await executeTrustedCheckout({
      firstName: String(body.firstName ?? ''),
      lastName: String(body.lastName ?? ''),
      phone: String(body.phone ?? ''),
      email: body.email != null ? String(body.email) : undefined,
      address: String(body.address ?? ''),
      city: String(body.city ?? ''),
      governorate: typeof body.governorate === 'string' ? body.governorate : undefined,
      area: body.area != null ? String(body.area) : undefined,
      notes: body.notes != null ? String(body.notes) : undefined,
      paymentMethod,
      idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
      lines,
      expectedSubtotal: typeof body.subtotal === 'number' ? body.subtotal : undefined,
      expectedShipping: typeof body.shippingFee === 'number' ? body.shippingFee : undefined,
      expectedGrandTotal: typeof body.total === 'number' ? body.total : undefined,
    });
    // Stock just changed: refresh cached listings so sold-out products stop showing as available.
    revalidateStorefrontCatalog();
    return NextResponse.json({ ok: true, orderId });
  } catch (e) {
    const code = e instanceof Error ? e.message : '';
    if (code === 'PHONE_INVALID' || code === 'ORDER_DETAILS_INVALID' || code === 'ORDER_ITEMS_INVALID') {
      return NextResponse.json({ ok: false, error: 'Could not place order. Check your details and try again.' }, { status: 400 });
    }
    if (code === 'TOTAL_MISMATCH') {
      return NextResponse.json({ ok: false, error: 'Cart totals are out of date. Refresh and try again.' }, { status: 409 });
    }
    if (code === 'STOCK_UNAVAILABLE') {
      return NextResponse.json(
        { ok: false, code: 'STOCK_UNAVAILABLE', error: 'Some items are no longer available in the requested quantity.' },
        { status: 409 },
      );
    }
    if (code === 'DELIVERY_NOT_CONFIGURED') {
      return NextResponse.json({ ok: false, error: 'Ordering is not open yet.' }, { status: 503 });
    }
    if (code === 'ORDER_PERSIST_FAILED') {
      return NextResponse.json({ ok: false, error: 'Could not save your order. Please try again.' }, { status: 503 });
    }
    return sanitizeApiError('store/checkout', e);
  }
}
