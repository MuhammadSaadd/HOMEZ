import { NextResponse, after } from 'next/server';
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
import { reconcileStaleCardOrders } from '@/lib/server/geidea';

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

  // Start independent dashboard reads together. During an outage this prevents each
  // Supabase retry window from being paid serially.
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const homepageSelect = homepageSectionSelectForAdmin();
  const [countRes, previewRes, categoriesRes, ordersRes, reviewsRes, homepageSectionsRes, contactsRes, publishedRes, holdRes, needsPriceRes] = await Promise.all([
    // Global catalogue totals (never the paginated preview): all non-deleted product records.
    admin.from('products').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    // Use '*' - see catalog/products/route.ts for the legacy-schema rationale.
    admin.from('products').select('*').is('deleted_at', null).order('id').range(from, to),
    admin.from('categories').select(CATEGORY_ADMIN).order('name'),
    admin.from('orders').select(ORDER_ADMIN_SAFE).order('created_at', { ascending: false }).limit(MAX_ORDERS),
    admin.from('product_reviews').select(REVIEW_ADMIN).order('created_at', { ascending: false }).limit(MAX_REVIEWS),
    admin.from('homepage_sections').select(homepageSelect).order('sort_order', { ascending: true }).limit(MAX_SECTIONS),
    admin.from('contact_messages').select(CONTACT_ADMIN).order('created_at', { ascending: false }).limit(MAX_CONTACT),
    // Published = the same rule the storefront uses (active + client approved).
    admin.from('products').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('is_active', true).eq('client_approved', true),
    // Approved but switched off (e.g. supplier verification hold).
    admin.from('products').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('is_active', false).eq('client_approved', true),
    // Unpublished drafts still waiting for an owner selling price.
    admin.from('products').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('is_active', false).or('price.is.null,price.lte.0'),
  ]);

  const productsCount = !countRes.error && typeof countRes.count === 'number' ? countRes.count : 0;
  const previewProducts = previewRes.error
    ? []
    : (((previewRes.data ?? []) as unknown) as Record<string, unknown>[]);
  const orderRows = ordersRes.error
    ? []
    : (((ordersRes.data ?? []) as unknown) as Record<string, unknown>[]);
  const orderIds = orderRows.map((o) => String(o.id ?? '')).filter(Boolean);
  // Card orders still awaiting payment: verify with Geidea / release stale reservations after responding.
  if (orderRows.some((o) => o.payment_status === 'awaiting_payment' && Date.now() - Date.parse(String(o.created_at)) > 2 * 60_000)) {
    after(() => reconcileStaleCardOrders(5).then(() => undefined, () => undefined));
  }

  let orderItems: Record<string, unknown>[] = [];
  let orderItemsError: string | null = null;
  if (orderIds.length > 0) {
    const chunks: string[][] = [];
    for (let i = 0; i < orderIds.length; i += 120) chunks.push(orderIds.slice(i, i + 120));
    for (const chunk of chunks) {
      const itemRes = await admin.from('order_items').select(ORDER_ITEM_ADMIN).in('order_id', chunk);
      if (itemRes.error) {
        orderItemsError = 'unavailable';
        break;
      }
      if (itemRes.data?.length) {
        orderItems.push(...(((itemRes.data ?? []) as unknown) as Record<string, unknown>[]));
        if (orderItems.length >= MAX_ORDER_ITEMS) break;
      }
    }
    orderItems = orderItems.slice(0, MAX_ORDER_ITEMS);
  }

  const partialErrors = {
    products: countRes.error || previewRes.error ? 'unavailable' : null,
    categories: categoriesRes.error ? 'unavailable' : null,
    orders: ordersRes.error ? 'unavailable' : null,
    order_items: orderItemsError,
    product_reviews: reviewsRes.error ? 'unavailable' : null,
    homepage_sections: homepageSectionsRes.error ? 'unavailable' : null,
    contact_messages: contactsRes.error ? 'unavailable' : null,
  };

  // Core dashboard failures are not successful empty states. Optional panels may still
  // return partial data with a warning so one missing ancillary table does not block admin.
  if (partialErrors.products || partialErrors.categories || partialErrors.orders || partialErrors.order_items) {
    return NextResponse.json(
      { ok: false, error: 'Admin data unavailable.', partial_errors: partialErrors },
      { status: 503 },
    );
  }

  return NextResponse.json({
    ok: true,
    products_count: productsCount,
    product_stats: publishedRes.error ? null : {
      total: productsCount,
      published: publishedRes.count ?? 0,
      drafts: Math.max(0, productsCount - (publishedRes.count ?? 0)),
      on_hold: holdRes.error ? null : (holdRes.count ?? 0),
      drafts_needing_price: needsPriceRes.error ? null : (needsPriceRes.count ?? 0),
    },
    products: previewProducts,
    categories: (((categoriesRes.data ?? []) as unknown) as Record<string, unknown>[]),
    orders: orderRows,
    order_items: orderItems,
    product_reviews: reviewsRes.error ? [] : (((reviewsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    homepage_sections: homepageSectionsRes.error
      ? []
      : (((homepageSectionsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    contact_messages: contactsRes.error ? [] : (((contactsRes.data ?? []) as unknown) as Record<string, unknown>[]),
    partial_errors: partialErrors,
  });
}
