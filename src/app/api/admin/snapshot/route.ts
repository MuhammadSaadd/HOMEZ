import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isAdminRequestAuthorized } from '@/lib/server/adminGuard';
import { getAdminServiceSupabase } from '@/lib/server/adminSupabase';
import {
  CATEGORY_ADMIN,
  CONTACT_ADMIN,
  ORDER_ADMIN_SAFE,
  ORDER_ITEM_ADMIN,
  REVIEW_ADMIN,
  homepageSectionSelectForAdmin,
} from '@/lib/server/adminSnapshotSelect';

const MAX_ORDERS = 100;
/** Bounded to recent-order scope (paired with MAX_ORDERS); avoids huge payloads. */
const MAX_ORDER_ITEMS = 2500;
const MAX_REVIEWS = 100;
const MAX_CONTACT = 100;
const MAX_SECTIONS = 120;

export async function GET(request: NextRequest) {
  if (!isAdminRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    getAdminServiceSupabase();
  } catch (e) {
    console.error('[imzone-admin] snapshot: Supabase admin client unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'Server configuration error.' }, { status: 500 });
  }

  const admin = getAdminServiceSupabase();

  /** Optional first page of products for quick metrics (full catalog via /api/admin/catalog/products). */
  let page = Number(request.nextUrl.searchParams.get('pageProducts') ?? '1');
  let pageSize = Number(request.nextUrl.searchParams.get('productPageSize') ?? '30');
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = 30;
  pageSize = Math.min(30, Math.floor(pageSize));

  // Use '*' — see catalog/products/route.ts comment for rationale.
  const productSelect = '*';
  let previewProducts: Record<string, unknown>[] = [];
  let productsCount = 0;

  const countRes = await admin.from('products').select('id', { count: 'exact', head: true });
  if (!countRes.error && typeof countRes.count === 'number') {
    productsCount = countRes.count;
  }

  if (page >= 1 && pageSize > 0) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await admin.from('products').select(productSelect).order('id').range(from, to);
    if (!error) previewProducts = ((data ?? []) as unknown) as Record<string, unknown>[];
  }

  const categoriesRes = await admin.from('categories').select(CATEGORY_ADMIN).order('name');

  const ordersRes = await admin
    .from('orders')
    .select(ORDER_ADMIN_SAFE)
    .order('created_at', { ascending: false })
    .limit(MAX_ORDERS);

  const orderRows = ordersRes.error
    ? []
    : (((ordersRes.data ?? []) as unknown) as Record<string, unknown>[]);
  const orderIds = orderRows.map((o) => String(o.id ?? '')).filter(Boolean);

  let orderItems: Record<string, unknown>[] = [];
  if (orderIds.length > 0) {
    const chunks: string[][] = [];
    for (let i = 0; i < orderIds.length; i += 120) chunks.push(orderIds.slice(i, i + 120));
    for (const chunk of chunks) {
      const itemRes = await admin.from('order_items').select(ORDER_ITEM_ADMIN).in('order_id', chunk);
      if (!itemRes.error && itemRes.data?.length) {
        orderItems.push(...(((itemRes.data ?? []) as unknown) as Record<string, unknown>[]));
        if (orderItems.length >= MAX_ORDER_ITEMS) break;
      }
    }
    orderItems = orderItems.slice(0, MAX_ORDER_ITEMS);
  }

  const homepageSelect = homepageSectionSelectForAdmin();

  const [
    reviewsRes,
    homepageSectionsRes,
    contactsRes,
  ] = await Promise.all([
    admin.from('product_reviews').select(REVIEW_ADMIN).order('created_at', { ascending: false }).limit(MAX_REVIEWS),
    admin.from('homepage_sections').select(homepageSelect).order('sort_order', { ascending: true }).limit(MAX_SECTIONS),
    admin.from('contact_messages').select(CONTACT_ADMIN).order('created_at', { ascending: false }).limit(MAX_CONTACT),
  ]);

  return NextResponse.json({
    ok: true,
    products_count: productsCount,
    products: previewProducts,
    categories: categoriesRes.error ? [] : (((categoriesRes.data ?? []) as unknown) as Record<string, unknown>[]),
    orders: orderRows,
    order_items: orderItems,
    product_reviews: reviewsRes.error ? [] : (((reviewsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    homepage_sections: homepageSectionsRes.error
      ? []
      : (((homepageSectionsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    contact_messages: contactsRes.error ? [] : (((contactsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    partial_errors: {
      categories: categoriesRes.error ? 'unavailable' : null,
      orders: ordersRes.error ? 'unavailable' : null,
      homepage_sections: homepageSectionsRes.error ? 'unavailable' : null,
      contact_messages: contactsRes.error ? 'unavailable' : null,
    },
  });
}
