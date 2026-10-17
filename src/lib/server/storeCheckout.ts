/* eslint-disable object-curly-newline */
/**
 * Trusted order creation via service role — re-checks pricing against DB.
 */
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';

const MAX_ITEMS = 80;
const EPSILON = 0.51;

export type CheckoutLineInput = { productId: string; quantity: number };

export type CheckoutCreateInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  area?: string;
  notes?: string;
  paymentMethod: 'cod' | 'online';
  lines: CheckoutLineInput[];
  /** When provided (from client), totals must match server recomputation exactly within EPSILON */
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

/** Recomputes totals; throws on validation / price errors / client total mismatch. */
export async function executeTrustedCheckout(payload: CheckoutCreateInput): Promise<string | null> {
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
  const cityTrim = clampText(payload.city, 80);
  const areaTrim = payload.area ? clampText(payload.area, 120) : '';
  const notesTrim = payload.notes ? clampText(payload.notes, 2000) : '';

  const admin = getAdminServiceSupabase();
  const ids = Array.from(new Set(payload.lines.map((l) => l.productId.trim()).filter(Boolean)));
  if (ids.length === 0) throw new Error('ORDER_ITEMS_INVALID');

  const { data: productRows, error: fetchErr } = await admin
    .from('products')
    .select('id,name_en,name_ar,price,price_egp,image,image_url,is_active,client_approved,needs_price,price_strategy')
    .in('id', ids);

  if (fetchErr || !productRows?.length) {
    throw new Error('ORDER_ITEMS_INVALID');
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of productRows as Record<string, unknown>[]) {
    const id = asString(row, 'id');
    if (id) byId.set(id, row);
  }

  let subtotal = 0;
  const itemPayload: {
    order_id: string;
    product_id: string;
    product_name: string;
    product_name_ar: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    image_url: string | null;
  }[] = [];

  for (const line of payload.lines) {
    const pid = line.productId.trim();
    const qty = Math.floor(Number(line.quantity));
    if (!pid || !Number.isFinite(qty) || qty < 1 || qty > 99) {
      throw new Error('ORDER_ITEMS_INVALID');
    }
    const row = byId.get(pid);
    if (!row) throw new Error('ORDER_ITEMS_INVALID');
    const active = row.is_active !== false;
    const approved = row.client_approved === true;
    if (!active || !approved) throw new Error('ORDER_ITEMS_INVALID');
    const needsPrice =
      row.needs_price === true
      || String(row.price_strategy ?? '').trim().toLowerCase() === 'contact'
      || String(row.price_strategy ?? '').trim().toLowerCase() === 'inquiry';
    if (needsPrice) throw new Error('ORDER_ITEMS_INVALID');
    const priceNum = Number(row.price ?? row.price_egp ?? 0);
    if (!Number.isFinite(priceNum) || priceNum <= 0) throw new Error('ORDER_ITEMS_INVALID');
    subtotal += priceNum * qty;
    const nm = clampText(asString(row, 'name_en', 'name'), 400);
    const nmar = clampText(asString(row, 'name_ar', 'name_ar', 'name_en', 'name'), 400);
    const imgRaw = asString(row, 'image_url', 'image');
    itemPayload.push({
      order_id: '',
      product_id: pid,
      product_name: nm || 'Product',
      product_name_ar: nmar || nm || 'Product',
      quantity: qty,
      unit_price: priceNum,
      line_total: priceNum * qty,
      image_url: imgRaw ? clampText(imgRaw, 2000) : null,
    });
  }

  const shippingFee = subtotal >= 500 ? 0 : 50;
  const total = subtotal + shippingFee;

  assertTotalsMatchClient(subtotal, shippingFee, total, payload.expectedSubtotal, payload.expectedShipping, payload.expectedGrandTotal);

  const orderPayload = {
    customer_name: customerName,
    first_name: firstName,
    last_name: lastName,
    phone: phoneDigits,
    email: emailTrim || null,
    address: addressTrim,
    city: cityTrim,
    area: areaTrim || null,
    notes: notesTrim || null,
    payment_method: payload.paymentMethod,
    subtotal,
    shipping_fee: shippingFee,
    total,
    status: 'pending',
    item_count: itemPayload.reduce((sum, row) => sum + row.quantity, 0),
  };

  const { data: orderRow, error: orderError } = await admin
    .from('orders')
    .insert(orderPayload)
    .select('id')
    .maybeSingle();

  if (orderError || !orderRow) {
    throw new Error('ORDER_PERSIST_FAILED');
  }

  const orderId = asString(orderRow as Record<string, unknown>, 'id');
  if (!orderId) return null;

  if (itemPayload.length > 0) {
    for (const row of itemPayload) row.order_id = orderId;
    const { error: itemsError } = await admin.from('order_items').insert(itemPayload);
    if (itemsError) {
      throw new Error('ORDER_PERSIST_FAILED');
    }
  }

  return orderId;
}

function assertTotalsMatchClient(
  subtotal: number,
  shippingFee: number,
  grandTotal: number,
  clientSubtotal?: number,
  clientShipping?: number,
  clientTotal?: number,
) {
  if (clientSubtotal == null || clientShipping == null || clientTotal == null) return;
  if (
    Math.abs(clientSubtotal - subtotal) > EPSILON
    || Math.abs(clientShipping - shippingFee) > EPSILON
    || Math.abs(clientTotal - grandTotal) > EPSILON
  ) {
    throw new Error('TOTAL_MISMATCH');
  }
}
