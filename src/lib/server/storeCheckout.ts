/* eslint-disable object-curly-newline */
/**
 * Trusted order creation via service role. All pricing, stock and persistence run inside the
 * `create_order_atomic` database function (supabase/migrations); this module only validates input.
 */
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { resolveDelivery } from '@/lib/deliveryZones';
import { UUID_RE } from '@/lib/adminSessionTokenShared';

const MAX_ITEMS = 80;
const KNOWN_DB_CODES = new Set([
  'ORDER_ITEMS_INVALID',
  'STOCK_UNAVAILABLE',
  'DELIVERY_NOT_CONFIGURED',
  'TOTAL_MISMATCH',
  'IDEMPOTENCY_CONFLICT',
  'PAYMENT_UNSUPPORTED',
]);

export type CheckoutLineInput = { productId: string; quantity: number; variantId?: string };

export type CheckoutCreateInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  /** Governorate key from `deliveryZones` (empty from older checkout pages). */
  governorate?: string;
  area?: string;
  notes?: string;
  paymentMethod: 'cod' | 'card';
  /** Required for card: gateway environment resolved by the server (never from the browser). */
  paymentEnvironment?: 'test' | 'live';
  /** Client-generated per-attempt key; the database makes repeated requests return the same order. */
  idempotencyKey: string;
  lines: CheckoutLineInput[];
  /** Display totals from the client; the database rejects the order if its own total differs. */
  expectedSubtotal?: number;
  expectedShipping?: number;
  expectedGrandTotal?: number;
};

function asString(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export type CheckoutResult = {
  orderId: string;
  reference: string | null;
  totalPiastres: number;
  replayed: boolean;
  paymentMethod: 'cod' | 'card';
  isTest: boolean;
  paymentStatus: string | null;
};

/** Recomputes totals; throws on validation / price errors / client total mismatch. */
export async function executeTrustedCheckout(payload: CheckoutCreateInput): Promise<string | null> {
  return (await executeTrustedCheckoutDetailed(payload)).orderId;
}

export async function executeTrustedCheckoutDetailed(payload: CheckoutCreateInput): Promise<CheckoutResult> {
  if (payload.paymentMethod === 'card' && payload.paymentEnvironment !== 'test' && payload.paymentEnvironment !== 'live') {
    throw new Error('ORDER_ITEMS_INVALID');
  }
  if (!payload.lines.length || payload.lines.length > MAX_ITEMS) {
    throw new Error('ORDER_ITEMS_INVALID');
  }

  const firstName = clampText(payload.firstName, 80);
  const lastName = clampText(payload.lastName, 80);
  const phoneDigits = normalizePhoneDigits(payload.phone);
  if (!isValidEgyptianPhoneLoose(phoneDigits)) {
    throw new Error('PHONE_INVALID');
  }

  const customerName = clampText(`${firstName} ${lastName}`.trim(), 160);
  const emailTrim = clampText(payload.email ?? '', 120);
  const addressTrim = clampText(payload.address, 750);
  // Only destinations listed in deliveryZones can be ordered to; the zone sets the shipping fee.
  const delivery = resolveDelivery(payload.governorate ?? '', clampText(payload.city, 80));
  const cityTrim = delivery?.city ?? '';
  const areaTrim = payload.area ? clampText(payload.area, 120) : '';
  const notesTrim = payload.notes ? clampText(payload.notes, 2000) : '';
  if (!firstName || !lastName || !addressTrim || !delivery || !cityTrim) {
    throw new Error('ORDER_DETAILS_INVALID');
  }

  const normalizedLines = new Map<string, CheckoutLineInput>();
  for (const line of payload.lines) {
    const productId = line.productId.trim();
    const variantId = line.variantId?.trim() || undefined;
    const quantity = Math.floor(Number(line.quantity));
    if (
      !productId
      || productId.length > 200
      || (variantId && variantId.length > 200)
      || !Number.isFinite(quantity)
      || quantity < 1
      || quantity > 99
    ) {
      throw new Error('ORDER_ITEMS_INVALID');
    }
    const key = `${productId}::${variantId ?? ''}`;
    const combinedQuantity = (normalizedLines.get(key)?.quantity ?? 0) + quantity;
    if (combinedQuantity > 99) throw new Error('ORDER_ITEMS_INVALID');
    normalizedLines.set(key, { productId, variantId, quantity: combinedQuantity });
  }
  const lines = Array.from(normalizedLines.values());

  const idempotencyKey = payload.idempotencyKey?.trim() ?? '';
  if (idempotencyKey.length < 16 || idempotencyKey.length > 128) throw new Error('ORDER_ITEMS_INVALID');

  const admin = getAdminServiceSupabase();

  // A product sold in colors must be ordered as one color: a line without a color would take stock from the
  // product total (the sum of its colors) instead of from a color.
  const plainProductIds = Array.from(new Set(lines.filter((l) => !l.variantId).map((l) => l.productId)))
    .filter((id) => UUID_RE.test(id)); // anything else is rejected by create_order_atomic
  if (plainProductIds.length) {
    const { data: colored, error: coloredError } = await admin
      .from('product_variants').select('product_id').in('product_id', plainProductIds).eq('is_active', true).limit(1);
    if (coloredError) throw new Error('ORDER_PERSIST_FAILED');
    if (colored?.length) throw new Error('ORDER_ITEMS_INVALID');
  }

  const expectedTotalPiastres = typeof payload.expectedGrandTotal === 'number' && Number.isFinite(payload.expectedGrandTotal)
    ? Math.round(payload.expectedGrandTotal * 100)
    : undefined;

  // Pricing, stock, shipping, order + immutable lines and idempotency are one database transaction.
  const { data, error } = await admin.rpc('create_order_atomic', {
    p: {
      idempotency_key: idempotencyKey,
      payment_method: payload.paymentMethod,
      ...(payload.paymentMethod === 'card' ? { payment_environment: payload.paymentEnvironment } : {}),
      expected_total_piastres: expectedTotalPiastres,
      shipping_piastres: delivery.feeEgp * 100,
      customer: {
        first_name: firstName,
        last_name: lastName,
        phone: phoneDigits,
        email: emailTrim || null,
        address: addressTrim,
        city: cityTrim,
        area: areaTrim || null,
        notes: notesTrim || null,
      },
      lines: lines.map((line) => ({
        product_id: line.productId,
        variant_id: line.variantId ?? null,
        quantity: line.quantity,
      })),
    },
  });
  if (error) {
    const code = String(error.message ?? '').trim();
    if (KNOWN_DB_CODES.has(code)) throw new Error(code === 'PAYMENT_UNSUPPORTED' || code === 'IDEMPOTENCY_CONFLICT' ? 'ORDER_ITEMS_INVALID' : code);
    throw new Error('ORDER_PERSIST_FAILED');
  }
  const row = (data ?? {}) as Record<string, unknown>;
  const orderId = row.order_id;
  if (typeof orderId !== 'string' || !orderId) throw new Error('ORDER_PERSIST_FAILED');
  const method = row.payment_method === 'card' ? 'card' : 'cod';
  // A replayed key must not switch payment method (e.g. a COD order answered as a card checkout).
  if (method !== payload.paymentMethod) throw new Error('ORDER_ITEMS_INVALID');
  return {
    orderId,
    reference: typeof row.reference === 'string' ? row.reference : null,
    totalPiastres: Number(row.total_piastres) || 0,
    replayed: row.replayed === true,
    paymentMethod: method,
    isTest: row.is_test === true,
    paymentStatus: typeof row.payment_status === 'string' ? row.payment_status : null,
  };
}
