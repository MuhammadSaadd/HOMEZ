/* eslint-disable object-curly-newline */
/**
 * Trusted order creation via service role — re-checks pricing against DB.
 */
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';

const MAX_ITEMS = 80;
const EPSILON = 0.51;

export type CheckoutLineInput = { productId: string; quantity: number; variantId?: string };

export type CheckoutCreateInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  area?: string;
  notes?: string;
  paymentMethod: 'cod';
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
  if (!firstName || !lastName || !addressTrim || !cityTrim) {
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

  const admin = getAdminServiceSupabase();
  const ids = Array.from(new Set(lines.map((line) => line.productId)));
  if (ids.length === 0) throw new Error('ORDER_ITEMS_INVALID');

  const { data: productRows, error: fetchErr } = await admin
    .from('products')
    .select('id,name_en,name_ar,price,price_egp,image,image_url,is_active,client_approved,needs_price,price_strategy,stock,stock_count,in_stock')
    .in('id', ids);

  if (fetchErr || !productRows?.length) {
    throw new Error('ORDER_ITEMS_INVALID');
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of productRows as Record<string, unknown>[]) {
    const id = asString(row, 'id');
    if (id) byId.set(id, row);
  }

  const requestedVariantIds = Array.from(new Set(
    lines.map((line) => line.variantId).filter((id): id is string => Boolean(id)),
  ));
  const variantsById = new Map<string, Record<string, unknown>>();
  if (requestedVariantIds.length > 0) {
    const { data: variantRows, error: variantsError } = await admin
      .from('product_variants')
      .select('id,product_id,variant_name,color,size,capacity,price,stock,is_active')
      .in('id', requestedVariantIds);
    if (variantsError || !variantRows || variantRows.length !== requestedVariantIds.length) {
      throw new Error('ORDER_ITEMS_INVALID');
    }
    for (const row of variantRows as Record<string, unknown>[]) {
      const id = asString(row, 'id');
      if (id) variantsById.set(id, row);
    }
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

  for (const line of lines) {
    const pid = line.productId;
    const qty = line.quantity;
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
    const variantId = line.variantId ?? '';
    const variant = variantId ? variantsById.get(variantId) : null;
    if (variantId && (!variant || asString(variant, 'product_id') !== pid || variant.is_active === false)) {
      throw new Error('ORDER_ITEMS_INVALID');
    }
    if (variant) {
      const variantStock = Number(variant.stock);
      if (Number.isFinite(variantStock) && variantStock < qty) throw new Error('STOCK_UNAVAILABLE');
    } else {
      if (row.in_stock === false) throw new Error('STOCK_UNAVAILABLE');
      const rawAvailable = row.stock_count ?? row.stock;
      if (rawAvailable !== null && rawAvailable !== undefined && String(rawAvailable).trim() !== '') {
        const available = Number(rawAvailable);
        if (Number.isFinite(available) && available < qty) throw new Error('STOCK_UNAVAILABLE');
      }
    }

    const variantPrice = variant ? Number(variant.price) : Number.NaN;
    const priceNum = Number.isFinite(variantPrice) && variantPrice > 0
      ? variantPrice
      : Number(row.price ?? row.price_egp ?? 0);
    if (!Number.isFinite(priceNum) || priceNum <= 0) throw new Error('ORDER_ITEMS_INVALID');
    subtotal += priceNum * qty;
    const nm = clampText(asString(row, 'name_en', 'name'), 400);
    const nmar = clampText(asString(row, 'name_ar', 'name_ar', 'name_en', 'name'), 400);
    const variantLabel = variant
      ? clampText(asString(variant, 'variant_name') || [
        asString(variant, 'color'),
        asString(variant, 'size'),
        asString(variant, 'capacity'),
      ].filter(Boolean).join(' / '), 160)
      : '';
    const imgRaw = asString(row, 'image_url', 'image');
    itemPayload.push({
      order_id: '',
      product_id: pid,
      product_name: variantLabel ? `${nm || 'Product'} - ${variantLabel}` : (nm || 'Product'),
      product_name_ar: variantLabel ? `${nmar || nm || 'Product'} - ${variantLabel}` : (nmar || nm || 'Product'),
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
