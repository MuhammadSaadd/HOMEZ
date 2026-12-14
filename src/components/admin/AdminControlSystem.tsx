'use client';

/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Archive, ArchiveRestore, Bell, Boxes, CheckCircle, Clock, ExternalLink, Eye, EyeOff, LayoutDashboard, LogOut, Menu, Package, Pencil, Plus, Search, Settings, ShoppingCart, Star, Tag, Trash2, TrendingUp, Upload, Users, X } from 'lucide-react';
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Category, Product } from '@/types';
import ProductVisual from '@/components/ui/ProductVisual';
import HomexLogo from '@/components/brand/HomexLogo';
import SafeImage from '@/components/ui/SafeImage';
import { adminApiJson, adminFetch } from '@/lib/adminApiClient';
import { adminLoginPublicPath, getPublicAdminBasePath } from '@/lib/adminBasePath';
import CatalogImportSection from '@/components/admin/CatalogImportSection';
import CatalogQualitySection from '@/components/admin/CatalogQualitySection';
import AdminBundlesPanel from '@/components/admin/AdminBundlesPanel';
import dynamic from 'next/dynamic';

import { normalizeCategory, normalizeProduct } from '@/lib/storefront';
import { formatPrice } from '@/lib/format';
import { safeHref } from '@/lib/urlSafety';
import { downloadCSV } from '@/lib/csv';
import CatalogCsvPanel from '@/components/admin/CatalogCsvPanel';
import LowStockWidget from '@/components/admin/LowStockWidget';
import InstallAdminApp from '@/components/admin/InstallAdminApp';
import HomepageBannersPanel from '@/components/admin/HomepageBannersPanel';
import HomepageSettingsPanel from '@/components/admin/HomepageSettingsPanel';
import OffersPricingPanel from '@/components/admin/OffersPricingPanel';
import ProductGalleryManager from '@/components/admin/ProductGalleryManager';
import CategoriesPanel from '@/components/admin/CategoriesPanel';
import DashboardOverview, { type ProductStats } from '@/components/admin/DashboardOverview';
import { AdminNotificationBell, buildAdminAlerts, type AdminAlert } from '@/components/admin/AdminNotifications';
import { normalizeHomepageSections, sortHomepageSections } from '@/lib/homepageSections';
import { ADMIN_CATEGORY_PARENT_OPTIONS, adminChildOptionsForParent } from '@/lib/catalog/retailBrowsing';

const SHOW_DEV_CLEANUP = process.env.NEXT_PUBLIC_SHOW_DEV_CLEANUP === 'true';
const SHOW_DEV_IMPORT_META = process.env.NEXT_PUBLIC_SHOW_DEV_IMPORT_META === 'true';
const SHOW_DEV_ACTION_CENTER = process.env.NEXT_PUBLIC_SHOW_DEV_ACTION_CENTER === 'true';
const SHOW_DEV_UPLOAD_TOOLS = process.env.NEXT_PUBLIC_SHOW_DEV_UPLOAD_TOOLS === 'true';
const SHOW_DEV_APPROVAL_TOOLS = process.env.NEXT_PUBLIC_SHOW_DEV_APPROVAL_TOOLS === 'true';
const SHOW_DEV_CATEGORY_CREATE = process.env.NEXT_PUBLIC_SHOW_DEV_CATEGORY_CREATE === 'true';
/** Settings is a preview-only screen (nothing saves). Hidden in production until real settings exist. */
const SHOW_ADMIN_SETTINGS_PREVIEW = process.env.NEXT_PUBLIC_SHOW_ADMIN_SETTINGS_PREVIEW === 'true';
/** Hero slides and non-banner section types are no longer read by the storefront; kept behind a flag, not deleted. */
const SHOW_LEGACY_HOMEPAGE_CONTROLS = process.env.NEXT_PUBLIC_SHOW_LEGACY_HOMEPAGE_CONTROLS === 'true';
const ADMIN_PRODUCTS_PREVIEW_LIMIT = 15;

type AdminCatalogStatusFilter =
  | 'all'
  | 'public_live'
  | 'needs_approval'
  | 'missing_image'
  | 'missing_price'
  | 'archived_hidden';

type Section = 'Dashboard' | 'Orders' | 'Products' | 'Import' | 'Categories' | 'Bundles' | 'Inventory' | 'Customers' | 'Contacts' | 'Offers' | 'Static Price Comparisons' | 'Reviews' | 'Homepage' | 'Settings';

/** Dev-only and preview-only sections fall back to the dashboard when their flag is off. */
function allowedSection(section: Section): Section {
  if (section === 'Import' && !SHOW_DEV_IMPORT_META) return 'Dashboard';
  if (section === 'Settings' && !SHOW_ADMIN_SETTINGS_PREVIEW) return 'Dashboard';
  return section;
}
type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

const ORDER_STATUS_I18N: Record<OrderStatus, { en: string; ar: string }> = {
  pending:   { en: 'Pending',   ar: 'قيد الانتظار' },
  confirmed: { en: 'Confirmed', ar: 'مؤكد' },
  shipped:   { en: 'Shipped',   ar: 'تم الشحن' },
  delivered: { en: 'Delivered', ar: 'تم التوصيل' },
  cancelled: { en: 'Cancelled', ar: 'ملغي' },
};

interface AdminOrderItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface AdminOrder {
  id: string;
  name: string;
  email: string;
  phone: string;
  phone2: string;
  city: string;
  area: string;
  address: string;
  notes: string;
  product: string;
  items: AdminOrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod: string;
  status: OrderStatus;
  createdAt: string;
  /** Soft-archived (hidden from active lists); records are untouched. */
  archivedAt: string;
  reference: string;
  /** Sandbox order: never fulfilled, never counted as revenue. */
  isTest: boolean;
  /** Card only: awaiting_payment | paid | failed | expired | cancelled | needs_review (null for COD). */
  paymentStatus: string;
  paymentEnvironment: string;
  paymentReference: string;
  gatewayOrderId: string;
  paidAt: string;
}

interface AdminCustomerProfile {
  groupKey: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
  cancelledCount: number;
  deliveredCount: number;
}

interface AdminContactMessage {
  id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

interface AdminSearchResult {
  id: string;
  title: string;
  subtitle: string;
  section: Section;
  group: 'Products' | 'Orders' | 'Contacts' | 'Categories';
}

type Row = Record<string, unknown>;

const HIGH_VALUE_THRESHOLD_EGP = 5000;
const LOW_STOCK_OPS_THRESHOLD = 2;
const DEAD_STOCK_MIN_ON_HAND = 10;
const DEAD_STOCK_MAX_UNITS_SOLD = 1;

type OrderIntelFlagKey = 'highValue' | 'risky' | 'repeat' | 'codPending';

/** Counts toward sales/revenue: not cancelled, not TEST, and card orders only once the payment is verified. */
function countsAsSale(o: AdminOrder): boolean {
  if (o.status === 'cancelled' || o.isTest) return false;
  return o.paymentMethod !== 'card' || o.paymentStatus === 'paid';
}

const PAYMENT_STATUS_LABEL: Record<string, { en: string; ar: string; className: string }> = {
  awaiting_payment: { en: 'Awaiting payment', ar: 'بانتظار الدفع', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  paid: { en: 'Paid', ar: 'مدفوع', className: 'border-green-200 bg-green-50 text-green-800' },
  failed: { en: 'Payment failed', ar: 'فشل الدفع', className: 'border-red-200 bg-red-50 text-red-700' },
  expired: { en: 'Payment expired', ar: 'انتهت مهلة الدفع', className: 'border-gray-200 bg-gray-50 text-gray-600' },
  cancelled: { en: 'Payment cancelled', ar: 'أُلغي الدفع', className: 'border-gray-200 bg-gray-50 text-gray-600' },
  needs_review: { en: 'Paid - needs review', ar: 'مدفوع - يحتاج مراجعة', className: 'border-purple-200 bg-purple-50 text-purple-800' },
};

function PaymentBadges({ order, ar }: { order: AdminOrder; ar: boolean }) {
  const card = order.paymentMethod === 'card';
  const st = card ? PAYMENT_STATUS_LABEL[order.paymentStatus] : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="inline-flex rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-black text-gray-700">
        {card ? (ar ? 'بطاقة' : 'Card') : 'COD'}
      </span>
      {st && (
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-black ${st.className}`}>{ar ? st.ar : st.en}</span>
      )}
      {order.isTest && (
        <span className="inline-flex rounded-full border-2 border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-900">TEST</span>
      )}
    </span>
  );
}

function normalizeOrderPhone(phone: string | undefined): string {
  return (phone ?? '').replace(/\s/g, '');
}

function deriveOrderFlags(order: AdminOrder, allOrders: AdminOrder[], highValueThreshold = HIGH_VALUE_THRESHOLD_EGP): OrderIntelFlagKey[] {
  const flags: OrderIntelFlagKey[] = [];
  const total = Number(order.total);
  const totalSafe = Number.isFinite(total) ? total : 0;
  if (totalSafe >= highValueThreshold) flags.push('highValue');

  const phoneMissing = !normalizeOrderPhone(order.phone);
  const cityMissing = !(order.city ?? '').trim();
  const nameMissing = !(order.name ?? '').trim();
  if (phoneMissing || cityMissing || totalSafe <= 0 || order.status === 'cancelled' || nameMissing) {
    flags.push('risky');
  }

  const pNorm = normalizeOrderPhone(order.phone);
  const eNorm = (order.email ?? '').trim().toLowerCase();
  let repeat = false;
  if (pNorm) {
    const n = allOrders.filter((o) => normalizeOrderPhone(o.phone) === pNorm).length;
    if (n > 1) repeat = true;
  }
  if (!repeat && eNorm) {
    const n = allOrders.filter((o) => (o.email ?? '').trim().toLowerCase() === eNorm).length;
    if (n > 1) repeat = true;
  }
  if (repeat) flags.push('repeat');

  const pm = (order.paymentMethod ?? '').trim().toLowerCase();
  const isCod = !pm || pm === 'cod';
  if (order.status === 'pending' && isCod) flags.push('codPending');

  return flags;
}

function orderIntelFlagLabel(key: OrderIntelFlagKey, ar: boolean): string {
  const map: Record<OrderIntelFlagKey, { en: string; ar: string }> = {
    highValue: { en: 'High Value', ar: 'طلب عالي القيمة' },
    risky: { en: 'Manual review', ar: 'يحتاج مراجعة' },
    repeat: { en: 'Repeat customer', ar: 'عميل متكرر' },
    codPending: { en: 'COD confirmation', ar: 'تأكيد الدفع عند الاستلام' },
  };
  return ar ? map[key].ar : map[key].en;
}

function deriveCustomerProfiles(orders: AdminOrder[]): AdminCustomerProfile[] {
  type Agg = AdminCustomerProfile;
  const m = new Map<string, Agg>();

  for (const order of orders) {
    const phone = normalizeOrderPhone(order.phone);
    const email = (order.email ?? '').trim().toLowerCase();
    const name = (order.name ?? '').trim();
    const groupKey = phone ? `phone:${phone}` : email ? `email:${email}` : `name:${name.toLowerCase() || 'unknown'}`;

    const cur = m.get(groupKey) ?? {
      groupKey,
      name: name || '—',
      phone: (order.phone ?? '').trim(),
      email: (order.email ?? '').trim(),
      city: (order.city ?? '').trim(),
      ordersCount: 0,
      totalSpent: 0,
      lastOrderAt: '',
      cancelledCount: 0,
      deliveredCount: 0,
    };

    if (!cur.email && order.email?.trim()) cur.email = order.email.trim();
    if (!cur.phone && order.phone?.trim()) cur.phone = order.phone.trim();
    if (!cur.city && order.city?.trim()) cur.city = order.city.trim();
    if (name && (cur.name === '—' || !cur.name.trim())) cur.name = name;

    cur.ordersCount += 1;
    cur.totalSpent += Number(order.total) || 0;
    if (order.status === 'cancelled') cur.cancelledCount += 1;
    if (order.status === 'delivered' || (order.status as string) === 'completed') cur.deliveredCount += 1;

    const ca = order.createdAt ?? '';
    if (!cur.lastOrderAt || (ca && ca.localeCompare(cur.lastOrderAt) > 0)) cur.lastOrderAt = ca;

    m.set(groupKey, cur);
  }

  return Array.from(m.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

interface ProductSalesAgg {
  unitsSold: number;
  revenue: number;
  orderIds: Set<string>;
}

function aggregateOrderItemsByProduct(itemRows: Row[]): Map<string, ProductSalesAgg> {
  const map = new Map<string, ProductSalesAgg>();
  for (const row of itemRows) {
    const pid = asString(row, 'product_id', 'productId');
    if (!pid) continue;
    const oid = asString(row, 'order_id', 'orderId');
    const qtyRaw = asNumber(row, 'quantity');
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
    const line = asNumber(row, 'line_total', 'total');
    const unit = asNumber(row, 'unit_price', 'price');
    const revenue = Number.isFinite(line) && line > 0 ? line : (Number.isFinite(unit) ? unit * qty : 0);
    const prev = map.get(pid) ?? { unitsSold: 0, revenue: 0, orderIds: new Set<string>() };
    prev.unitsSold += qty;
    prev.revenue += revenue;
    if (oid) prev.orderIds.add(oid);
    map.set(pid, prev);
  }
  return map;
}

interface ProductPerfRow {
  productId: string;
  label: string;
  unitsSold: number;
  revenue: number;
  orderCount: number;
}

function deriveBestSellers(products: Product[], agg: Map<string, ProductSalesAgg>, limit = 5): ProductPerfRow[] {
  const rows: ProductPerfRow[] = [];
  agg.forEach((v, productId) => {
    const p = products.find((x) => x.id === productId);
    const label = p ? (p.name_en || p.name) : productId;
    rows.push({ productId, label, unitsSold: v.unitsSold, revenue: v.revenue, orderCount: v.orderIds.size });
  });
  return rows.sort((a, b) => b.unitsSold - a.unitsSold).slice(0, limit);
}

function deriveSlowMovers(products: Product[], agg: Map<string, ProductSalesAgg>, limit = 5): ProductPerfRow[] {
  const rows: ProductPerfRow[] = [];
  for (const p of products) {
    if (p.visible === false) continue;
    const stock = Number(p.stockCount) || 0;
    if (stock < DEAD_STOCK_MIN_ON_HAND) continue;
    const units = agg.get(p.id)?.unitsSold ?? 0;
    if (units > DEAD_STOCK_MAX_UNITS_SOLD) continue;
    rows.push({
      productId: p.id,
      label: p.name_en || p.name,
      unitsSold: units,
      revenue: agg.get(p.id)?.revenue ?? 0,
      orderCount: agg.get(p.id)?.orderIds.size ?? 0,
    });
  }
  return rows.sort((a, b) => a.unitsSold - b.unitsSold || b.label.localeCompare(a.label)).slice(0, limit);
}

type InventoryIntelKind = 'out' | 'low' | 'dead' | 'healthy';

function deriveStockIntelKind(product: Product, unitsSold: number): InventoryIntelKind {
  const stock = Number(product.stockCount) || 0;
  if (stock <= 0) return 'out';
  if (stock <= LOW_STOCK_OPS_THRESHOLD) return 'low';
  if (product.visible !== false && stock >= DEAD_STOCK_MIN_ON_HAND && unitsSold <= DEAD_STOCK_MAX_UNITS_SOLD) return 'dead';
  return 'healthy';
}

function stockIntelPresentation(kind: InventoryIntelKind, ar: boolean): { text: string; className: string } {
  const labels: Record<InventoryIntelKind, { en: string; ar: string; cls: string }> = {
    out: { en: 'Out of stock', ar: 'نفد المخزون', cls: 'border-red-200 bg-red-50 text-red-800' },
    low: { en: 'Low stock', ar: 'مخزون منخفض', cls: 'border-amber-200 bg-amber-50 text-amber-900' },
    healthy: { en: 'Healthy', ar: 'جيد', cls: 'border-green-200 bg-green-50 text-green-800' },
    dead: { en: 'Dead stock candidate', ar: 'مخزون راكد محتمل', cls: 'border-gray-300 bg-gray-100 text-gray-800' },
  };
  const L = labels[kind];
  return { text: ar ? L.ar : L.en, className: L.cls };
}

type ActionSeverity = 'critical' | 'warning' | 'info';

interface ActionCenterItem {
  id: string;
  severity: ActionSeverity;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  count?: number;
  cta?: Section;
  ctaLabelEn: string;
  ctaLabelAr: string;
}

function buildActionCenterItems(
  products: Product[],
  orders: AdminOrder[],
  heroSlidesDraft: HeroSlideDraft[],
): ActionCenterItem[] {
  const items: ActionCenterItem[] = [];
  const visible = products.filter((p) => p.visible !== false);
  const oos = visible.filter((p) => (Number(p.stockCount) || 0) <= 0).length;
  if (oos > 0) {
    items.push({
      id: 'oos',
      severity: 'critical',
      titleEn: 'Products out of stock',
      titleAr: 'منتجات نفد مخزونها',
      bodyEn: 'Restock or hide unavailable SKUs.',
      bodyAr: 'أعد التوريد أو أخفِ المنتجات غير المتوفرة.',
      count: oos,
      cta: 'Products',
      ctaLabelEn: 'Open products',
      ctaLabelAr: 'المنتجات',
    });
  }

  const missingImg = products.filter((p) => !p.imageUrl).length;
  if (missingImg > 0) {
    items.push({
      id: 'missing-img',
      severity: 'warning',
      titleEn: 'Missing images',
      titleAr: 'منتجات بدون صور',
      bodyEn: 'Add product images to improve conversion.',
      bodyAr: 'أضف صوراً للمنتجات لتحسين المبيعات.',
      count: missingImg,
      cta: 'Products',
      ctaLabelEn: 'Open products',
      ctaLabelAr: 'المنتجات',
    });
  }

  const missingDesc = products.filter((p) => !(p.description ?? '').trim()).length;
  if (missingDesc > 0) {
    items.push({
      id: 'missing-desc',
      severity: 'warning',
      titleEn: 'Missing descriptions',
      titleAr: 'منتجات بدون وصف',
      bodyEn: 'Short descriptions help customers decide faster.',
      bodyAr: 'الوصف القصير يساعد العميل على القرار.',
      count: missingDesc,
      cta: 'Products',
      ctaLabelEn: 'Open products',
      ctaLabelAr: 'المنتجات',
    });
  }

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const pendingOld = orders.filter(
    (o) => o.status === 'pending' && o.createdAt && new Date(o.createdAt).getTime() < cutoff,
  ).length;
  if (pendingOld > 0) {
    items.push({
      id: 'pending-old',
      severity: 'critical',
      titleEn: 'Pending over 24h',
      titleAr: 'طلبات معلقة أكثر من 24 ساعة',
      bodyEn: 'Confirm or update stale pending orders.',
      bodyAr: 'راجع الطلبات المعلقة القديمة.',
      count: pendingOld,
      cta: 'Orders',
      ctaLabelEn: 'Open orders',
      ctaLabelAr: 'الطلبات',
    });
  }

  if (orders.length >= 5) {
    const cancelled = orders.filter((o) => o.status === 'cancelled').length;
    const rate = cancelled / orders.length;
    if (rate >= 0.2) {
      items.push({
        id: 'cancel-rate',
        severity: 'warning',
        titleEn: 'High cancellation rate',
        titleAr: 'معدل إلغاء مرتفع',
        bodyEn: `${(rate * 100).toFixed(0)}% of orders cancelled — review causes.`,
        bodyAr: `${(rate * 100).toFixed(0)}% من الطلبات ملغاة — راجع الأسباب.`,
        cta: 'Orders',
        ctaLabelEn: 'Open orders',
        ctaLabelAr: 'الطلبات',
      });
    }
  }

  const featured = products.filter((p) => p.featuredHomepage).length;
  if (featured === 0) {
    items.push({
      id: 'no-featured',
      severity: 'info',
      titleEn: 'No featured products',
      titleAr: 'لا توجد منتجات مميزة',
      bodyEn: 'Pin key SKUs to the homepage.',
      bodyAr: 'ثبّت منتجات رئيسية على الصفحة الرئيسية.',
      cta: 'Products',
      ctaLabelEn: 'Open products',
      ctaLabelAr: 'المنتجات',
    });
  }

  return items;
}

interface AdminReview {
  id: string;
  productId: string;
  productName: string;
  customerName: string;
  rating: number;
  comment: string | null;
  isApproved: boolean;
  createdAt: string;
}

interface HomepageMerchandisingForm {
  promoTitle: string;
  promoSubtitle: string;
  promoImage: string;
  promoUrl: string;
  isActive: boolean;
}

interface HeroSlideDraft {
  id?: string;
  title: string;
  subtitle: string;
  desktopImage: string;
  mobileImage: string;
  buttonLabel: string;
  buttonUrl: string;
  badge: string;
  sortOrder: number;
  isActive: boolean;
}

type CmsSectionType =
  | 'hero_carousel'
  | 'featured_products'
  | 'category_products'
  | 'product_carousel'
  | 'trust_strip'
  | 'custom_banner'
  | 'new_arrivals'
  | 'offers'
  | 'brand_strip'
  | 'why_imzone'
  | 'support_before_buy'
  | 'store_directory';

interface CmsSectionDraft {
  id?: string;
  sectionType: CmsSectionType;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  sourceType: string;
  sourceValue: string;
  limitCount: number;
  isActive: boolean;
  sortOrder: number;
}

const navItems: { label: Section; labelAr: string; display?: string; icon: typeof LayoutDashboard }[] = [
  { label: 'Dashboard', labelAr: 'لوحة التحكم', icon: LayoutDashboard },
  { label: 'Orders', labelAr: 'الطلبات', icon: ShoppingCart },
  { label: 'Products', labelAr: 'المنتجات', icon: Package },
  { label: 'Import', labelAr: 'استيراد', icon: Upload },
  { label: 'Categories', labelAr: 'الأقسام', icon: Boxes },
  { label: 'Bundles', labelAr: 'الحِزم', icon: Boxes },
  { label: 'Inventory', labelAr: 'المخزون', icon: Boxes },
  { label: 'Customers', labelAr: 'العملاء', icon: Users },
  { label: 'Contacts', labelAr: 'رسائل التواصل', icon: Bell },
  { label: 'Offers', labelAr: 'العروض والأسعار', display: 'Offers & Pricing', icon: Tag },
  { label: 'Static Price Comparisons', labelAr: 'مقارنات الأسعار الثابتة', icon: TrendingUp },
  { label: 'Reviews', labelAr: 'التقييمات', icon: Star },
  { label: 'Homepage', labelAr: 'الصفحة الرئيسية', icon: LayoutDashboard },
  { label: 'Settings', labelAr: 'الإعدادات', icon: Settings },
];

function asString(record: Row, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function asNumber(record: Row, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return 0;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildExpectedImageFilename(product: Product) {
  const brand = slugify(product.brand || 'product');
  const modelOrId = slugify(product.model || product.id || product.name || 'item');
  return `${brand}-${modelOrId}.webp`;
}

function buildCatalogCategoryFolder(product: Product) {
  return slugify(product.category || 'uncategorized') || 'uncategorized';
}

function canActivateProduct(product: Product) {
  const approved = (product.clientApproved ?? false) === true;
  const hasPrice = Number(product.priceEGP || 0) > 0;
  const hasImage = Boolean((product.imageUrl || '').trim());
  return approved && hasPrice && hasImage;
}

function parseNotesAndPhone2(raw: string): { phone2: string; cleanNotes: string } {
  if (!raw) return { phone2: '', cleanNotes: '' };
  const match = raw.match(/^Second phone:\s*(\S+)\n?([\s\S]*)$/);
  if (match) return { phone2: match[1].trim(), cleanNotes: (match[2] ?? '').trim() };
  return { phone2: '', cleanNotes: raw.trim() };
}

function buildOrders(rows: Row[], itemRows: Row[]) {
  const itemsByOrder = itemRows.reduce<Record<string, Row[]>>((accumulator, item) => {
    const orderId = asString(item, 'order_id', 'orderId');
    if (!orderId) return accumulator;
    accumulator[orderId] = accumulator[orderId] ?? [];
    accumulator[orderId].push(item);
    return accumulator;
  }, {});

  return rows.map((row) => {
    const id = asString(row, 'id');
    const orderItems = itemsByOrder[id] ?? [];
    const firstItem = orderItems[0];
    const productSummary = firstItem
      ? `${asString(firstItem, 'product_name', 'name')}${orderItems.length > 1 ? ` +${orderItems.length - 1}` : ''}`
      : asString(row, 'product', 'product_name');

    const { phone2, cleanNotes } = parseNotesAndPhone2(asString(row, 'notes'));

    return {
      id,
      name: asString(row, 'customer_name', 'name') || `${asString(row, 'first_name')} ${asString(row, 'last_name')}`.trim(),
      email: asString(row, 'email'),
      phone: asString(row, 'phone', 'mobile'),
      phone2,
      city: asString(row, 'city', 'governorate'),
      area: asString(row, 'area'),
      address: asString(row, 'address'),
      notes: cleanNotes,
      product: productSummary || 'Order items',
      items: orderItems.map((item) => ({
        productName: asString(item, 'product_name', 'name'),
        quantity: asNumber(item, 'quantity') || 1,
        unitPrice: asNumber(item, 'unit_price', 'price'),
        lineTotal: asNumber(item, 'line_total', 'total'),
      })),
      subtotal: asNumber(row, 'subtotal'),
      shipping: asNumber(row, 'shipping_fee', 'shipping'),
      total: asNumber(row, 'total', 'grand_total'),
      paymentMethod: asString(row, 'payment_method', 'paymentMethod') || 'cod',
      status: (asString(row, 'status') || 'pending') as OrderStatus,
      createdAt: asString(row, 'created_at', 'createdAt'),
      archivedAt: asString(row, 'archived_at'),
      reference: asString(row, 'reference'),
      isTest: row.is_test === true,
      paymentStatus: asString(row, 'payment_status'),
      paymentEnvironment: asString(row, 'payment_environment'),
      paymentReference: asString(row, 'payment_reference'),
      gatewayOrderId: asString(row, 'gateway_order_id'),
      paidAt: asString(row, 'paid_at'),
    };
  });
}

function runAdminAudit(products: Product[], heroSlidesDraft: HeroSlideDraft[]): AdminAuditIssue[] {
  const issues: AdminAuditIssue[] = [];
  const missingImage = products.filter((product) => !product.imageUrl).length;
  if (missingImage > 0) {
    issues.push({
      id: 'missing-image',
      label: `${missingImage} product(s) without image`,
      recommendation: 'Upload at least one image for each active product.',
    });
  }
  const activeOutOfStock = products.filter((product) => product.visible !== false && product.stockCount <= 0).length;
  if (activeOutOfStock > 0) {
    issues.push({
      id: 'active-out-of-stock',
      label: `${activeOutOfStock} active product(s) with stock 0`,
      recommendation: 'Deactivate unavailable products or restock them.',
    });
  }
  const missingPrice = products.filter((product) => !Number.isFinite(product.priceEGP) || product.priceEGP <= 0).length;
  if (missingPrice > 0) {
    issues.push({
      id: 'missing-price',
      label: `${missingPrice} product(s) missing valid price`,
      recommendation: 'Set price above 0 before promoting these products.',
    });
  }
  const featuredCount = products.filter((product) => product.featuredHomepage).length;
  if (featuredCount === 0) {
    issues.push({
      id: 'no-featured',
      label: 'No products pinned to homepage',
      recommendation: 'Mark 4-8 key products as featured on homepage.',
    });
  }
  return issues;
}

interface ParsedProduct {
  index: number;
  name: string;
  price: number;
  marketPrice: number | null;
  stock: number;
  image: string;
  description: string;
  referenceSource: string;
  referenceUrl: string;
  valid: boolean;
  errors: string[];
}

interface ImportResult {
  index: number;
  name: string;
  success: boolean;
  message: string;
}

interface ConfirmModalState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  loading: boolean;
  onConfirm: null | (() => Promise<void> | void);
}

interface AdminAuditIssue {
  id: string;
  label: string;
  recommendation: string;
}

function parseProductBlock(rawBlock: string, index: number): ParsedProduct {
  const fields: Record<string, string> = {};
  for (const line of rawBlock.trim().split('\n')) {
    const colonAt = line.indexOf(':');
    if (colonAt < 1) continue;
    const key = line.slice(0, colonAt).trim().toLowerCase().replace(/\s+/g, '_');
    const value = line.slice(colonAt + 1).trim();
    if (value) fields[key] = value;
  }
  const errors: string[] = [];
  const name = fields['name'] ?? '';
  if (!name) errors.push('Name required');
  const priceRaw = fields['price'] ?? '';
  const price = Number(priceRaw);
  if (!priceRaw || !Number.isFinite(price) || price < 0) errors.push('Valid price required');
  let marketPrice: number | null = null;
  if (fields['market_price']) {
    const mp = Number(fields['market_price']);
    if (!Number.isFinite(mp) || mp < 0) errors.push('Invalid market price');
    else marketPrice = mp;
  }
  const stock = Math.max(0, Math.floor(Number(fields['stock'] ?? '0') || 0));
  return {
    index,
    name,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    marketPrice,
    stock,
    image: fields['image'] ?? '',
    description: fields['description'] ?? '',
    referenceSource: fields['source'] ?? '',
    referenceUrl: fields['url'] ?? '',
    valid: errors.length === 0,
    errors,
  };
}

function parseBulkPaste(text: string): ParsedProduct[] {
  return text
    .split(/^---+$/m)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block, i) => parseProductBlock(block, i + 1));
}

interface OfferFormState {
  productId: string;
  marketPrice: string;
  referenceSource: string;
}

const emptyOfferForm: OfferFormState = {
  productId: '',
  marketPrice: '',
  referenceSource: '',
};

interface ProductFormState {
  name: string;
  brand: string;
  categoryParent: string;
  subcategoryText: string;
  price: string;
  compareAtPrice: string;
  marketPrice: string;
  offerEndDate: string;
  competitorName: string;
  competitorUrl: string;
  category: string;
  stock: string;
  image: string;
  description: string;
  specificationsJson: string;
  keyFeaturesText: string;
  warrantyNote: string;
  compatibility: string;
  imageStatus: string;
  imageQuality: string;
  needsReview: boolean;
  isActive: boolean;
  featuredHomepage: boolean;
  showUrgencyBadge: boolean;
}

interface VariantDraft {
  id?: string;
  variantName: string;
  color: string;
  colorAr: string;
  sku: string;
  size: string;
  capacity: string;
  price: string;
  stock: string;
  image: string;
  /** Read-only here: the color's previous homeX price, set with evidence in Offers & Pricing. */
  wasPrice?: string;
}

const emptyProductForm: ProductFormState = {
  name: '',
  brand: '',
  categoryParent: '',
  subcategoryText: '',
  price: '',
  compareAtPrice: '',
  marketPrice: '',
  offerEndDate: '',
  competitorName: '',
  competitorUrl: '',
  category: '',
  stock: '0',
  image: '',
  description: '',
  specificationsJson: '{}',
  keyFeaturesText: '',
  warrantyNote: '',
  compatibility: '',
  imageStatus: '',
  imageQuality: '',
  needsReview: false,
  isActive: true,
  featuredHomepage: false,
  showUrgencyBadge: false,
};

const emptyVariantDraft: VariantDraft = {
  id: '',
  variantName: '',
  color: '',
  colorAr: '',
  sku: '',
  size: '',
  capacity: '',
  price: '',
  stock: '0',
  image: '',
};

function normalizeVariantDraft(row: Row): VariantDraft {
  return {
    id: asString(row, 'id'),
    variantName: asString(row, 'variant_name', 'variantName'),
    color: asString(row, 'color'),
    colorAr: asString(row, 'color_ar', 'colorAr'),
    sku: asString(row, 'sku'),
    size: asString(row, 'size'),
    capacity: asString(row, 'capacity'),
    price: asNumber(row, 'price') ? String(asNumber(row, 'price')) : '',
    stock: String(asNumber(row, 'stock')),
    image: asString(row, 'image'),
    wasPrice: asNumber(row, 'old_price_egp') ? String(asNumber(row, 'old_price_egp')) : '',
  };
}

const VARIANT_FIELD_LABELS: Record<Exclude<keyof VariantDraft, 'id' | 'wasPrice'>, [string, string]> = {
  color: ['Color (English), e.g. Black', 'اللون بالإنجليزية'],
  colorAr: ['Color (Arabic), e.g. أسود', 'اللون بالعربية'],
  sku: ['SKU', 'كود المنتج'],
  price: ['Price (empty = product price)', 'السعر (فارغ = سعر المنتج)'],
  stock: ['Stock', 'الكمية'],
  variantName: ['Display name (optional)', 'اسم العرض (اختياري)'],
  size: ['Size (optional)', 'المقاس (اختياري)'],
  capacity: ['Capacity (optional)', 'السعة (اختياري)'],
  image: ['Main image URL (optional)', 'رابط الصورة (اختياري)'],
};

function variantHasData(variant: VariantDraft) {
  return Boolean(
    variant.variantName.trim()
    || variant.color.trim()
    || variant.sku.trim()
    || variant.size.trim()
    || variant.capacity.trim()
    || variant.price.trim()
    || Number(variant.stock) > 0
    || variant.image.trim(),
  );
}

const emptyCategoryForm = {
  id: '',
  name: '',
  nameAr: '',
  slug: '',
  parentSlug: '',
};

const emptyHomepageMerchandisingForm: HomepageMerchandisingForm = {
  promoTitle: '',
  promoSubtitle: '',
  promoImage: '',
  promoUrl: '',
  isActive: true,
};

const emptyHeroSlideDraft: HeroSlideDraft = {
  title: '',
  subtitle: '',
  desktopImage: '',
  mobileImage: '',
  buttonLabel: '',
  buttonUrl: '',
  badge: '',
  sortOrder: 0,
  isActive: true,
};

const emptyCmsSectionDraft: CmsSectionDraft = {
  sectionType: SHOW_LEGACY_HOMEPAGE_CONTROLS ? 'featured_products' : 'custom_banner',
  title: '',
  titleAr: '',
  subtitle: '',
  subtitleAr: '',
  sourceType: 'featured',
  sourceValue: '',
  limitCount: 8,
  isActive: true,
  sortOrder: 0,
};

function AdminControlSystemImpl({ initialSection = 'Dashboard' }: { initialSection?: Section }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const adminProductsHrefPrefix = useMemo(() => `${getPublicAdminBasePath()}/products`, []);
  const [adminUiLanguage, setAdminUiLanguage] = useState<'en' | 'ar'>('en');
  const language = adminUiLanguage;
  const [active, setActive] = useState<Section>(() => allowedSection(initialSection));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Mobile drawer: focus moves into it on open, Escape closes it, focus returns to the menu button on close.
  useEffect(() => {
    if (!sidebarOpen) return;
    drawerCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSidebarOpen(false); };
    document.addEventListener('keydown', onKey);
    const menuButton = menuButtonRef.current;
    return () => { document.removeEventListener('keydown', onKey); menuButton?.focus(); };
  }, [sidebarOpen]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showUnusedCategories, setShowUnusedCategories] = useState(false);
  const [allOrders, setOrders] = useState<AdminOrder[]>([]);
  /** Every existing dashboard/customer/KPI view uses active (non-archived) orders only. */
  const orders = useMemo(() => allOrders.filter((o) => !o.archivedAt), [allOrders]);
  const [staffRole, setStaffRole] = useState<'owner' | 'employee' | ''>('');
  useEffect(() => {
    let alive = true;
    fetch('/api/admin-session', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { role?: string } | null) => { if (alive && (d?.role === 'owner' || d?.role === 'employee')) setStaffRole(d.role); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const [contactMessages, setContactMessages] = useState<AdminContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingIds, setSavingIds] = useState<string[]>([]);
  // Active colors of products sold in colors (Inventory lists and adjusts stock per color).
  const [inventoryVariants, setInventoryVariants] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocusIndex, setSearchFocusIndex] = useState(0);
  const [productSearch, setProductSearch] = useState('');
  const [catalogSearchDebounced, setCatalogSearchDebounced] = useState('');
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<AdminCatalogStatusFilter>('all');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productBrandFilter, setProductBrandFilter] = useState('all');
  const [productPage, setProductPage] = useState(1);
  const [catalogServerRows, setCatalogServerRows] = useState<Product[]>([]);
  const [catalogFacetCategories, setCatalogFacetCategories] = useState<string[]>([]);
  const [catalogFacetBrands, setCatalogFacetBrands] = useState<string[]>([]);
  const [catalogServerTotal, setCatalogServerTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogLoadError, setCatalogLoadError] = useState('');
  const [showInactiveArchived, setShowInactiveArchived] = useState(false);
  const catalogUrlHydratedRef = useRef(false);
  const prevDebouncedCatalogQRef = useRef<string | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productsView, setProductsView] = useState<'list' | 'csv'>('list');
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const dashLang = adminUiLanguage;
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [formProductId, setFormProductId] = useState<string | null>(null);
  // Gallery edits save immediately; keep the form's main-image field in step so a later form save cannot revert it.
  const handleGalleryPrimary = useCallback((url: string) => setFormData((current) => (current.image === url ? current : { ...current, image: url })), []);
  const [formData, setFormData] = useState<ProductFormState>(emptyProductForm);
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([]);
  const [formSaving, setFormSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [productStats, setProductStats] = useState<ProductStats | null>(null);
  const [lowStockCounts, setLowStockCounts] = useState<{ soldOut: number; one: number; two: number } | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [offerFormOpen, setOfferFormOpen] = useState(false);
  const [offerFormMode, setOfferFormMode] = useState<'add' | 'edit'>('add');
  const [offerFormData, setOfferFormData] = useState<OfferFormState>(emptyOfferForm);
  const [offerSaving, setOfferSaving] = useState(false);
  const [offerErrors, setOfferErrors] = useState<Record<string, string>>({});
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [categoryFormMode, setCategoryFormMode] = useState<'add' | 'edit'>('add');
  const [categoryFormData, setCategoryFormData] = useState(emptyCategoryForm);
  const [categorySaving, setCategorySaving] = useState(false);
  const [categoryErrors, setCategoryErrors] = useState<Record<string, string>>({});
  const [restockProduct, setRestockProduct] = useState<InventoryItem | null>(null);
  const [restockValue, setRestockValue] = useState('');
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [reviewSavingIds, setReviewSavingIds] = useState<string[]>([]);
  const [homepageFormData, setHomepageFormData] = useState<HomepageMerchandisingForm>(emptyHomepageMerchandisingForm);
  const [heroSlidesDraft, setHeroSlidesDraft] = useState<HeroSlideDraft[]>([]);
  const [installmentText, setInstallmentText] = useState('Flexible payment options on selected appliances');
  const [installmentBadges, setInstallmentBadges] = useState('ValU, Meeza, Bank Cards, Paymob');
  const [homepageSaving, setHomepageSaving] = useState(false);
  const [uploadingImageField, setUploadingImageField] = useState('');
  const [bulkImageUploading, setBulkImageUploading] = useState(false);
  const [cmsSectionsDraft, setCmsSectionsDraft] = useState<CmsSectionDraft[]>([]);

  const assertAdminWriteAccess = useCallback(
    async (table: string, operation: 'insert' | 'update' | 'delete' | 'upload') => {
      const response = await fetch('/api/admin-session', { method: 'GET', cache: 'no-store' });
      if (!response.ok) {
        const message = language === 'ar'
          ? 'انتهت جلسة الأدمن. سجل الدخول مرة أخرى.'
          : 'Admin session expired. Please sign in again.';
        setError(message);
        throw new Error(message);
      }
    },
    [language],
  );
  const [orderItemRows, setOrderItemRows] = useState<Row[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerSort, setCustomerSort] = useState<'spend' | 'orders' | 'latest'>('spend');
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    cancelLabel: 'Cancel',
    danger: true,
    loading: false,
    onConfirm: null,
  });

  const tx = useCallback((key: string, fallback: string) => {
    const ar: Record<string, string> = {
      Dashboard: 'لوحة التحكم',
      Orders: 'الطلبات',
      Products: 'المنتجات',
      Import: 'الاستيراد',
      Categories: 'الأقسام',
      Bundles: 'حزم',
      Inventory: 'المخزون',
      Customers: 'العملاء',
      Contacts: 'رسائل التواصل',
      Offers: 'العروض',
      Reviews: 'التقييمات',
      Homepage: 'الصفحة الرئيسية',
      Ads: 'الإعلانات',
      Settings: 'الإعدادات',
      Search: 'بحث',
      Save: 'حفظ',
      Cancel: 'إلغاء',
      Delete: 'حذف',
      Edit: 'تعديل',
      'Add Product': 'إضافة منتج',
      'Import Products': 'استيراد المنتجات',
      'Select category': 'اختر القسم',
      Next: 'التالي →',
      Back: '← رجوع',
    };
    if (adminUiLanguage !== 'ar') return fallback;
    return ar[key] ?? fallback;
  }, [adminUiLanguage]);

  function openConfirmModal(config: Omit<ConfirmModalState, 'open' | 'loading'>) {
    setConfirmModal({
      ...config,
      open: true,
      loading: false,
    });
  }

  function closeConfirmModal() {
    setConfirmModal((current) => (current.loading ? current : {
      open: false,
      title: '',
      message: '',
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      danger: true,
      loading: false,
      onConfirm: null,
    }));
  }

  async function handleConfirmModalConfirm() {
    if (!confirmModal.onConfirm) return;
    setConfirmModal((current) => ({ ...current, loading: true }));
    try {
      await confirmModal.onConfirm();
      setConfirmModal({
        open: false,
        title: '',
        message: '',
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
        danger: true,
        loading: false,
        onConfirm: null,
      });
    } catch {
      setConfirmModal((current) => ({ ...current, loading: false }));
    }
  }

  useEffect(() => {
    try {
      const stored = localStorage.getItem('admin_ui_language');
      if (stored === 'ar' || stored === 'en') setAdminUiLanguage(stored);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('admin_ui_language', adminUiLanguage);
    } catch {
      // ignore storage errors
    }
  }, [adminUiLanguage]);

  useEffect(() => {
    setActive(allowedSection(initialSection));
  }, [initialSection]);

  const sectionLabel = navItems.find((item) => item.label === active);
  const title = adminUiLanguage === 'ar' ? (sectionLabel?.labelAr ?? active) : ((sectionLabel as { display?: string } | undefined)?.display ?? active);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    const facetPromise: Promise<{ ok?: boolean; categories?: string[]; brands?: string[] }> = adminApiJson<{
      ok?: boolean;
      categories?: string[];
      brands?: string[];
    }>(
      '/api/admin/catalog/facets',
    ).catch(() => ({}));

    type SnapshotPayload = {
      ok: boolean;
      products?: Row[];
      categories?: Row[];
      orders?: Row[];
      order_items?: Row[];
      product_reviews?: Row[];
      homepage_sections?: Row[];
      contact_messages?: Row[];
      product_stats?: ProductStats | null;
      /** Per-table failures reported by the API (value is truthy when that table could not be read). */
      partial_errors?: Record<string, string | null>;
    };

    let snapshot: SnapshotPayload;
    try {
      snapshot = await adminApiJson<SnapshotPayload>(
        `/api/admin/snapshot?pageProducts=1&productPageSize=${ADMIN_PRODUCTS_PREVIEW_LIMIT}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin data.');
      setLoading(false);
      return;
    }

    if (!snapshot.ok) {
      setError('Could not load admin data.');
      setLoading(false);
      return;
    }

    /* Optional-table failures are partial; never present their empty fallback as confirmed no data. */
    const failedParts = Object.entries(snapshot.partial_errors ?? {}).filter(([, v]) => Boolean(v)).map(([k]) => k);
    if (failedParts.length > 0) {
      setError(
        `Some data could not be loaded (${failedParts.join(', ')}), so the figures below may be incomplete. / `
        + `تعذّر تحميل بعض البيانات (${failedParts.join('، ')}) وقد تكون الأرقام ناقصة.`,
      );
    }

    const facetBag = await facetPromise;
    setCatalogFacetCategories(Array.isArray(facetBag.categories) ? facetBag.categories : []);
    setCatalogFacetBrands(Array.isArray(facetBag.brands) ? facetBag.brands : []);

    const categoriesData = snapshot.categories ?? [];
    const ordersData = snapshot.orders ?? [];
    const orderItemsData = snapshot.order_items ?? [];
    const reviewsData = snapshot.product_reviews ?? [];
    const homepageSectionsData = snapshot.homepage_sections ?? [];
    const contactsData = snapshot.contact_messages ?? [];

    const normalizedProducts = (snapshot.products ?? []).map((row) => normalizeProduct(row as Row));
    setProducts(normalizedProducts);
    setProductStats(snapshot.product_stats ?? null);
    // Live stock alerts (published products with 0-2 units) for the notification bell; unknown on failure, never zero.
    void adminApiJson<{ counts?: { soldOut: number; one: number; two: number } }>('/api/admin/catalog/low-stock')
      .then((r) => setLowStockCounts(r.counts ?? null))
      .catch(() => setLowStockCounts(null));
    void adminApiJson<{ variants?: Row[] }>('/api/admin/catalog/variants')
      .then((r) => setInventoryVariants(r.variants ?? []))
      .catch(() => setInventoryVariants([]));
    setCategories(categoriesData.map((row) => normalizeCategory(row as Row)));
    setOrderItemRows(Array.isArray(orderItemsData) ? (orderItemsData as Row[]) : []);
    setOrders(buildOrders(ordersData as Row[], orderItemsData as Row[]));
    setReviews((reviewsData as Row[]).map((row) => {
      const productId = asString(row, 'product_id');
      const product = normalizedProducts.find((p) => p.id === productId);
      return {
        id: asString(row, 'id'),
        productId,
        productName: product ? (product.name_en || product.name) : productId,
        customerName: asString(row, 'customer_name') || 'Anonymous',
        rating: asNumber(row, 'rating') || 5,
        comment: typeof row.comment === 'string' ? row.comment : null,
        isApproved: typeof row.is_approved === 'boolean' ? row.is_approved : false,
        createdAt: asString(row, 'created_at'),
      };
    }));
    setContactMessages((contactsData as Row[]).map((row) => ({
      id: asString(row, 'id'),
      name: asString(row, 'name'),
      phone: asString(row, 'phone'),
      email: asString(row, 'email'),
      subject: asString(row, 'subject'),
      message: asString(row, 'message'),
      status: asString(row, 'status') || 'new',
      createdAt: asString(row, 'created_at'),
    })));

    if (homepageSectionsData.length > 0) {
      const sections = sortHomepageSections(normalizeHomepageSections(homepageSectionsData as Row[]));
      const dynamicSections = sections
        .filter((section) => (
          ['hero_carousel', 'featured_products', 'category_products', 'product_carousel', 'trust_strip', 'custom_banner']
            .includes(section.sectionType)
        ))
        .map((section, index) => ({
          id: section.id,
          sectionType: section.sectionType as CmsSectionType,
          title: section.title,
          titleAr: section.titleAr,
          subtitle: section.subtitle,
          subtitleAr: section.subtitleAr,
          sourceType: section.sourceType || (
            section.sectionType === 'category_products'
              ? 'category'
              : section.sectionType === 'featured_products'
                ? 'featured'
                : section.sectionType === 'product_carousel'
                  ? 'latest'
                  : ''
          ),
          sourceValue: section.sourceValue,
          limitCount: section.limitCount && section.limitCount > 0 ? section.limitCount : 8,
          isActive: section.isActive,
          sortOrder: section.sortOrder || index,
        }));
      setCmsSectionsDraft(
        dynamicSections.length > 0
          ? dynamicSections
          : [{ ...emptyCmsSectionDraft, sectionType: 'hero_carousel', sourceType: '' }],
      );
      const heroRows = sections.filter((section) => section.sectionKey === 'hero');
      const promo = sections.find((section) => section.sectionKey === 'promo_banner');
      const installment = sections.find((section) => section.sectionKey === 'installment_bar');
      setHomepageFormData({
        promoTitle: promo?.title ?? '',
        promoSubtitle: promo?.subtitle ?? '',
        promoImage: promo?.imageUrl ?? '',
        promoUrl: promo?.buttonUrl ?? '',
        isActive: promo?.isActive ?? heroRows[0]?.isActive ?? true,
      });
      setHeroSlidesDraft(heroRows.length > 0
        ? heroRows.map((row, index) => ({
          id: row.id,
          title: row.title,
          subtitle: row.subtitle,
          desktopImage: row.imageUrl,
          mobileImage: row.mobileImageUrl,
          buttonLabel: row.buttonLabel,
          buttonUrl: row.buttonUrl,
          badge: row.badge,
          sortOrder: row.sortOrder || index,
          isActive: row.isActive,
        }))
        : [{ ...emptyHeroSlideDraft }]);
      setInstallmentText(installment?.subtitle || 'Flexible payment options on selected appliances');
      const metadata = installment?.metadata ?? null;
      const badgeList = Array.isArray(metadata?.badges) ? metadata?.badges as string[] : ['ValU', 'Meeza', 'Bank Cards', 'Paymob'];
      setInstallmentBadges(badgeList.join(', '));
    } else {
      setHeroSlidesDraft([{ ...emptyHeroSlideDraft }]);
      setCmsSectionsDraft([{ ...emptyCmsSectionDraft, sectionType: 'hero_carousel', sourceType: '' }]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const customerProfiles = useMemo(() => deriveCustomerProfiles(orders.filter((o) => !o.isTest)), [orders]);

  const productSalesById = useMemo(() => {
    // TEST and unpaid card orders are not sales.
    const excluded = new Set(allOrders.filter((o) => o.isTest || (o.paymentMethod === 'card' && o.paymentStatus !== 'paid')).map((o) => o.id));
    return aggregateOrderItemsByProduct(excluded.size ? orderItemRows.filter((r) => !excluded.has(asString(r, 'order_id', 'orderId'))) : orderItemRows);
  }, [orderItemRows, allOrders]);
  const bestSellerRows = useMemo(() => deriveBestSellers(products, productSalesById, 5), [products, productSalesById]);
  const slowMoverRows = useMemo(() => deriveSlowMovers(products, productSalesById, 5), [products, productSalesById]);

  const inventoryIntelCounts = useMemo(() => {
    let out = 0;
    let low = 0;
    let dead = 0;
    for (const p of products) {
      if (p.visible === false) continue;
      const units = productSalesById.get(p.id)?.unitsSold ?? 0;
      const k = deriveStockIntelKind(p, units);
      if (k === 'out') out += 1;
      else if (k === 'low') low += 1;
      else if (k === 'dead') dead += 1;
    }
    return { out, low, dead };
  }, [products, productSalesById]);

  const actionCenterItems = useMemo(
    () => buildActionCenterItems(products, orders, heroSlidesDraft),
    [products, orders, heroSlidesDraft],
  );

  const adminAlerts = useMemo(() => buildAdminAlerts({
    ar: adminUiLanguage === 'ar',
    pendingOrders: orders.filter((o) => o.status === 'pending').length,
    newContacts: contactMessages.filter((c) => c.status === 'new').length,
    pendingReviews: reviews.filter((r) => !r.isApproved).length,
    lowStock: lowStockCounts,
    draftsNeedingPrice: productStats?.drafts_needing_price ?? null,
    onHold: productStats?.on_hold ?? null,
  }), [adminUiLanguage, orders, contactMessages, reviews, lowStockCounts, productStats]);

  function openAlert(alert: AdminAlert) {
    if (alert.id === 'drafts-price') { setCatalogStatusFilter('missing_price'); setProductPage(1); setProductsView('list'); }
    else if (alert.id === 'products-hold') { setCatalogStatusFilter('archived_hidden'); setProductPage(1); setProductsView('list'); }
    setActive(alert.section as Section);
  }

  const filteredCustomerProfiles = useMemo(() => {
    let list = customerProfiles;
    const q = customerSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q)
          || c.phone.toLowerCase().includes(q)
          || c.email.toLowerCase().includes(q)
          || c.city.toLowerCase().includes(q),
      );
    }
    const next = [...list];
    if (customerSort === 'spend') next.sort((a, b) => b.totalSpent - a.totalSpent);
    else if (customerSort === 'orders') next.sort((a, b) => b.ordersCount - a.ordersCount || b.totalSpent - a.totalSpent);
    else next.sort((a, b) => (b.lastOrderAt ?? '').localeCompare(a.lastOrderAt ?? ''));
    return next;
  }, [customerProfiles, customerSearch, customerSort]);
  const inventoryBaseProducts = useMemo(
    () => (
      showInactiveArchived
        ? products
        : products.filter((product) => product.visible !== false && (product.clientApproved !== false || product.stockCount > 0))
    ),
    [products, showInactiveArchived],
  );
  // Products sold in colors appear once per color: a sold-out color must show even when the total is fine.
  const inventoryItems = useMemo<InventoryItem[]>(() => {
    const colorsByProduct = new Map<string, Row[]>();
    for (const v of inventoryVariants) {
      const pid = asString(v, 'product_id');
      colorsByProduct.set(pid, [...(colorsByProduct.get(pid) ?? []), v]);
    }
    return inventoryBaseProducts.flatMap((product): InventoryItem[] => {
      const colors = product.hasVariants ? colorsByProduct.get(product.id) ?? [] : [];
      if (!colors.length) return [product];
      return colors.map((v) => {
        const stock = Math.max(0, asNumber(v, 'stock'));
        const color = asString(v, 'color') || asString(v, 'variant_name');
        return {
          ...product,
          id: `${product.id}::${asString(v, 'id')}`,
          name: `${product.name} — ${color}`,
          name_en: `${product.name_en || product.name} — ${color}`,
          sku: asString(v, 'sku') || product.sku,
          imageUrl: asString(v, 'image') || product.imageUrl,
          stockCount: stock,
          inStock: stock > 0,
          inventoryProductId: product.id,
          inventoryVariantId: asString(v, 'id'),
        };
      });
    });
  }, [inventoryBaseProducts, inventoryVariants]);
  const lowStock = useMemo(
    () => inventoryItems.filter((product) => product.inStock && product.stockCount <= LOW_STOCK_OPS_THRESHOLD && product.stockCount > 0),
    [inventoryItems],
  );
  const outOfStock = useMemo(
    () => inventoryItems.filter((product) => !product.inStock),
    [inventoryItems],
  );
  const visibleProducts = useMemo(
    () => inventoryBaseProducts.filter((product) => product.visible !== false),
    [inventoryBaseProducts],
  );
  // Order value excludes cancelled orders (COD: value is collected on delivery, so this is not cash received).
  const totalSales = useMemo(() => orders.filter(countsAsSale).reduce((sum, order) => sum + Number(order.total || 0), 0), [orders]);
  const pendingOrdersCount = useMemo(() => orders.filter((o) => o.status === 'pending').length, [orders]);
  const shippedOrdersCount = useMemo(() => orders.filter((o) => o.status === 'shipped').length, [orders]);
  const completedOrdersCount = useMemo(() => orders.filter((o) => o.status === 'delivered' || (o.status as string) === 'completed').length, [orders]);

  const offersProducts = useMemo(() => products.filter((p) => p.marketPrice && p.marketPrice > 0), [products]);

  const todayOrders = useMemo(() => {
    const todayStr = new Date().toDateString();
    return orders.filter((o) => o.createdAt && new Date(o.createdAt).toDateString() === todayStr);
  }, [orders]);
  const todaySales = useMemo(() => todayOrders.filter(countsAsSale).reduce((sum, o) => sum + Number(o.total || 0), 0), [todayOrders]);

  const productCategories = useMemo(() => (
    catalogFacetCategories.length > 0
      ? catalogFacetCategories
      : Array.from(new Set(products.map((product) => product.category).filter(Boolean))).sort((left, right) => left.localeCompare(right))
  ), [catalogFacetCategories, products]);
  const productBrandsList = useMemo(() => (
    catalogFacetBrands.length > 0
      ? catalogFacetBrands
      : Array.from(new Set(products.map((p) => p.brand?.trim()).filter((b): b is string => !!b))).sort((a, b) => a.localeCompare(b))
  ), [catalogFacetBrands, products]);

  const lowStockProducts = useMemo(() => products.filter((product) => product.stockCount <= LOW_STOCK_OPS_THRESHOLD && product.stockCount > 0), [products]);
  const adminAuditIssues = useMemo(() => runAdminAudit(products, heroSlidesDraft), [products, heroSlidesDraft]);

  /** Server-backed catalog totals for the Products section (Arabic EN normalization on API). */
  const totalFilteredProducts = catalogServerTotal;
  const totalProductPages = Math.max(1, Math.ceil(Math.max(totalFilteredProducts, 0) / ADMIN_PRODUCTS_PREVIEW_LIMIT));
  const currentProductPage = Math.min(productPage, totalProductPages);
  const pagedProducts = catalogServerRows;

  const globalSearchResults = useMemo<AdminSearchResult[]>(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    const productResults = products
      .filter((product) => (
        [product.name_en, product.name_ar, product.name, product.nameAr, product.brand, product.category, product.subcategory, product.model]
          .some((value) => value?.toLowerCase().includes(q))
      ))
      .slice(0, 4)
      .map((product) => ({
        id: product.id,
        title: product.name_en || product.name,
        subtitle: `${product.category || '—'}${product.brand ? ` • ${product.brand}` : ''}`,
        section: 'Products' as Section,
        group: 'Products' as const,
      }));
    const orderResults = orders
      .filter((order) => (
        [order.id, order.name, order.phone, order.status, order.city]
          .some((value) => value?.toLowerCase().includes(q))
      ))
      .slice(0, 4)
      .map((order) => ({
        id: order.id,
        title: `#${order.id.slice(-8).toUpperCase()} • ${order.name || '—'}`,
        subtitle: `${order.phone || '—'} • ${order.city || '—'} • ${order.status}`,
        section: 'Orders' as Section,
        group: 'Orders' as const,
      }));
    const contactResults = contactMessages
      .filter((item) => (
        [item.name, item.phone, item.email, item.subject, item.message, item.status]
          .some((value) => value?.toLowerCase().includes(q))
      ))
      .slice(0, 4)
      .map((item) => ({
        id: item.id,
        title: item.name || '—',
        subtitle: `${item.subject || '—'} • ${item.status}`,
        section: 'Contacts' as Section,
        group: 'Contacts' as const,
      }));
    const categoryResults = categories
      .filter((category) => (
        [category.name, category.nameAr, category.slug].some((value) => value?.toLowerCase().includes(q))
      ))
      .slice(0, 4)
      .map((category) => ({
        id: category.id,
        title: category.name,
        subtitle: category.slug,
        section: 'Categories' as Section,
        group: 'Categories' as const,
      }));
    return [...productResults, ...orderResults, ...contactResults, ...categoryResults];
  }, [search, products, orders, contactMessages, categories]);
  const groupedSearchResults = useMemo(() => (['Products', 'Orders', 'Contacts', 'Categories'] as const).map((group) => ({
    group,
    items: globalSearchResults.filter((item) => item.group === group),
  })).filter((entry) => entry.items.length > 0), [globalSearchResults]);
  const flatSearchResults = useMemo(() => groupedSearchResults.flatMap((entry) => entry.items), [groupedSearchResults]);

  useEffect(() => {
    const timer = window.setTimeout(() => setCatalogSearchDebounced(productSearch.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [productSearch]);

  useEffect(() => {
    if (!pathname?.startsWith(adminProductsHrefPrefix)) {
      catalogUrlHydratedRef.current = false;
      prevDebouncedCatalogQRef.current = null;
      return;
    }
    if (catalogUrlHydratedRef.current) return;
    catalogUrlHydratedRef.current = true;
    const q = searchParams.get('q');
    const cat = searchParams.get('category');
    const br = searchParams.get('brand');
    const st = searchParams.get('status');
    const pg = searchParams.get('page');
    if (q != null && q !== '') {
      const qq = q.trim();
      setProductSearch(qq);
      setCatalogSearchDebounced(qq);
    }
    if (cat) setProductCategoryFilter(cat);
    if (br) setProductBrandFilter(br);
    const allowed: AdminCatalogStatusFilter[] = ['all', 'public_live', 'needs_approval', 'missing_image', 'missing_price', 'archived_hidden'];
    if (st && allowed.includes(st as AdminCatalogStatusFilter)) {
      setCatalogStatusFilter(st as AdminCatalogStatusFilter);
    }
    if (pg) {
      const n = Number(pg);
      if (Number.isFinite(n) && n >= 1) setProductPage(Math.floor(n));
    }
  }, [pathname, searchParams, adminProductsHrefPrefix]);

  useEffect(() => {
    if (prevDebouncedCatalogQRef.current === null) {
      prevDebouncedCatalogQRef.current = catalogSearchDebounced;
      return;
    }
    if (prevDebouncedCatalogQRef.current !== catalogSearchDebounced) {
      prevDebouncedCatalogQRef.current = catalogSearchDebounced;
      setProductPage(1);
    }
  }, [catalogSearchDebounced]);

  useEffect(() => {
    if (!pathname?.startsWith(adminProductsHrefPrefix) || !catalogUrlHydratedRef.current) return;
    const sp = new URLSearchParams();
    if (catalogSearchDebounced) sp.set('q', catalogSearchDebounced);
    if (productCategoryFilter !== 'all') sp.set('category', productCategoryFilter);
    if (productBrandFilter !== 'all') sp.set('brand', productBrandFilter);
    if (catalogStatusFilter !== 'all') sp.set('status', catalogStatusFilter);
    if (productPage > 1) sp.set('page', String(productPage));
    const next = sp.toString();
    const cur = searchParams?.toString() ?? '';
    if (next !== cur) {
      router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  }, [pathname, router, searchParams, adminProductsHrefPrefix, catalogSearchDebounced, productCategoryFilter, productBrandFilter, catalogStatusFilter, productPage]);

  useEffect(() => {
    if (active !== 'Products') return;
    let alive = true;
    setCatalogLoading(true);
    void (async () => {
      try {
        setCatalogLoadError('');
        const params = new URLSearchParams();
        params.set('page', String(Math.max(1, productPage)));
        params.set('pageSize', String(ADMIN_PRODUCTS_PREVIEW_LIMIT));
        if (catalogSearchDebounced) params.set('q', catalogSearchDebounced);
        if (productCategoryFilter !== 'all') params.set('category', productCategoryFilter);
        if (productBrandFilter !== 'all') params.set('brand', productBrandFilter);
        params.set('status', catalogStatusFilter);
        const res = await adminApiJson<{ rows: Row[]; total?: number }>(`/api/admin/catalog/products?${params}`);
        if (!alive) return;
        setCatalogServerRows((res.rows ?? []).map((row) => normalizeProduct(row as Row)));
        setCatalogServerTotal(typeof res.total === 'number' ? res.total : ((res.rows ?? []).length ?? 0));
      } catch (e) {
        if (!alive) return;
        const msg = e instanceof Error ? e.message : 'Catalog request failed';
        setCatalogLoadError(msg);
        if (process.env.NODE_ENV !== 'production') {
          console.error('[AdminControlSystem] catalog/products:', msg);
        }
      } finally {
        if (!alive) return;
        setCatalogLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [active, productPage, catalogSearchDebounced, productCategoryFilter, productBrandFilter, catalogStatusFilter, catalogReloadKey]);

  useEffect(() => {
    setSelectedProductIds((current) => current.filter((id) => (
      catalogServerRows.some((p) => p.id === id) || products.some((product) => product.id === id)
    )));
  }, [products, catalogServerRows]);

  /** IDs of every product matching the current Products filters (all pages). */
  async function collectFilteredProductIds(): Promise<string[]> {
    const ids: string[] = [];
    for (let pg = 1; pg <= 400; pg += 1) {
      const params = new URLSearchParams();
      params.set('page', String(pg));
      params.set('pageSize', '250');
      if (catalogSearchDebounced) params.set('q', catalogSearchDebounced);
      if (productCategoryFilter !== 'all') params.set('category', productCategoryFilter);
      if (productBrandFilter !== 'all') params.set('brand', productBrandFilter);
      params.set('status', catalogStatusFilter);
      const res = await adminApiJson<{ rows: Row[]; total?: number }>(`/api/admin/catalog/products?${params}`);
      const chunk = (res.rows ?? []).map((row) => String(row.id ?? '')).filter(Boolean);
      ids.push(...chunk);
      const total = typeof res.total === 'number' ? res.total : ids.length;
      if (!chunk.length || ids.length >= total || chunk.length < 250) break;
    }
    return Array.from(new Set(ids));
  }

  const allFilteredSelected = pagedProducts.length > 0 && pagedProducts.every((product) => selectedProductIds.includes(product.id));

  function startSaving(id: string) {
    setSavingIds((current) => (current.includes(id) ? current : [...current, id]));
  }

  function stopSaving(id: string) {
    setSavingIds((current) => current.filter((item) => item !== id));
  }

  function showMessage(next: string) {
    setMessage(next);
    setTimeout(() => setMessage(''), 2800);
  }

  function openAddForm() {
    setFormMode('add');
    setFormProductId(null);
    setFormData(emptyProductForm);
    setVariantDrafts([]);
    setFormErrors({});
    setFormOpen(true);
  }

  async function openEditForm(product: Product) {
    setFormMode('edit');
    setFormProductId(product.id);
    setFormData({
      name: product.name_en || product.name || '',
      brand: product.brand && product.brand !== 'IM ZONE' ? product.brand : '',
      categoryParent: product.categoryParent?.trim() || '',
      subcategoryText: product.subcategory?.trim() || '',
      price: String(product.priceEGP || product.price || 0),
      compareAtPrice: product.oldPrice ? String(product.oldPrice) : '',
      marketPrice: product.marketPrice ? String(product.marketPrice) : '',
      offerEndDate: product.offerEndDate ? product.offerEndDate.slice(0, 16) : '',
      competitorName: product.competitorName || '',
      competitorUrl: product.competitorUrl || '',
      category: product.category || '',
      stock: String(product.stockCount),
      image: product.imageUrl || '',
      description: product.description || product.description_en || '',
      specificationsJson: (() => {
        try {
          return JSON.stringify(product.specs && Object.keys(product.specs).length ? product.specs : {}, null, 2);
        } catch {
          return '{}';
        }
      })(),
      keyFeaturesText: (product.keyFeatures ?? []).join('\n'),
      warrantyNote: product.warrantyNote ?? '',
      compatibility: product.compatibility ?? '',
      imageStatus: product.imageStatus ?? '',
      imageQuality: product.imageQuality ?? '',
      needsReview: Boolean(product.needsReview),
      isActive: product.visible !== false,
      featuredHomepage: Boolean(product.featuredHomepage),
      showUrgencyBadge: Boolean(product.showUrgencyBadge),
    });
    setVariantDrafts([]);
    setFormErrors({});
    setFormOpen(true);

    try {
      const j = await adminApiJson<{ variants?: Row[] }>(
        `/api/admin/products/${encodeURIComponent(product.id)}/variants`,
      );
      setVariantDrafts((j.variants ?? []).map((row) => normalizeVariantDraft(row as Row)));
    } catch {
      setVariantDrafts([]);
    }
  }

  /** Saves the color list in place (ids stay stable); throws so the editor shows the error. */
  async function replaceProductVariants(productId: string, variants: VariantDraft[]) {
    await assertAdminWriteAccess('products', 'update');
    const j = await adminApiJson<{ variants?: Row[]; product?: Row }>(`/api/admin/products/${encodeURIComponent(productId)}/variants`, {
        method: 'PUT',
        body: JSON.stringify({
          variants: variants.filter(variantHasData).map((variant) => ({
            id: variant.id || undefined,
            variantName: variant.variantName,
            color: variant.color,
            colorAr: variant.colorAr,
            sku: variant.sku,
            size: variant.size,
            capacity: variant.capacity,
            price: variant.price,
            stock: variant.stock,
            image: variant.image,
          })),
        }),
      });
    setVariantDrafts((j.variants ?? []).map((row) => normalizeVariantDraft(row as Row)));
    setInventoryVariants((current) => [
      ...current.filter((v) => asString(v, 'product_id') !== productId),
      ...((j.variants ?? []) as Row[]),
    ]);
    return j.product ? normalizeProduct(j.product as Row) : null;
  }

  async function handleSaveProduct() {
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = language === 'ar' ? 'مطلوب' : 'Required';
    const priceNum = Number(formData.price);
    if (!Number.isFinite(priceNum) || priceNum < 0) errs.price = language === 'ar' ? 'سعر غير صحيح' : 'Invalid price';
    const stockNum = Math.floor(Number(formData.stock));
    if (!Number.isFinite(stockNum) || stockNum < 0) errs.stock = language === 'ar' ? 'كمية غير صحيحة' : 'Invalid stock';
    let compareAtNum: number | null = null;
    // Sold in colors: each color has its own previous price (Offers & Pricing); the product's is derived from them.
    const soldInColors = variantDrafts.some(variantHasData);
    if (!soldInColors && formData.compareAtPrice.trim()) {
      const parsed = Number(formData.compareAtPrice);
      if (!Number.isFinite(parsed) || parsed <= 0) errs.compareAtPrice = language === 'ar' ? 'سعر غير صحيح' : 'Invalid price';
      else if (!(priceNum > 0) || parsed <= priceNum) {
        errs.compareAtPrice = language === 'ar'
          ? 'يجب أن يكون أعلى من سعر البيع، أو اتركه فارغًا'
          : 'Must be higher than the selling price, or leave it empty';
      } else compareAtNum = Math.round(parsed * 100) / 100;
    }
    let marketPriceNum: number | null = null;
    if (formData.marketPrice.trim()) {
      const parsed = Number(formData.marketPrice);
      if (!Number.isFinite(parsed) || parsed < 0) errs.marketPrice = language === 'ar' ? 'سعر غير صحيح' : 'Invalid price';
      else marketPriceNum = parsed;
    }
    let specificationsObject: Record<string, string> = {};
    if (formData.specificationsJson.trim()) {
      try {
        const rawParsed = JSON.parse(formData.specificationsJson) as unknown;
        if (rawParsed === null || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
          errs.specificationsJson = language === 'ar' ? 'يجب أن يكون JSON كائناً' : 'Specifications JSON must be an object';
        } else {
          specificationsObject = Object.fromEntries(
            Object.entries(rawParsed as Record<string, unknown>).map(([key, entryValue]) => [key, String(entryValue ?? '')]),
          );
        }
      } catch {
        errs.specificationsJson = language === 'ar' ? 'JSON غير صالح' : 'Invalid specifications JSON';
      }
    }
    if (Object.keys(errs).length) {
      setFormErrors(errs);
      return;
    }

    const keyFeatureLines = formData.keyFeaturesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    setFormSaving(true);

    const isCheapest = !!(marketPriceNum && marketPriceNum > 0 && priceNum < marketPriceNum);
    const existingProduct = formProductId
      ? (products.find((item) => item.id === formProductId) ?? catalogServerRows.find((item) => item.id === formProductId) ?? null)
      : null;
    const clientApproved = existingProduct?.clientApproved === true;
    const hasImageForReady = Boolean(formData.image.trim());
    const canSetActive = clientApproved && priceNum > 0 && hasImageForReady;

    const payload: Record<string, unknown> = {
      name: formData.name.trim(),
      brand: formData.brand.trim() || null,
      price: priceNum,
      ...(soldInColors ? {} : { old_price_egp: compareAtNum }),
      market_price: marketPriceNum,
      offer_end_date: formData.offerEndDate ? new Date(formData.offerEndDate).toISOString() : null,
      competitor_name: formData.competitorName.trim() || null,
      competitor_url: formData.competitorUrl.trim() || null,
      category: formData.category.trim() || null,
      category_parent: formData.categoryParent.trim() || null,
      subcategory: formData.subcategoryText.trim() || null,
      ...(formMode === 'add' ? { stock: 0 } : {}),
      image: formData.image.trim() || null,
      description: formData.description.trim() || null,
      specifications: specificationsObject,
      key_features: keyFeatureLines,
      warranty_note: formData.warrantyNote.trim() || null,
      compatibility: formData.compatibility.trim() || null,
      image_status: formData.imageStatus.trim() || null,
      image_quality: formData.imageQuality.trim() || null,
      needs_review: formData.needsReview,
      is_active: formData.isActive && canSetActive,
      is_cheapest: isCheapest,
      is_featured: formData.featuredHomepage,
      show_urgency_badge: formData.showUrgencyBadge,
    };

    const legacyPayload = {
      name: payload.name,
      price: payload.price,
      market_price: payload.market_price,
      competitor_name: payload.competitor_name,
      competitor_url: payload.competitor_url,
      category: payload.category,
      ...(formMode === 'add' ? { stock: 0 } : {}),
      image: payload.image,
      description: payload.description,
      is_active: payload.is_active,
      is_cheapest: payload.is_cheapest,
    };

    const legacySpecsPayload = {
      ...legacyPayload,
      ...(Object.keys(specificationsObject).length > 0 ? { specs: specificationsObject } : {}),
    };

    async function saveWithFallbacks(): Promise<Row> {
      const attempts: Record<string, unknown>[] = [payload, legacyPayload];
      if (Object.keys(specificationsObject).length > 0) {
        attempts.push(legacySpecsPayload);
      }
      const method = formMode === 'add' ? 'POST' : 'PATCH';
      const url = formMode === 'add'
        ? '/api/admin/products'
        : `/api/admin/products/${encodeURIComponent(formProductId!)}`;
      let lastError = new Error('Save failed.');
      for (const body of attempts) {
        const res = await adminFetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          cache: 'no-store',
        });
        const j = (await res.json().catch(() => ({}))) as { product?: Row; error?: string; code?: string };
        if (res.ok && j.product) return j.product as Row;
        lastError = new Error(j.error || 'Save failed.');
        if (j.code !== '42703') break;
      }
      throw lastError;
    }

    try {
      let savedProductId = formProductId;
      let savedProduct: Product | null = null;
      if (formMode === 'add') {
        await assertAdminWriteAccess('products', 'insert');
        const insertData = await saveWithFallbacks();
        savedProduct = normalizeProduct(insertData as Row);
        savedProductId = savedProduct.id;
        setProducts((current) => [...current, savedProduct!]);
        showMessage(language === 'ar' ? 'تمت إضافة المنتج.' : 'Product added.');
      } else {
        await assertAdminWriteAccess('products', 'update');
        const updateData = await saveWithFallbacks();
        savedProduct = normalizeProduct(updateData as Row);
        setProducts((current) => current.map((item) => (item.id === formProductId ? savedProduct! : item)));
        showMessage(language === 'ar' ? 'تم تحديث المنتج.' : 'Product updated.');
      }
      // Stock changes go through the audited adjustment (inventory history + audit log), never a direct overwrite.
      const previousStock = formMode === 'add' ? 0 : (existingProduct?.stockCount ?? null);
      const hasColorDrafts = variantDrafts.some(variantHasData);
      // With colors, the product stock is the sum of the colors (database trigger), so it is not edited here.
      if (savedProductId && !hasColorDrafts && previousStock !== stockNum) {
        const adj = await adminApiJson<{ product?: Row }>('/api/admin/inventory/adjust', {
          method: 'POST',
          body: JSON.stringify({ product_id: savedProductId, new_stock: stockNum, reason: 'Product editor' }),
        });
        if (adj.product) {
          const refreshed = normalizeProduct(adj.product as Row);
          setProducts((current) => current.map((item) => (item.id === savedProductId ? refreshed : item)));
        }
      }
      if (savedProductId && (hasColorDrafts || existingProduct?.hasVariants)) {
        const refreshed = await replaceProductVariants(savedProductId, variantDrafts);
        if (refreshed) setProducts((current) => current.map((item) => (item.id === savedProductId ? refreshed : item)));
      }
      if (formData.isActive && !canSetActive) {
        showMessage('Activation blocked: READY requires client approval + price + image.');
      }
      setFormOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save product.');
    } finally {
      setFormSaving(false);
    }
  }

  function handleDeleteProduct(product: Product) {
    openConfirmModal({
      title: adminUiLanguage === 'ar' ? 'حذف المنتج' : 'Delete Product',
      message: adminUiLanguage === 'ar' ? 'هل تريد حذف هذا المنتج؟' : 'Delete this product?',
      confirmLabel: adminUiLanguage === 'ar' ? 'حذف' : 'Delete',
      cancelLabel: adminUiLanguage === 'ar' ? 'إلغاء' : 'Cancel',
      danger: true,
      onConfirm: async () => {
        startSaving(product.id);
        try {
          await assertAdminWriteAccess('products', 'delete');
          await adminApiJson(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
          setProducts((current) => current.filter((item) => item.id !== product.id));
          showMessage(language === 'ar' ? 'تم حذف المنتج.' : 'Product deleted.');
        } catch (deleteError) {
          setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete product.');
          throw deleteError;
        } finally {
          stopSaving(product.id);
        }
      },
    });
  }

  async function handleToggleProduct(product: Product) {
    startSaving(product.id);

    try {
      await assertAdminWriteAccess('products', 'update');
      const nextVisible = !(product.visible ?? true);
      if (nextVisible && !canActivateProduct(product)) {
        throw new Error('READY requires client approval + price + image.');
      }
      const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextVisible }),
      });
      if (!j.product) throw new Error('Product visibility update returned no data.');

      const updated = normalizeProduct(j.product as Row);
      setProducts((current) => current.map((item) => (item.id === product.id ? updated : item)));
      showMessage(language === 'ar' ? 'تم تحديث ظهور المنتج.' : 'Product visibility updated.');
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Failed to update product visibility.');
    } finally {
      stopSaving(product.id);
    }
  }

  async function handleStockAdjust(product: InventoryItem, delta: number) {
    const nextStock = Math.max(0, product.stockCount + delta);
    const productId = product.inventoryProductId ?? product.id;
    const variantId = product.inventoryVariantId;
    startSaving(product.id);

    try {
      await assertAdminWriteAccess('products', 'update');
      const j = await adminApiJson<{ product: Row }>('/api/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId,
          ...(variantId ? { variant_id: variantId } : {}),
          new_stock: nextStock,
          reason: variantId ? 'admin inventory +/- adjust (color)' : 'admin inventory +/- adjust',
        }),
      });
      if (!j.product) throw new Error('Inventory update returned no data.');

      const updated = normalizeProduct(j.product as Row);
      setProducts((current) => current.map((item) => (item.id === productId ? updated : item)));
      if (variantId) {
        setInventoryVariants((current) => current.map((v) => (asString(v, 'id') === variantId ? { ...v, stock: nextStock } : v)));
      }
      showMessage(language === 'ar' ? 'تم تحديث المخزون.' : 'Inventory updated.');
    } catch (stockError) {
      setError(stockError instanceof Error ? stockError.message : 'Failed to update stock.');
    } finally {
      stopSaving(product.id);
    }
  }

  function handleRestock(product: InventoryItem) {
    setRestockProduct(product);
    setRestockValue(String(Math.max(product.stockCount, 0) + 10));
  }

  async function handleSaveRestock() {
    if (!restockProduct) return;
    const nextStock = Number(restockValue);
    if (!Number.isFinite(nextStock) || nextStock < 0) {
      setError(language === 'ar' ? 'أدخل كمية صحيحة.' : 'Enter a valid stock quantity.');
      return;
    }

    await handleStockAdjust(restockProduct, nextStock - restockProduct.stockCount);
    setRestockProduct(null);
    setRestockValue('');
  }

  async function uploadProductImageFile(product: Product, file: File) {
    startSaving(product.id);
    setError('');
    try {
      await assertAdminWriteAccess('products', 'upload');
      const filename = buildExpectedImageFilename(product);
      const category = buildCatalogCategoryFolder(product);
      const form = new FormData();
      form.append('file', file, filename);
      form.append('category', category);
      form.append('filename', filename);
      const response = await adminFetch('/api/admin-product-image-upload', { method: 'POST', body: form });
      if (!response.ok) {
        const txt = await response.text();
        throw new Error(txt || 'Image upload failed.');
      }
      const result = await response.json() as { imageUrl?: string };
      if (!result.imageUrl) throw new Error('Image upload response missing URL.');

      await assertAdminWriteAccess('products', 'update');
      const payloadPrimary = {
        image_url: result.imageUrl,
        image: result.imageUrl,
        image_status: 'uploaded',
        manual_upload_required: false,
        needs_image: false,
      };
      const payloadFallback = {
        image_url: result.imageUrl,
        image: result.imageUrl,
        image_status: 'uploaded',
      };
      const payloadMinimal = { image: result.imageUrl };

      let data: Row | null = null;
      for (const body of [payloadPrimary, payloadFallback, payloadMinimal]) {
        const res = await adminFetch(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          cache: 'no-store',
        });
        const j = (await res.json().catch(() => ({}))) as { product?: Row; code?: string };
        if (res.ok && j.product) {
          data = j.product;
          break;
        }
        if (j.code !== '42703') {
          throw new Error((j as { error?: string }).error || 'Product update failed.');
        }
      }
      if (!data) throw new Error('Product update returned no data.');

      const updated = normalizeProduct(data as Row);
      setProducts((current) => current.map((item) => (item.id === product.id ? updated : item)));
      showMessage(language === 'ar' ? 'تم رفع صورة المنتج.' : 'Product image uploaded.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Failed to upload product image.');
    } finally {
      stopSaving(product.id);
    }
  }

  async function handleBulkImageDrop(files: FileList | File[]) {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;
    setBulkImageUploading(true);
    setError('');
    try {
      const visibleProductsOnly = products.filter((product) => product.visible !== false);
      const byFilename = new Map<string, Product>();
      visibleProductsOnly.forEach((product) => {
        byFilename.set(buildExpectedImageFilename(product).toLowerCase(), product);
      });
      let matched = 0;
      for (const file of fileList) {
        const product = byFilename.get(file.name.toLowerCase());
        if (!product) continue;
        matched += 1;
        await uploadProductImageFile(product, file);
      }
      showMessage(
        language === 'ar'
          ? `تمت مطابقة ${matched} صورة بالاسم.`
          : `Matched ${matched} image(s) by filename.`,
      );
    } finally {
      setBulkImageUploading(false);
    }
  }

  async function handleClientApproveProduct(product: Product, approve: boolean) {
    startSaving(product.id);
    try {
      await assertAdminWriteAccess('products', 'update');
      let data: Row | null = null;
      try {
        const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ client_approved: approve }),
        });
        data = j.product;
      } catch {
        const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ needs_review: !approve }),
        });
        data = j.product;
      }
      if (!data) throw new Error('Approval update returned no data.');
      const updated = normalizeProduct(data as Row);
      setProducts((current) => current.map((item) => (item.id === product.id ? updated : item)));
      showMessage(approve ? 'Product approved by client.' : 'Client approval removed.');
    } catch (approvalError) {
      setError(approvalError instanceof Error ? approvalError.message : 'Failed to update client approval.');
    } finally {
      stopSaving(product.id);
    }
  }

  function toggleProductSelection(productId: string) {
    setSelectedProductIds((current) => (
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    ));
  }

  function toggleSelectAllFiltered() {
    setSelectedProductIds((current) => {
      if (allFilteredSelected) {
        return current.filter((id) => !pagedProducts.some((product) => product.id === id));
      }
      const merged = new Set(current);
      pagedProducts.forEach((product) => merged.add(product.id));
      return Array.from(merged);
    });
  }

  async function handleBulkSetActive(nextActive: boolean) {
    if (selectedProductIds.length === 0) {
      setError('Select at least one product first.');
      return;
    }

    setError('');
    selectedProductIds.forEach(startSaving);

    try {
      await assertAdminWriteAccess('products', 'update');
      const ids = nextActive
        ? selectedProductIds.filter((id) => {
          const product = products.find((item) => item.id === id);
          return product ? canActivateProduct(product) : false;
        })
        : [...selectedProductIds];
      if (nextActive && ids.length === 0) {
        throw new Error('No selected products meet READY rule (approved + price + image).');
      }
      const j = await adminApiJson<{ products?: Row[] }>('/api/admin/products/batch', {
        method: 'POST',
        body: JSON.stringify({
          operation: 'bulk_set_active',
          ids,
          payload: { active: nextActive },
        }),
      });
      const updatedProducts = (j.products ?? []).map((row) => normalizeProduct(row as Row));
      if (updatedProducts.length > 0) {
        const byId = new Map(updatedProducts.map((item) => [item.id, item]));
        setProducts((current) => current.map((item) => byId.get(item.id) ?? item));
      }
      showMessage(nextActive ? 'Selected products activated.' : 'Selected products deactivated.');
    } catch (bulkError) {
      setError(bulkError instanceof Error ? bulkError.message : 'Failed to update selected products.');
    } finally {
      selectedProductIds.forEach(stopSaving);
    }
  }

  function handleBulkDeleteProducts() {
    if (selectedProductIds.length === 0) {
      setError('Select at least one product first.');
      return;
    }
    const idsToDelete = [...selectedProductIds];
    openConfirmModal({
      title: adminUiLanguage === 'ar' ? 'حذف المنتجات المحددة' : 'Delete Selected Products',
      message: adminUiLanguage === 'ar'
        ? `حذف ${idsToDelete.length} من المنتجات المحددة؟`
        : `Delete ${idsToDelete.length} selected products?`,
      confirmLabel: adminUiLanguage === 'ar' ? 'حذف' : 'Delete',
      cancelLabel: adminUiLanguage === 'ar' ? 'إلغاء' : 'Cancel',
      danger: true,
      onConfirm: async () => {
        setError('');
        idsToDelete.forEach(startSaving);
        try {
          await assertAdminWriteAccess('products', 'delete');
          const delRes = await adminFetch('/api/admin/products/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operation: 'bulk_delete', ids: idsToDelete }),
            cache: 'no-store',
          });
          const delJson = (await delRes.json().catch(() => ({}))) as { ok?: boolean; code?: string; error?: string; products?: Row[] };
          if (delRes.ok && delJson.ok) {
            setProducts((current) => current.filter((item) => !idsToDelete.includes(item.id)));
            setSelectedProductIds([]);
            showMessage('Selected products deleted.');
            return;
          }
          if (delJson.code !== '23503') {
            throw new Error(delJson.error || 'Failed to delete selected products.');
          }

          await assertAdminWriteAccess('products', 'update');
          const deactJson = await adminApiJson<{ products?: Row[] }>('/api/admin/products/batch', {
            method: 'POST',
            body: JSON.stringify({ operation: 'bulk_deactivate_fallback', ids: idsToDelete }),
          });
          const updatedProducts = (deactJson.products ?? []).map((row) => normalizeProduct(row as Row));
          if (updatedProducts.length > 0) {
            const byId = new Map(updatedProducts.map((item) => [item.id, item]));
            setProducts((current) => current.map((item) => byId.get(item.id) ?? item));
          }
          setSelectedProductIds([]);
          showMessage('Cannot delete products linked to orders. Deactivated instead.');
        } catch (bulkError) {
          setError(bulkError instanceof Error ? bulkError.message : 'Failed to delete selected products.');
          throw bulkError;
        } finally {
          idsToDelete.forEach(stopSaving);
        }
      },
    });
  }

  async function handleBulkMarkOffer() {
    if (selectedProductIds.length === 0) {
      setError('Select at least one product first.');
      return;
    }

    const selected = products.filter((product) => selectedProductIds.includes(product.id));
    const offerEligible = selected.filter((product) => product.marketPrice && product.marketPrice > 0);
    if (offerEligible.length === 0) {
      setError('No selected products have a market price.');
      return;
    }

    setError('');
    offerEligible.forEach((product) => startSaving(product.id));

    try {
      await assertAdminWriteAccess('products', 'update');
      await Promise.all(offerEligible.map(async (product) => {
        const flag = product.price < (product.marketPrice ?? 0);
        const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_cheapest: flag }),
        });
        if (j.product) {
          const updated = normalizeProduct(j.product as Row);
          setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        }
      }));
      const skipped = selected.length - offerEligible.length;
      showMessage(skipped > 0
        ? `Offers refreshed for ${offerEligible.length} products. ${skipped} skipped (missing market price).`
        : `Offers refreshed for ${offerEligible.length} products.`);
    } catch (bulkError) {
      setError(bulkError instanceof Error ? bulkError.message : 'Failed to mark selected offers.');
    } finally {
      offerEligible.forEach((product) => stopSaving(product.id));
    }
  }

  async function handleApproveReview(reviewId: string) {
    setReviewSavingIds((current) => [...current, reviewId]);
    try {
      await assertAdminWriteAccess('product_reviews', 'update');
      await adminApiJson(`/api/admin/product-reviews/${encodeURIComponent(reviewId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_approved: true }),
      });
      setReviews((current) => current.map((r) => r.id === reviewId ? { ...r, isApproved: true } : r));
      showMessage(language === 'ar' ? 'تمت الموافقة على التقييم.' : 'Review approved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve review.');
    } finally {
      setReviewSavingIds((current) => current.filter((id) => id !== reviewId));
    }
  }

  async function handleDeleteReview(reviewId: string) {
    setReviewSavingIds((current) => [...current, reviewId]);
    try {
      await assertAdminWriteAccess('product_reviews', 'delete');
      await adminApiJson(`/api/admin/product-reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
      setReviews((current) => current.filter((r) => r.id !== reviewId));
      showMessage(language === 'ar' ? 'تم حذف التقييم.' : 'Review deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete review.');
    } finally {
      setReviewSavingIds((current) => current.filter((id) => id !== reviewId));
    }
  }

  async function handleOrderStatus(orderId: string, status: OrderStatus) {
    startSaving(orderId);

    try {
      await assertAdminWriteAccess('orders', 'update');
      await adminApiJson(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });

      setOrders((current) => current.map((order) => (order.id === orderId ? { ...order, status } : order)));
      showMessage(language === 'ar' ? 'تم تحديث حالة الطلب.' : 'Order status updated.');
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Failed to update order status.');
    } finally {
      stopSaving(orderId);
    }
  }

  /** Owner-only soft archive/restore; never changes status, stock or totals. */
  async function handleOrderArchive(orderId: string, archived: boolean) {
    startSaving(orderId);
    try {
      const res = await adminApiJson<{ archivedAt: string | null }>(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: 'POST',
        body: JSON.stringify({ archived }),
      });
      setOrders((current) => current.map((order) => (order.id === orderId ? { ...order, archivedAt: res.archivedAt ?? '' } : order)));
      showMessage(archived
        ? (language === 'ar' ? 'تمت أرشفة الطلب.' : 'Order archived.')
        : (language === 'ar' ? 'تمت استعادة الطلب.' : 'Order restored.'));
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : 'Failed to update order.');
    } finally {
      stopSaving(orderId);
    }
  }

  function handleAddCategory() {
    setCategoryFormMode('add');
    setCategoryFormData(emptyCategoryForm);
    setCategoryErrors({});
    setCategoryFormOpen(true);
  }

  function handleEditCategory(category: Category) {
    setCategoryFormMode('edit');
    setCategoryFormData({ id: category.id, name: category.name, nameAr: category.nameAr, slug: category.slug, parentSlug: category.parentSlug ?? '' });
    setCategoryErrors({});
    setCategoryFormOpen(true);
  }

  async function handleSaveCategory() {
    const name = categoryFormData.name.trim();
    const nameAr = categoryFormData.nameAr.trim();
    const slug = categoryFormData.slug.trim() || slugify(name);
    const errs: Record<string, string> = {};
    if (!name) errs.name = 'Required';
    if (!nameAr) errs.nameAr = 'Required';
    if (!slug) errs.slug = 'Required';
    if (Object.keys(errs).length) {
      setCategoryErrors(errs);
      return;
    }

    const parentSlug = categoryFormData.parentSlug.trim() || null;

    setCategorySaving(true);
    try {
      if (categoryFormMode === 'add') {
        await assertAdminWriteAccess('categories', 'insert');
        const j = await adminApiJson<{ category: Row }>('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify({ name_en: name, name_ar: nameAr, slug, parent_slug: parentSlug }),
        });
        if (!j.category) throw new Error('Category insert returned no data.');
        setCategories((current) => [...current, normalizeCategory(j.category as Row)]);
        showMessage(language === 'ar' ? 'تمت إضافة القسم.' : 'Category added.');
      } else {
        await assertAdminWriteAccess('categories', 'update');
        const j = await adminApiJson<{ category: Row }>(`/api/admin/categories/${encodeURIComponent(categoryFormData.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ name_en: name, name_ar: nameAr, parent_slug: parentSlug }),
        });
        if (!j.category) throw new Error('Category update returned no data.');
        const updated = normalizeCategory(j.category as Row);
        setCategories((current) => current.map((item) => (item.id === categoryFormData.id ? updated : item)));
        showMessage(language === 'ar' ? 'تم تحديث القسم.' : 'Category updated.');
      }
      setCategoryFormOpen(false);
    } catch (categoryError) {
      setError(categoryError instanceof Error ? categoryError.message : 'Failed to save category.');
    } finally {
      setCategorySaving(false);
    }
  }

  async function handleToggleCategory(category: Category) {
    startSaving(category.id);

    try {
      await assertAdminWriteAccess('categories', 'update');
      const j = await adminApiJson<{ category: Row }>(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !(category.isActive ?? true) }),
      });
      if (!j.category) throw new Error('Category visibility update returned no data.');

      const updated = normalizeCategory(j.category as Row);
      setCategories((current) => current.map((item) => (item.id === category.id ? updated : item)));
      showMessage(language === 'ar' ? 'تم تحديث ظهور القسم.' : 'Category visibility updated.');
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Failed to update category visibility.');
    } finally {
      stopSaving(category.id);
    }
  }

  function handleDeleteCategory(category: Category) {
    openConfirmModal({
      title: adminUiLanguage === 'ar' ? 'حذف القسم' : 'Delete Category',
      message: adminUiLanguage === 'ar' ? 'هل تريد حذف هذا القسم؟' : 'Delete this category?',
      confirmLabel: adminUiLanguage === 'ar' ? 'حذف' : 'Delete',
      cancelLabel: adminUiLanguage === 'ar' ? 'إلغاء' : 'Cancel',
      danger: true,
      onConfirm: async () => {
        startSaving(category.id);
        try {
          await assertAdminWriteAccess('categories', 'delete');
          await adminApiJson(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: 'DELETE' });
          setCategories((current) => current.filter((item) => item.id !== category.id));
          showMessage(language === 'ar' ? 'تم حذف القسم.' : 'Category deleted.');
        } catch (deleteError) {
          setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete category.');
          throw deleteError;
        } finally {
          stopSaving(category.id);
        }
      },
    });
  }

  function openAddOfferForm() {
    setOfferFormMode('add');
    setOfferFormData(emptyOfferForm);
    setOfferErrors({});
    setOfferFormOpen(true);
  }

  function openEditOfferForm(product: Product) {
    setOfferFormMode('edit');
    setOfferFormData({
      productId: product.id,
      marketPrice: product.marketPrice ? String(product.marketPrice) : '',
      referenceSource: product.competitorName || '',
    });
    setOfferErrors({});
    setOfferFormOpen(true);
  }

  function handleOfferProductChange(productId: string) {
    const found = products.find((p) => p.id === productId);
    setOfferFormData((prev) => ({
      ...prev,
      productId,
      marketPrice: found?.marketPrice ? String(found.marketPrice) : '',
      referenceSource: found?.competitorName || '',
    }));
  }

  async function handleSaveOffer() {
    const errs: Record<string, string> = {};
    if (!offerFormData.productId) errs.productId = language === 'ar' ? 'اختر منتجاً' : 'Select a product';
    const marketPriceNum = Number(offerFormData.marketPrice);
    if (!Number.isFinite(marketPriceNum) || marketPriceNum <= 0) errs.marketPrice = language === 'ar' ? 'أدخل سعراً صحيحاً' : 'Enter a valid price';
    if (Object.keys(errs).length) { setOfferErrors(errs); return; }

    setOfferSaving(true);
    const offerProduct = products.find((p) => p.id === offerFormData.productId)!;
    const isCheapest = offerProduct.price < marketPriceNum;

    try {
      await assertAdminWriteAccess('products', 'update');
      const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(offerFormData.productId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          market_price: marketPriceNum,
          competitor_name: offerFormData.referenceSource.trim() || null,
          is_cheapest: isCheapest,
        }),
      });
      if (j.product) setProducts((current) => current.map((item) => (item.id === offerFormData.productId ? normalizeProduct(j.product as Row) : item)));
      showMessage(language === 'ar' ? 'تم حفظ العرض.' : 'Offer saved.');
      setOfferFormOpen(false);
    } catch (saveError) {
      setOfferErrors({ productId: saveError instanceof Error ? saveError.message : 'Failed to save offer.' });
    } finally {
      setOfferSaving(false);
    }
  }

  function handleRemoveOffer(product: Product) {
    openConfirmModal({
      title: adminUiLanguage === 'ar' ? 'إزالة العرض' : 'Remove Offer',
      message: adminUiLanguage === 'ar' ? 'هل تريد إزالة هذا العرض؟' : 'Remove this offer?',
      confirmLabel: adminUiLanguage === 'ar' ? 'إزالة' : 'Remove',
      cancelLabel: adminUiLanguage === 'ar' ? 'إلغاء' : 'Cancel',
      danger: true,
      onConfirm: async () => {
        startSaving(product.id);
        try {
          await assertAdminWriteAccess('products', 'update');
          const j = await adminApiJson<{ product: Row }>(`/api/admin/products/${encodeURIComponent(product.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ market_price: null, competitor_name: null, is_cheapest: false }),
          });
          if (j.product) setProducts((current) => current.map((item) => (item.id === product.id ? normalizeProduct(j.product as Row) : item)));
          showMessage(language === 'ar' ? 'تمت إزالة العرض.' : 'Offer removed.');
        } catch (removeError) {
          setError(removeError instanceof Error ? removeError.message : 'Failed to remove offer.');
          throw removeError;
        } finally {
          stopSaving(product.id);
        }
      },
    });
  }

  async function handleSaveHomepageMerchandising() {
    setHomepageSaving(true);
    setError('');

    try {
      await assertAdminWriteAccess('homepage_sections', 'delete');
      const heroPayload = heroSlidesDraft
        .filter((slide) => slide.title.trim() || slide.desktopImage.trim() || slide.mobileImage.trim())
        .map((slide, index) => ({
          section_key: 'hero',
          type: 'slide',
          title: slide.title.trim(),
          subtitle: slide.subtitle.trim() || null,
          image: slide.desktopImage.trim() || slide.mobileImage.trim() || null,
          desktop_image: slide.desktopImage.trim() || null,
          mobile_image: slide.mobileImage.trim() || null,
          button_label: slide.buttonLabel.trim() || null,
          button_url: safeHref(slide.buttonUrl, '/products'),
          link_url: safeHref(slide.buttonUrl, '/products'),
          badge: slide.badge.trim() || null,
          metadata: null,
          is_active: slide.isActive,
          sort_order: index,
        }));

      const payload = [
        ...heroPayload,
        {
          section_key: 'promo_banner',
          type: 'banner',
          title: homepageFormData.promoTitle.trim(),
          subtitle: homepageFormData.promoSubtitle.trim() || null,
          image: homepageFormData.promoImage.trim() || null,
          desktop_image: homepageFormData.promoImage.trim() || null,
          mobile_image: null,
          button_label: null,
          button_url: safeHref(homepageFormData.promoUrl, '/products'),
          link_url: safeHref(homepageFormData.promoUrl, '/products'),
          badge: null,
          metadata: null,
          is_active: homepageFormData.isActive,
          sort_order: 100,
        },
        {
          section_key: 'installment_bar',
          type: 'bar',
          title: 'Installment Offers',
          subtitle: installmentText.trim() || 'Flexible payment options on selected appliances',
          image: null,
          desktop_image: null,
          mobile_image: null,
          button_label: null,
          button_url: null,
          link_url: null,
          badge: null,
          metadata: { badges: installmentBadges.split(',').map((item) => item.trim()).filter(Boolean) },
          is_active: true,
          sort_order: 200,
        },
      ];

      await assertAdminWriteAccess('homepage_sections', 'insert');

      const res = await adminFetch('/api/admin/homepage/merchandising', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: payload }),
        cache: 'no-store',
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string; error?: string };

      if (!res.ok || !j.ok) {
        const code = j.code as string | undefined;
        const err = new Error('save_failed') as Error & { code?: string };
        if (code) err.code = code;
        throw err;
      }

      showMessage('Homepage settings updated.');
    } catch (saveError) {
      const code = (saveError as { code?: string } | null)?.code;
      if (code === '42P01') {
        setError('homepage_sections table is missing. Run the SQL migration first.');
      } else if (code === '42703') {
        setError('homepage_sections is missing advanced columns. Run the SQL migration, then try again.');
      } else {
        setError('Failed to save homepage settings. Check your columns/policies and try again.');
      }
    } finally {
      setHomepageSaving(false);
    }
  }

  function addHeroSlide() {
    setHeroSlidesDraft((current) => [...current, { ...emptyHeroSlideDraft, sortOrder: current.length }]);
  }

  function removeHeroSlide(index: number) {
    setHeroSlidesDraft((current) => {
      if (current.length <= 1) return current;
      return current.filter((_, itemIndex) => itemIndex !== index).map((slide, itemIndex) => ({ ...slide, sortOrder: itemIndex }));
    });
  }

  function moveHeroSlide(index: number, direction: 'up' | 'down') {
    setHeroSlidesDraft((current) => {
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((slide, itemIndex) => ({ ...slide, sortOrder: itemIndex }));
    });
  }

  function addCmsSection() {
    setCmsSectionsDraft((current) => [
      ...current,
      { ...emptyCmsSectionDraft, sortOrder: current.length },
    ]);
  }

  function removeCmsSection(index: number) {
    setCmsSectionsDraft((current) => (
      current
        .filter((_, itemIndex) => itemIndex !== index)
        .map((item, itemIndex) => ({ ...item, sortOrder: itemIndex }))
    ));
  }

  function moveCmsSection(index: number, direction: 'up' | 'down') {
    setCmsSectionsDraft((current) => {
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex }));
    });
  }

  async function handleSaveCmsSections() {
    setHomepageSaving(true);
    setError('');
    try {
      const payload = cmsSectionsDraft.map((section, index) => ({
        section_key: section.sectionType,
        section_type: section.sectionType,
        type: section.sectionType,
        title: section.title.trim() || null,
        title_ar: section.titleAr.trim() || null,
        subtitle: section.subtitle.trim() || null,
        subtitle_ar: section.subtitleAr.trim() || null,
        source_type: section.sourceType.trim() || null,
        source_value: section.sourceValue.trim() || null,
        limit_count: Number.isFinite(section.limitCount) ? Math.max(1, Math.floor(section.limitCount)) : 8,
        is_active: section.isActive,
        sort_order: index,
        metadata: {},
      }));

      await assertAdminWriteAccess('homepage_sections', 'delete');
      await assertAdminWriteAccess('homepage_sections', 'insert');

      await adminApiJson('/api/admin/homepage/cms', {
        method: 'POST',
        body: JSON.stringify({ rows: payload }),
      });

      showMessage(language === 'ar' ? 'تم حفظ أقسام الصفحة الرئيسية.' : 'Homepage section engine saved.');
    } catch (cmsError) {
      setError(cmsError instanceof Error ? cmsError.message : 'Failed to save homepage sections.');
    } finally {
      setHomepageSaving(false);
    }
  }

  async function uploadMerchandisingImage(file: File, fieldId: string, onDone: (url: string) => void) {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Unsupported image type. Use JPG, PNG, or WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image is too large. Max size is 5MB.');
      return;
    }
    setUploadingImageField(fieldId);
    setError('');

    try {
      await assertAdminWriteAccess('storage.public-assets', 'upload');
      const form = new FormData();
      form.append('file', file);
      const res = await adminFetch('/api/admin/merchandising-image', { method: 'POST', body: form });
      const text = await res.text();
      let data: { ok?: boolean; publicUrl?: string; error?: string } = {};
      try {
        data = text ? JSON.parse(text) as typeof data : {};
      } catch {
        throw new Error('Invalid server response.');
      }
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Upload failed.');
      }
      if (!data.publicUrl) throw new Error('Unable to generate public image URL.');
      onDone(data.publicUrl);
      showMessage('Image uploaded.');
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Failed to upload image.';
      setError(message.includes('Bucket not found') || message.includes('not found')
        ? 'Storage bucket "public-assets" is missing. Create it and add upload/read policies first.'
        : message);
    } finally {
      setUploadingImageField('');
    }
  }

  async function handleContactStatus(messageId: string, status: 'new' | 'read' | 'resolved') {
    try {
      await assertAdminWriteAccess('contact_messages', 'update');
      await adminApiJson(`/api/admin/contact-messages/${encodeURIComponent(messageId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setContactMessages((current) => current.map((item) => (
        item.id === messageId ? { ...item, status } : item
      )));
      showMessage('Contact message status updated.');
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Failed to update contact message status.');
    }
  }

  const Sidebar = (
    <div className="flex h-full flex-col bg-gray-950 text-gray-300">
      <div className="flex items-center gap-3 border-b border-white/10 p-5">
        <HomexLogo tone="light" className="text-[1.75rem]" />
        <p className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-gray-300">Admin</p>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        {([
          { group: adminUiLanguage === 'ar' ? 'لوحة التحكم' : 'Dashboard', items: navItems.filter((item) => item.label === 'Dashboard') },
          { group: adminUiLanguage === 'ar' ? 'الكتالوج' : 'Catalog', items: navItems.filter((item) => (SHOW_DEV_IMPORT_META && item.label === 'Import') || ['Products', 'Categories', 'Inventory', 'Bundles', 'Reviews'].includes(item.label)) },
          { group: adminUiLanguage === 'ar' ? 'التسعير' : 'Pricing', items: navItems.filter((item) => item.label === 'Offers') },
          { group: adminUiLanguage === 'ar' ? 'الطلبات' : 'Orders', items: navItems.filter((item) => ['Orders', 'Customers', 'Contacts'].includes(item.label)) },
          { group: adminUiLanguage === 'ar' ? 'واجهة المتجر' : 'Storefront', items: navItems.filter((item) => ['Homepage'].includes(item.label)) },
          { group: adminUiLanguage === 'ar' ? 'الإعدادات' : 'Settings', items: SHOW_ADMIN_SETTINGS_PREVIEW ? navItems.filter((item) => ['Settings'].includes(item.label)) : [] },
        ] as { group: string; items: typeof navItems }[]).filter(({ items }) => items.length > 0).map(({ group, items }) => (
          <div key={group} className="mb-3">
            <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-gray-600">{group}</p>
            {items.map(({ icon: Icon, label, labelAr, ...rest }) => (
              <button
                key={label}
                onClick={() => {
                  setActive(label);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm font-bold transition ${active === label || (label === 'Offers' && active === 'Static Price Comparisons') ? 'bg-brand-600 text-white' : 'hover:bg-white/10 hover:text-white'}`}
              >
                <Icon size={16} />
                {adminUiLanguage === 'ar' ? labelAr : ((rest as { display?: string }).display ?? label)}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/10 p-4">
        <InstallAdminApp ar={adminUiLanguage === 'ar'} />
        <button
          type="button"
          onClick={() => {
            void (async () => {
              await fetch('/api/admin-logout', { method: 'POST' });
              router.replace(adminLoginPublicPath());
              router.refresh();
            })();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-gray-400 hover:bg-white/10 hover:text-white"
        >
          <LogOut size={16} /> {adminUiLanguage === 'ar' ? 'تسجيل الخروج' : 'Sign out'}
        </button>
        <p className="mt-3 text-center text-[10px] text-gray-700">Powered by Ivori Digitals</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-slate-100 md:flex" dir={adminUiLanguage === 'ar' ? 'rtl' : 'ltr'}>
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 self-start md:block lg:w-64 supports-[height:100dvh]:h-dvh">{Sidebar}</aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={adminUiLanguage === 'ar' ? 'القائمة' : 'Navigation'}>
          <button type="button" tabIndex={-1} className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar backdrop" />
          <aside className={`absolute inset-y-0 w-[min(18rem,85vw)] shadow-2xl ${adminUiLanguage === 'ar' ? 'right-0' : 'left-0'}`}>
            <button ref={drawerCloseRef} type="button" aria-label={adminUiLanguage === 'ar' ? 'إغلاق القائمة' : 'Close navigation'} onClick={() => setSidebarOpen(false)} className={`absolute top-4 z-10 rounded bg-white/10 p-1 text-white ${adminUiLanguage === 'ar' ? 'left-4' : 'right-4'}`}><X size={18} /></button>
            {Sidebar}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button ref={menuButtonRef} type="button" onClick={() => setSidebarOpen(true)} aria-expanded={sidebarOpen} aria-label={adminUiLanguage === 'ar' ? 'فتح القائمة' : 'Open navigation'} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 md:hidden"><Menu size={18} aria-hidden /></button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-gray-950">{title}</h1>
                <p className="text-[11px] font-medium text-gray-500">homeX admin</p>
              </div>
            </div>
            <div className="relative hidden min-w-0 max-w-md flex-1 items-center rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 lg:flex">
              <Search size={16} className="text-gray-400" />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSearchFocusIndex(0);
                }}
                className="w-full bg-transparent px-2 text-sm outline-none"
                placeholder={adminUiLanguage === 'ar' ? 'ابحث في المنتجات والطلبات والرسائل...' : 'Search products, orders, contacts...'}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 120)}
                onKeyDown={(event) => {
                  if (!searchOpen || flatSearchResults.length === 0) return;
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSearchFocusIndex((current) => (current + 1) % flatSearchResults.length);
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSearchFocusIndex((current) => (current - 1 + flatSearchResults.length) % flatSearchResults.length);
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    const selected = flatSearchResults[searchFocusIndex];
                    if (!selected) return;
                    setActive(selected.section);
                    if (selected.section === 'Products') setProductSearch(selected.title);
                    setSearch(selected.title);
                    setSearchOpen(false);
                  }
                }}
              />
              {searchOpen && globalSearchResults.length > 0 && (
                <div className="absolute start-0 top-[calc(100%+0.4rem)] z-40 w-[min(640px,calc(100vw-20rem))] min-w-full rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
                  {groupedSearchResults.map(({ group, items }) => {
                    return (
                      <div key={group} className="mb-1 last:mb-0">
                        <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">{group}</p>
                        {items.map((item) => {
                          const globalIndex = flatSearchResults.findIndex((entry) => entry.id === item.id && entry.group === item.group);
                          const isFocused = globalIndex === searchFocusIndex;
                          return (
                          <button
                            key={`${group}-${item.id}`}
                            type="button"
                            onMouseDown={(event) => {
                              event.preventDefault();
                              setActive(item.section);
                              if (item.section === 'Products') setProductSearch(item.title);
                              setSearch(item.title);
                              setSearchOpen(false);
                            }}
                            className={`w-full rounded-md px-2 py-1.5 text-left ${isFocused ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
                          >
                            <p className="text-xs font-semibold text-gray-900">{renderSearchHighlight(item.title, search)}</p>
                            <p className="truncate text-[11px] text-gray-500">{item.subtitle}</p>
                          </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center rounded-lg border border-gray-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setAdminUiLanguage('en')}
                className={`rounded px-2 py-1 text-xs font-bold ${adminUiLanguage === 'en' ? 'bg-gray-950 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setAdminUiLanguage('ar')}
                className={`rounded px-2 py-1 text-xs font-bold ${adminUiLanguage === 'ar' ? 'bg-gray-950 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                AR
              </button>
            </div>
            <AdminNotificationBell alerts={adminAlerts} ar={adminUiLanguage === 'ar'} onOpen={openAlert} />
            </div>
          </div>
        </header>

        <main className="animate-soft-fade mx-auto w-full max-w-[1400px] min-w-0 space-y-5 p-3 sm:p-4 md:p-5">
          {message && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
              {message}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
              {error}
            </div>
          )}

          {loading && products.length === 0 && categories.length === 0 && orders.length === 0 ? (
            <section className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm font-semibold text-gray-500 shadow-sm">
              {adminUiLanguage === 'ar' ? 'جارٍ تحميل بيانات لوحة التحكم...' : 'Loading admin data...'}
            </section>
          ) : (
            <>
              {active === 'Dashboard' && (() => {
                const missingImageCount = products.filter((p) => !p.imageUrl).length;
                const missingDescCount = products.filter((p) => !p.description?.trim()).length;
                const featuredCount = products.filter((p) => p.featuredHomepage).length;
                const cancelledCount = orders.filter((o) => o.status === 'cancelled').length;
                const confirmedCount = orders.filter((o) => o.status === 'confirmed').length;
                return (
                <div className="space-y-5">

                  <DashboardOverview
                    ar={dashLang === 'ar'}
                    stats={productStats}
                    ordersTotal={orders.length}
                    ordersPending={pendingOrdersCount}
                    orderValue={totalSales}
                    alerts={adminAlerts}
                    onOpen={(section) => setActive(section as Section)}
                    onAlert={openAlert}
                  />

                  {SHOW_DEV_ACTION_CENTER ? (
                  <>
                  {/* Inventory intelligence */}
                  <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      {
                        key: 'out',
                        value: inventoryIntelCounts.out,
                        titleEn: 'Out of stock',
                        titleAr: 'نفد المخزون',
                        accent: 'border-l-red-500',
                        box: 'border-red-100 bg-red-50/40',
                      },
                      {
                        key: 'low',
                        value: inventoryIntelCounts.low,
                        titleEn: 'Low stock',
                        titleAr: 'مخزون منخفض',
                        accent: 'border-l-amber-500',
                        box: 'border-amber-100 bg-amber-50/50',
                      },
                      {
                        key: 'dead',
                        value: inventoryIntelCounts.dead,
                        titleEn: 'Dead stock candidates',
                        titleAr: 'مخزون راكد محتمل',
                        accent: 'border-l-gray-500',
                        box: 'border-gray-200 bg-gray-50',
                      },
                    ].map((card) => (
                      <div key={card.key} className={`rounded-lg border border-slate-200 border-l-4 ${card.accent} ${card.box} p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}>
                        <p className="text-[11px] font-semibold text-gray-600">{dashLang === 'ar' ? card.titleAr : card.titleEn}</p>
                        <p className="mt-1 text-2xl font-black text-gray-950" dir="ltr">{card.value}</p>
                        <button type="button" onClick={() => setActive('Products')} className="mt-2 text-xs font-bold text-brand-700 hover:underline">
                          {dashLang === 'ar' ? 'المنتجات ←' : 'Products →'}
                        </button>
                      </div>
                    ))}
                  </section>

                  {/* Product performance snapshot */}
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:shadow-md">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-black text-gray-950">{dashLang === 'ar' ? 'أداء المنتجات' : 'Product Performance'}</h2>
                      <button type="button" onClick={() => setActive('Products')} className="text-xs font-bold text-brand-700 hover:underline">
                        {dashLang === 'ar' ? 'كل المنتجات' : 'All products'}
                      </button>
                    </div>
                    {orderItemRows.length === 0 ? (
                      <p className="text-sm font-semibold text-gray-500">{dashLang === 'ar' ? 'لا بيانات بنود طلبات متاحة.' : 'No order line data available.'}</p>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="mb-2 text-[11px] font-semibold text-gray-500">{dashLang === 'ar' ? 'أفضل 5 مبيعاً' : 'Top 5 best sellers'}</p>
                          {bestSellerRows.length === 0 ? (
                            <p className="text-xs text-gray-500">{dashLang === 'ar' ? 'لا مبيعات بعد.' : 'No sales yet.'}</p>
                          ) : (
                            <ul className="space-y-2">
                              {bestSellerRows.map((row) => (
                                <li key={row.productId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm transition-colors hover:border-brand-100 hover:bg-brand-50/40">
                                  <span className="min-w-0 truncate font-semibold text-gray-800">{row.label}</span>
                                  <span className="shrink-0 text-xs font-black text-gray-600" dir="ltr">{row.unitsSold} u · {formatPrice(row.revenue, dashLang)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <p className="mb-2 text-[11px] font-semibold text-gray-500">{dashLang === 'ar' ? 'أبطأ 5 حركة' : 'Top 5 slow movers'}</p>
                          {slowMoverRows.length === 0 ? (
                            <p className="text-xs text-gray-500">{dashLang === 'ar' ? 'لا منتجات مطابقة القاعدة.' : 'No products match the slow-mover rule.'}</p>
                          ) : (
                            <ul className="space-y-2">
                              {slowMoverRows.map((row) => (
                                <li key={row.productId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm transition-colors hover:border-amber-100 hover:bg-amber-50/40">
                                  <span className="min-w-0 truncate font-semibold text-gray-800">{row.label}</span>
                                  <span className="shrink-0 text-xs font-black text-gray-600" dir="ltr">{row.unitsSold} u</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Action Center */}
                  <section className="rounded-xl border border-amber-200 bg-white shadow-sm ring-1 ring-amber-100/70">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-amber-50/60 px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                          <Bell size={16} />
                        </span>
                        <div>
                          <h2 className="text-sm font-black text-gray-950">{dashLang === 'ar' ? 'مركز الإجراءات' : 'Action Center'}</h2>
                          <p className="text-xs font-semibold text-amber-800">{dashLang === 'ar' ? 'أولويات تشغيلية تحتاج انتباه' : 'Operational priorities that need attention'}</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-1 text-xs font-black text-amber-900" dir="ltr">
                        {actionCenterItems.length}
                      </span>
                    </div>
                    <div className="space-y-2 p-4">
                      {actionCenterItems.length === 0 ? (
                        <p className="text-sm font-semibold text-green-700">{dashLang === 'ar' ? 'لا تنبيهات تشغيلية حالياً.' : 'No operational alerts right now.'}</p>
                      ) : (
                        actionCenterItems.map((item) => (
                          <div
                            key={item.id}
                            className={`rounded-lg border p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${
                              item.severity === 'critical'
                                ? 'border-red-200 bg-red-50'
                                : item.severity === 'warning'
                                  ? 'border-amber-200 bg-amber-50'
                                  : 'border-gray-200 bg-gray-50'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-black text-gray-950">
                                  {dashLang === 'ar' ? item.titleAr : item.titleEn}
                                  {typeof item.count === 'number' && (
                                    <span className="ms-2 rounded-full bg-white/80 px-2 py-0.5 text-xs font-black text-gray-700" dir="ltr">{item.count}</span>
                                  )}
                                </p>
                                <p className="mt-1 text-xs font-semibold text-gray-700">{dashLang === 'ar' ? item.bodyAr : item.bodyEn}</p>
                              </div>
                              {item.cta && (
                                <button type="button" onClick={() => setActive(item.cta!)} className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-800 transition active:scale-[0.98] hover:bg-gray-100">
                                  {dashLang === 'ar' ? item.ctaLabelAr : item.ctaLabelEn}
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  {/* Product + Homepage health row */}
                  <div className="grid gap-5 lg:grid-cols-2">

                    {/* Product health */}
                    <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
                      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                        <h2 className="text-sm font-black text-gray-950">Product Health</h2>
                        <button onClick={() => setActive('Products')} className="text-xs font-bold text-brand-700 hover:underline">Manage products →</button>
                      </div>
                      <div className="divide-y divide-gray-100">
                        {[
                          { label: 'Active offers', value: offersProducts.length, status: offersProducts.length > 0 ? 'ok' : 'warn' },
                          { label: 'Featured on homepage', value: featuredCount, status: featuredCount >= 4 ? 'ok' : 'warn' },
                          { label: 'Missing product images', value: missingImageCount, status: missingImageCount === 0 ? 'ok' : 'bad' },
                          { label: 'Missing descriptions', value: missingDescCount, status: missingDescCount === 0 ? 'ok' : 'warn' },
                          { label: 'Low stock (≤2)', value: lowStock.length, status: lowStock.length === 0 ? 'ok' : 'warn' },
                        ].map(({ label, value, status }) => (
                          <div key={label} className="flex items-center justify-between px-5 py-3">
                            <p className="text-sm font-semibold text-gray-700">{label}</p>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                              status === 'ok' ? 'bg-green-50 text-green-700' :
                              status === 'bad' ? 'bg-red-50 text-red-700' :
                              'bg-amber-50 text-amber-700'
                            }`}>{value}</span>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Low stock alert */}
                    <section className={`rounded-xl shadow-sm ${lowStock.length > 0 ? 'border border-amber-200 bg-amber-50' : 'border border-gray-200 bg-white'}`}>
                      <div className="flex items-center justify-between border-b border-amber-200 px-5 py-4">
                        <h2 className="text-sm font-black text-amber-900">Low Stock Alert</h2>
                        <button onClick={() => setActive('Inventory')} className="text-xs font-bold text-amber-700 hover:underline">Manage inventory →</button>
                      </div>
                      {lowStock.length === 0 ? (
                        <p className="px-5 py-4 text-sm font-semibold text-green-700">All products have sufficient stock.</p>
                      ) : (
                        <div className="divide-y divide-amber-100">
                          {lowStock.slice(0, 6).map((p) => (
                            <div key={p.id} className="flex items-center justify-between px-5 py-2.5">
                              <p className="truncate text-sm font-semibold text-gray-800">{p.name_en || p.name}</p>
                              <span className="ml-3 shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-black text-amber-800">{p.stockCount} left</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Audit checks */}
                  <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
                    <div className="flex items-center gap-2 border-b border-gray-200 px-5 py-4">
                      <AlertTriangle size={16} className={adminAuditIssues.length > 0 ? 'text-amber-600' : 'text-green-600'} />
                      <h2 className="text-sm font-black text-gray-950">Store Audit</h2>
                      {adminAuditIssues.length === 0 && (
                        <span className="ml-auto rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-bold text-green-700">All clear</span>
                      )}
                    </div>
                    <div className="space-y-2 p-4">
                      {adminAuditIssues.length === 0 ? (
                        <p className="text-sm font-semibold text-green-700">No critical issues detected. Store is ready to sell.</p>
                      ) : adminAuditIssues.map((issue) => (
                        <div key={issue.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                          <p className="text-sm font-black text-amber-900">{issue.label}</p>
                          <p className="mt-1 text-xs font-semibold text-amber-800">{issue.recommendation}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                  </>
                  ) : null}

                  {/* Recent Orders */}
                  <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                      <h2 className="text-sm font-black text-gray-950">{dashLang === 'ar' ? 'أحدث الطلبات' : 'Recent orders'}</h2>
                      <button onClick={() => setActive('Orders')} className="text-sm font-bold text-brand-700 hover:underline">{dashLang === 'ar' ? 'عرض الكل' : 'View all'}</button>
                    </div>
                    <RecentOrdersTable orders={orders.slice(0, 8)} dashLang={dashLang} />
                  </section>
                </div>
                );
              })()}

              {active === 'Orders' && (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'إدارة الطلبات' : 'Orders Management'}>
                  <OrdersTable
                    orders={allOrders}
                    savingIds={savingIds}
                    onStatusChange={handleOrderStatus}
                    onArchive={staffRole === 'owner' ? handleOrderArchive : undefined}
                    dashLang={dashLang}
                  />
                </ControlPanel>
              )}

              {active === 'Products' && (
                <>
                {SHOW_DEV_CLEANUP ? (
                  <CatalogQualitySection
                    language={language}
                    products={products}
                    setProducts={setProducts}
                    assertAdminWriteAccess={assertAdminWriteAccess}
                    openConfirmModal={openConfirmModal}
                    showMessage={showMessage}
                  />
                ) : null}
                <div className="mb-3 flex gap-1 rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold" role="tablist">
                  {(['list', 'csv'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="tab"
                      aria-selected={productsView === v}
                      onClick={() => setProductsView(v)}
                      className={`min-h-10 flex-1 rounded-lg px-3 ${productsView === v ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-slate-50'}`}
                    >
                      {v === 'list' ? (adminUiLanguage === 'ar' ? 'المنتجات' : 'Products') : (adminUiLanguage === 'ar' ? 'استيراد / تصدير' : 'Import / Export')}
                    </button>
                  ))}
                </div>
                {productsView === 'csv' ? (
                  <CatalogCsvPanel
                    ar={adminUiLanguage === 'ar'}
                    selectedIds={selectedProductIds}
                    collectFilteredIds={collectFilteredProductIds}
                    onImported={() => setCatalogReloadKey((k) => k + 1)}
                  />
                ) : (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'كل المنتجات' : 'All Products'}>
                  <div className="space-y-4 border-b border-slate-200 bg-white p-4">
                    {catalogLoadError ? (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800" role="alert">
                        {dashLang === 'ar' ? 'تعذر تحميل المنتجات من الخادم: ' : 'Could not load products from server: '}
                        {catalogLoadError}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-gray-500">
                              {dashLang === 'ar' ? 'نتائج الخادم' : 'Server results'}
                              {`: ${catalogServerTotal.toLocaleString()}`}{' '}
                              <span className="text-xs font-semibold text-gray-400">
                                ({dashLang === 'ar' ? `معاينة لوحة التحكم: ${products.length}` : `dashboard preview rows: ${products.length}`})
                              </span>
                            </p>
                            <p className="text-xs font-semibold text-gray-400">
                              {dashLang === 'ar'
                                ? 'بحث بالعربية/الإنجليزية عبر لوحة تحكم المنتجات (ترقيم وتحديث).'
                                : 'Arabic/English-aware search runs on the catalog API (paginated).'}
                              {catalogLoading ? ` ${dashLang === 'ar' ? ' …جاري التحميل' : ' …loading'}` : ''}
                            </p>
                          </div>
                      <button onClick={openAddForm} className="btn-primary">
                        <Plus size={15} /> {tx('Add Product', 'Add Product')}
                      </button>
                    </div>

                    <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-2 xl:grid-cols-4">
                      <label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm xl:col-span-2">
                        <Search size={15} className="text-gray-400" />
                        <input
                          value={productSearch}
                          onChange={(event) => setProductSearch(event.target.value)}
                          className="w-full bg-transparent text-sm outline-none"
                          placeholder={dashLang === 'ar'
                            ? 'بحث بالاسم (عربي/إنجليزي)، الماركة، التصنيف، الموديل، SKU، أو المعرف…'
                            : 'Search names (AR/EN), brand, category, model, SKU, or product id…'}
                        />
                      </label>
                      <select value={productCategoryFilter} onChange={(event) => { setProductCategoryFilter(event.target.value); setProductPage(1); }} className="input-base py-2 text-sm">
                        <option value="all">{dashLang === 'ar' ? 'كل الأقسام' : 'All categories'}</option>
                        {productCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                      <select
                        value={catalogStatusFilter}
                        onChange={(event) => { setCatalogStatusFilter(event.target.value as AdminCatalogStatusFilter); setProductPage(1); }}
                        className="input-base py-2 text-sm"
                      >
                        <option value="all">{dashLang === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
                        <option value="public_live">{dashLang === 'ar' ? 'معروض للجمهور' : 'Public live (approx.)'}</option>
                        <option value="needs_approval">{dashLang === 'ar' ? 'يحتاج موافقة' : 'Needs approval'}</option>
                        <option value="missing_image">{dashLang === 'ar' ? 'بدون صورة' : 'Missing image'}</option>
                        <option value="missing_price">{dashLang === 'ar' ? 'بدون سعر' : 'Missing price'}</option>
                        <option value="archived_hidden">{dashLang === 'ar' ? 'مخفي / غير نشط' : 'Archived/hidden'}</option>
                      </select>
                      <select value={productBrandFilter} onChange={(event) => { setProductBrandFilter(event.target.value); setProductPage(1); }} className="input-base py-2 text-sm">
                        <option value="all">{dashLang === 'ar' ? 'كل الماركات' : 'All brands'}</option>
                        {productBrandsList.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                      {(productSearch || productCategoryFilter !== 'all' || productBrandFilter !== 'all' || catalogStatusFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setProductSearch('');
                            setProductCategoryFilter('all');
                            setProductBrandFilter('all');
                            setCatalogStatusFilter('all');
                            setCatalogSearchDebounced('');
                            setProductPage(1);
                          }}
                          className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
                        >
                          {dashLang === 'ar' ? 'إعادة تعيين المرشحات' : 'Reset filters'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setProductsView('csv')}
                        className="ms-auto flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 transition-colors active:scale-[0.98] hover:bg-brand-100 xl:col-span-1"
                        title={dashLang === 'ar' ? 'تصدير المنتجات المطابقة (كل الصفوف)' : 'Export all rows matching filters'}
                      >
                        ↓ {dashLang === 'ar' ? 'تصدير CSV' : 'Export CSV'}
                        <span className="rounded-full bg-brand-700 px-1.5 py-0.5 text-[9px] font-black text-white" title={dashLang === 'ar' ? 'عدد النتائج المطابقة' : 'Matching row count'}>
                          {catalogServerTotal > 9999 ? `${Math.round(catalogServerTotal / 1000)}k` : catalogServerTotal}
                        </span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-black text-gray-900">{dashLang === 'ar' ? 'إجراءات جماعية' : 'Bulk actions'}</p>
                          <p className="text-xs font-semibold text-gray-500">{selectedProductIds.length} selected</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button onClick={() => void handleBulkSetActive(true)} disabled={selectedProductIds.length === 0} className="btn-outline px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60">Activate selected</button>
                          <button onClick={() => void handleBulkSetActive(false)} disabled={selectedProductIds.length === 0} className="btn-outline px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60">Deactivate selected</button>
                          <button onClick={() => void handleBulkMarkOffer()} disabled={selectedProductIds.length === 0} className="btn-outline px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60">Mark offer (with market price)</button>
                          <button onClick={() => void handleBulkDeleteProducts()} disabled={selectedProductIds.length === 0} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60">Delete selected</button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="border-b border-amber-100 bg-amber-50/60 px-4 py-3">
                    {SHOW_DEV_UPLOAD_TOOLS ? (
                      <div
                        className={`mb-3 rounded-lg border-2 border-dashed p-3 ${bulkImageUploading ? 'border-brand-400 bg-brand-50' : 'border-amber-300 bg-white'}`}
                        onDragOver={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          void handleBulkImageDrop(event.dataTransfer.files);
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-gray-700">
                            {dashLang === 'ar' ? 'رفع جماعي بالاسم (brand-model.webp)' : 'Bulk image upload by filename (brand-model.webp)'}
                          </p>
                          <label className="btn-outline cursor-pointer px-2 py-1 text-xs">
                            <input
                              type="file"
                              multiple
                              accept="image/webp,.webp"
                              className="hidden"
                              onChange={(event) => {
                                if (!event.target.files?.length) return;
                                void handleBulkImageDrop(event.target.files);
                              }}
                            />
                            {bulkImageUploading ? 'Uploading…' : 'Choose files'}
                          </label>
                        </div>
                      </div>
                    ) : null}
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={16} className="text-amber-700" />
                      <p className="text-sm font-bold text-amber-800">Low stock helper (stock ≤ 2): {lowStockProducts.length}</p>
                    </div>
                    {lowStockProducts.length > 0 ? (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {lowStockProducts.slice(0, 9).map((product) => (
                          <div key={product.id} className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2 shadow-sm">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-gray-900">{product.name_en || product.name}</p>
                              <p className="text-xs font-semibold text-gray-500">{product.stockCount} in stock</p>
                            </div>
                            <button onClick={() => void handleStockAdjust(product, -1)} disabled={savingIds.includes(product.id)} className="btn-outline px-2 py-1 text-xs">-</button>
                            <button onClick={() => void handleStockAdjust(product, 1)} disabled={savingIds.includes(product.id)} className="btn-outline px-2 py-1 text-xs">+</button>
                            <button onClick={() => void handleRestock(product)} disabled={savingIds.includes(product.id)} className="btn-outline px-2 py-1 text-xs">Update</button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs font-semibold text-amber-700">No products currently at low-stock threshold.</p>
                    )}
                  </div>
                  <div className="max-w-full overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-gray-500">
                        <tr>
                          <th className="w-10 px-3 py-3 text-start">
                            {pagedProducts.length > 0 ? (
                              <input
                                type="checkbox"
                                checked={allFilteredSelected}
                                onChange={toggleSelectAllFiltered}
                                className="h-4 w-4 rounded border-gray-300"
                                aria-label={dashLang === 'ar' ? 'تحديد كل منتجات الصفحة الحالية' : 'Select all products on current page'}
                              />
                            ) : null}
                          </th>
                          {[
                            { en: 'Product', ar: 'المنتج' },
                            { en: 'Category', ar: 'القسم' },
                            { en: 'Selling price', ar: 'سعر البيع' },
                            { en: 'Stock', ar: 'المخزون' },
                            { en: 'Status', ar: 'الحالة' },
                            { en: 'Actions', ar: 'إجراءات' },
                          ].map((head) => (
                            <th key={head.en} className="px-3 py-3 text-start font-black">{dashLang === 'ar' ? head.ar : head.en}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pagedProducts.map((product) => {
                          const published = product.visible !== false && product.clientApproved !== false;
                          const draft = product.clientApproved === false;
                          const hasPrice = Number(product.priceEGP || 0) > 0;
                          const expanded = expandedProductId === product.id;
                          const units = productSalesById.get(product.id)?.unitsSold ?? 0;
                          const pres = stockIntelPresentation(deriveStockIntelKind(product, units), dashLang === 'ar');
                          return (
                          <Fragment key={product.id}>
                          <tr className={product.visible === false ? 'bg-slate-50/70' : 'transition-colors hover:bg-brand-50/30'}>
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={selectedProductIds.includes(product.id)}
                                onChange={() => toggleProductSelection(product.id)}
                                className="h-4 w-4 rounded border-gray-300"
                                aria-label={`Select ${product.name_en || product.name}`}
                              />
                            </td>
                            <td className="max-w-[320px] px-3 py-2.5">
                              <div className="flex items-center gap-3">
                                {product.imageUrl ? (
                                  <SafeImage
                                    src={product.imageUrl}
                                    alt={product.name_en || product.name || 'Product image'}
                                    className="h-10 w-10 shrink-0 rounded-md bg-white object-contain"
                                    loading="lazy"
                                  />
                                ) : (
                                  <ProductVisual icon={product.icon} imageUrl={product.imageUrl} size="sm" label="" className="h-10 w-10 shrink-0 rounded-md" />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-gray-950" title={product.name_en || product.name}>{language === 'ar' ? (product.name_ar || product.name) : (product.name_en || product.name)}</p>
                                  <p className="truncate text-xs text-gray-500">{[product.brand, product.model].filter(Boolean).join(' · ') || (dashLang === 'ar' ? 'بدون ماركة' : 'No brand')}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-gray-600">{language === 'ar' ? (product.categoryAr || product.category) : product.category}</td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              {hasPrice
                                ? <span className="font-black text-gray-950">{formatPrice(product.priceEGP, language)}</span>
                                : <span className="text-xs font-bold text-amber-700">{dashLang === 'ar' ? 'محتاج سعر' : 'Needs price'}</span>}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1">
                                <button onClick={() => void handleStockAdjust(product, -1)} disabled={savingIds.includes(product.id)} className="btn-outline h-7 w-7 justify-center p-0 text-xs" aria-label={dashLang === 'ar' ? 'تقليل المخزون' : 'Decrease stock'}>-</button>
                                <span className="min-w-[2ch] text-center font-semibold text-gray-800" dir="ltr">{product.stockCount}</span>
                                <button onClick={() => void handleStockAdjust(product, 1)} disabled={savingIds.includes(product.id)} className="btn-outline h-7 w-7 justify-center p-0 text-xs" aria-label={dashLang === 'ar' ? 'زيادة المخزون' : 'Increase stock'}>+</button>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold leading-none ${published ? 'bg-green-50 text-green-700' : draft ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>
                                {published ? (dashLang === 'ar' ? 'منشور' : 'Published') : draft ? (dashLang === 'ar' ? 'مسودة' : 'Draft') : (dashLang === 'ar' ? 'مخفي' : 'Hidden')}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-0.5">
                                <button onClick={() => void openEditForm(product)} className="rounded p-2 text-blue-600 hover:bg-blue-50" title={dashLang === 'ar' ? 'تعديل' : 'Edit'} aria-label={dashLang === 'ar' ? 'تعديل' : 'Edit'}><Pencil size={15} /></button>
                                <button onClick={() => void handleToggleProduct(product)} className="rounded p-2 text-gray-700 hover:bg-gray-100" title={dashLang === 'ar' ? 'إظهار / إخفاء' : 'Show / hide'} aria-label={dashLang === 'ar' ? 'إظهار / إخفاء' : 'Show / hide'} disabled={savingIds.includes(product.id)}>
                                  {product.visible === false ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                                <button onClick={() => void handleDeleteProduct(product)} className="rounded p-2 text-red-600 hover:bg-red-50" title={dashLang === 'ar' ? 'حذف' : 'Delete'} aria-label={dashLang === 'ar' ? 'حذف' : 'Delete'}><Trash2 size={15} /></button>
                                <button type="button" onClick={() => setExpandedProductId(expanded ? null : product.id)} aria-expanded={expanded} className="rounded px-2 py-1 text-xs font-bold text-gray-600 hover:bg-gray-100">
                                  {expanded ? (dashLang === 'ar' ? 'أقل' : 'Less') : (dashLang === 'ar' ? 'تفاصيل' : 'Details')}
                                </button>
                              </div>
                            </td>
                          </tr>
                          {expanded ? (
                            <tr className="bg-slate-50/60">
                              <td />
                              <td colSpan={6} className="px-3 pb-3 pt-1">
                                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-600">
                                  <div><dt className="inline font-semibold">SKU: </dt><dd className="inline" dir="ltr">{product.sku || '—'}</dd></div>
                                  <div><dt className="inline font-semibold">{dashLang === 'ar' ? 'الموافقة: ' : 'Approval: '}</dt><dd className="inline">{product.clientApproved ? (dashLang === 'ar' ? 'معتمد' : 'approved') : (dashLang === 'ar' ? 'في الانتظار' : 'pending')}</dd></div>
                                  <div><dt className="inline font-semibold">{dashLang === 'ar' ? 'المخزون: ' : 'Inventory: '}</dt><dd className="inline">{pres.text}</dd></div>
                                  <div><dt className="inline font-semibold">{dashLang === 'ar' ? 'خيارات: ' : 'Variants: '}</dt><dd className="inline">{product.hasVariants ? (dashLang === 'ar' ? 'نعم' : 'yes') : (dashLang === 'ar' ? 'لا' : 'single')}</dd></div>
                                  {product.featuredHomepage ? <div className="font-semibold text-brand-700">{dashLang === 'ar' ? 'مميز في الرئيسية' : 'Homepage featured'}</div> : null}
                                  {SHOW_DEV_IMPORT_META ? <div><dt className="inline font-semibold">expected: </dt><dd className="inline">{product.expectedLocalFilename || buildExpectedImageFilename(product)}</dd></div> : null}
                                </dl>
                                {SHOW_DEV_UPLOAD_TOOLS || SHOW_DEV_APPROVAL_TOOLS ? (
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    {SHOW_DEV_UPLOAD_TOOLS ? (
                                      <label className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100">
                                        Upload image
                                        <input
                                          type="file"
                                          accept="image/webp,.webp"
                                          className="hidden"
                                          onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (!file) return;
                                            void uploadProductImageFile(product, file);
                                          }}
                                        />
                                      </label>
                                    ) : null}
                                    {SHOW_DEV_APPROVAL_TOOLS ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleClientApproveProduct(product, !product.clientApproved)}
                                        className={`rounded px-2 py-1 text-xs font-bold ${product.clientApproved ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'}`}
                                      >
                                        {product.clientApproved ? 'Unapprove' : 'Approve'}
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}
                              </td>
                            </tr>
                          ) : null}
                          </Fragment>
                          );
                        })}
                        {pagedProducts.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-sm font-semibold text-gray-500">
                              {language === 'ar' ? 'لا توجد منتجات مطابقة.' : 'No products matched your filters.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-xs font-semibold text-gray-600">
                    <span>
                      {totalFilteredProducts === 0
                        ? 'Showing 0-0 of 0'
                        : `Showing ${(currentProductPage - 1) * ADMIN_PRODUCTS_PREVIEW_LIMIT + 1}-${Math.min(currentProductPage * ADMIN_PRODUCTS_PREVIEW_LIMIT, totalFilteredProducts)} of ${totalFilteredProducts}`}
                    </span>
                    <span>{`Page ${currentProductPage} / ${totalProductPages}`}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                        disabled={currentProductPage <= 1}
                        className="btn-outline px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductPage((p) => Math.min(totalProductPages, p + 1))}
                        disabled={currentProductPage >= totalProductPages}
                        className="btn-outline px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </ControlPanel>
                )}
                </>
              )}

              {active === 'Import' && SHOW_DEV_IMPORT_META && (
                <div className="space-y-6">
                  <CatalogImportSection
                    language={language}
                    products={products}
                    assertAdminWriteAccess={assertAdminWriteAccess}
                    onProductsAdded={(newProducts) => setProducts((prev) => [...prev, ...newProducts])}
                    showMessage={showMessage}
                  />
                  <ImportSection
                    categories={categories}
                    language={language}
                    assertAdminWriteAccess={assertAdminWriteAccess}
                    onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat])}
                    onProductsAdded={(newProducts) => setProducts((prev) => [...prev, ...newProducts])}
                    showMessage={showMessage}
                  />
                </div>
              )}

              {active === 'Categories' && (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'الأقسام' : 'Categories'}>
                  <div className="p-4">
                    <CategoriesPanel ar={adminUiLanguage === 'ar'} />
                  </div>
                </ControlPanel>
              )}

              {active === 'Bundles' && (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'حزم المنتجات' : 'Product bundles'}>
                  <div className="p-4">
                    <AdminBundlesPanel dashLang={dashLang} />
                  </div>
                </ControlPanel>
              )}

              {active === 'Inventory' && (
                <div className="grid gap-6 xl:grid-cols-2">
                  <LowStockWidget
                    ar={dashLang === 'ar'}
                    onOpenProduct={(sku) => { setProductSearch(sku); setProductsView('list'); setActive('Products'); }}
                  />
                  <InventoryPanel title="Low stock items" items={lowStock} savingIds={savingIds} onAdjust={handleStockAdjust} onRestock={handleRestock} />
                  <InventoryPanel title="Out of stock" items={outOfStock} savingIds={savingIds} onAdjust={handleStockAdjust} onRestock={handleRestock} />
                </div>
              )}

              {active === 'Customers' && (
                <ControlPanel title={dashLang === 'ar' ? 'العملاء' : 'Customers'}>
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 p-4">
                    <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm">
                      <Search size={15} className="text-gray-400" />
                      <input
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        className="w-full bg-transparent text-sm outline-none"
                        placeholder={dashLang === 'ar' ? 'بحث بالاسم أو الهاتف أو البريد أو المدينة…' : 'Search name, phone, email, city…'}
                      />
                    </label>
                    <select value={customerSort} onChange={(e) => setCustomerSort(e.target.value as 'spend' | 'orders' | 'latest')} className="input-base w-auto min-w-[160px] py-2 text-sm">
                      <option value="spend">{dashLang === 'ar' ? 'أعلى إنفاقاً' : 'Highest spend'}</option>
                      <option value="orders">{dashLang === 'ar' ? 'أكثر طلبات' : 'Most orders'}</option>
                      <option value="latest">{dashLang === 'ar' ? 'أحدث طلب' : 'Latest order'}</option>
                    </select>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[920px] text-sm" dir={dashLang === 'ar' ? 'rtl' : 'ltr'}>
                      <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-gray-500">
                        <tr>
                          {(dashLang === 'ar'
                            ? ['العميل', 'الهاتف', 'البريد', 'المدينة', 'الطلبات', 'الإنفاق', 'آخر طلب', 'ملاحظة']
                            : ['Customer', 'Phone', 'Email', 'City', 'Orders', 'Total spend', 'Last order', 'Risk']
                          ).map((head) => <th key={head} className="px-4 py-3 text-start font-black">{head}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredCustomerProfiles.map((customer) => {
                          const cancelRate = customer.ordersCount > 0 ? customer.cancelledCount / customer.ordersCount : 0;
                          const riskHigh = customer.ordersCount >= 2 && cancelRate >= 0.34;
                          return (
                            <tr key={customer.groupKey} className="transition-colors hover:bg-brand-50/30">
                              <td className="px-4 py-3 font-semibold text-gray-900">{customer.name}</td>
                              <td className="px-4 py-3 font-semibold text-gray-700" dir="ltr">{customer.phone || '—'}</td>
                              <td className="max-w-[160px] truncate px-4 py-3 text-gray-600" dir="ltr">{customer.email || '—'}</td>
                              <td className="px-4 py-3 text-gray-600">{customer.city || '—'}</td>
                              <td className="px-4 py-3 font-semibold text-gray-800" dir="ltr">{customer.ordersCount}</td>
                              <td className="px-4 py-3 font-black text-gray-950" dir="ltr">{formatPrice(customer.totalSpent, dashLang)}</td>
                              <td className="px-4 py-3 text-xs text-gray-500" dir="ltr">
                                {customer.lastOrderAt
                                  ? new Date(customer.lastOrderAt).toLocaleDateString(dashLang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                                  : '—'}
                              </td>
                              <td className="px-4 py-3">
                                {riskHigh
                                  ? (
                                    <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-black leading-none text-red-800 shadow-sm">
                                      {dashLang === 'ar' ? 'إلغاء متكرر' : 'High cancellations'}
                                    </span>
                                  )
                                  : (
                                    <span className="text-xs text-gray-400">—</span>
                                  )}
                              </td>
                            </tr>
                          );
                        })}
                        {filteredCustomerProfiles.length === 0 && (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-sm font-semibold text-gray-500">
                              {orders.length === 0
                                ? (dashLang === 'ar' ? 'لا توجد طلبات لاستخراج العملاء.' : 'No orders to derive customers from.')
                                : (dashLang === 'ar' ? 'لا نتائج مطابقة للبحث.' : 'No customers match your search.')}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </ControlPanel>
              )}

              {active === 'Contacts' && (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'رسائل التواصل' : 'Contact Messages'}>
                  <div className="space-y-3 p-4">
                    <p className="text-xs font-semibold text-gray-500">
                      {adminUiLanguage === 'ar'
                        ? 'رسائل نموذج التواصل من واجهة المتجر.'
                        : 'Messages submitted from the storefront contact form.'}
                    </p>
                    {contactMessages.length === 0 ? (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-gray-600">
                        {adminUiLanguage === 'ar' ? 'لا توجد رسائل حتى الآن.' : 'No contact messages yet.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[980px] text-sm">
                          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                              {['Name', 'Phone / Email', 'Subject', 'Message', 'Status', 'Created'].map((head) => (
                                <th key={head} className="px-3 py-2 text-left font-bold">{head}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {contactMessages.map((item) => (
                              <tr key={item.id} className="border-t border-slate-100 align-top">
                                <td className="px-3 py-2.5 font-semibold text-gray-900">{item.name || '—'}</td>
                                <td className="px-3 py-2.5 text-xs text-gray-600">
                                  <p dir="ltr">{item.phone || '—'}</p>
                                  <p dir="ltr">{item.email || '—'}</p>
                                </td>
                                <td className="px-3 py-2.5 text-gray-800">{item.subject || '—'}</td>
                                <td className="max-w-[320px] px-3 py-2.5 text-gray-700">
                                  <p className="line-clamp-2">{item.message || '—'}</p>
                                </td>
                                <td className="px-3 py-2.5">
                                  <select
                                    value={item.status}
                                    onChange={(event) => void handleContactStatus(item.id, event.target.value as 'new' | 'read' | 'resolved')}
                                    className="input-base py-1.5 text-xs"
                                  >
                                    <option value="new">new</option>
                                    <option value="read">read</option>
                                    <option value="resolved">resolved</option>
                                  </select>
                                </td>
                                <td className="px-3 py-2.5 text-xs text-gray-500">
                                  {item.createdAt ? new Date(item.createdAt).toLocaleString('en-GB') : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </ControlPanel>
              )}

              {(active === 'Offers' || active === 'Static Price Comparisons') && (
                <ControlPanel title={adminUiLanguage === 'ar' ? 'العروض والأسعار' : 'Offers & Pricing'}>
                  <div className="p-4">
                    <OffersPricingPanel ar={adminUiLanguage === 'ar'} />
                  </div>
                </ControlPanel>
              )}

              {active === 'Reviews' && (
                <ControlPanel title={language === 'ar' ? 'تقييمات المنتجات' : 'Product Reviews'}>
                  <div className="flex items-center justify-between border-b border-gray-100 p-4">
                    <p className="text-sm font-semibold text-gray-500">
                      {reviews.length} {language === 'ar' ? 'تقييم' : 'reviews'}
                      {' · '}
                      {reviews.filter((r) => !r.isApproved).length} {language === 'ar' ? 'في الانتظار' : 'pending'}
                    </p>
                  </div>
                  {reviews.length === 0 ? (
                    <div className="p-10 text-center">
                      <Star size={28} className="mx-auto mb-3 text-gray-300" />
                      <p className="font-bold text-gray-800">{language === 'ar' ? 'لا توجد تقييمات بعد.' : 'No reviews yet.'}</p>
                      <p className="mt-1 text-sm text-gray-500">{language === 'ar' ? 'ستظهر تقييمات العملاء هنا.' : 'Customer reviews will appear here.'}</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[860px] text-sm">
                        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                          <tr>
                            {[
                              language === 'ar' ? 'العميل' : 'customer',
                              language === 'ar' ? 'المنتج' : 'product',
                              language === 'ar' ? 'التقييم' : 'rating',
                              language === 'ar' ? 'التعليق' : 'comment',
                              language === 'ar' ? 'الحالة' : 'status',
                              language === 'ar' ? 'التاريخ' : 'date',
                              language === 'ar' ? 'إجراءات' : 'actions',
                            ].map((head) => <th key={head} className="px-4 py-3 text-left font-black">{head}</th>)}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {reviews.map((review) => (
                            <tr key={review.id} className={review.isApproved ? 'hover:bg-gray-50' : 'bg-amber-50/40 hover:bg-amber-50'}>
                              <td className="px-4 py-3 font-semibold text-gray-800">{review.customerName}</td>
                              <td className="px-4 py-3 max-w-[180px]">
                                <p className="truncate text-sm font-semibold text-gray-700">{review.productName}</p>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <Star key={i} size={12} className={i < review.rating ? 'fill-amber-400 text-amber-400' : 'fill-gray-200 text-gray-200'} />
                                  ))}
                                  <span className="ms-1 text-xs font-bold text-gray-700">{review.rating}/5</span>
                                </div>
                              </td>
                              <td className="max-w-[240px] px-4 py-3">
                                <p className="line-clamp-2 text-sm text-gray-600">{review.comment || '—'}</p>
                              </td>
                              <td className="px-4 py-3">
                                {review.isApproved
                                  ? <span className="rounded-full border border-green-200 bg-green-50 px-2 py-1 text-xs font-black text-green-700">{language === 'ar' ? 'معتمد' : 'approved'}</span>
                                  : <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-black text-amber-700">{language === 'ar' ? 'معلق' : 'pending'}</span>}
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-500">
                                {review.createdAt
                                  ? new Date(review.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                                  : '—'}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1">
                                  {!review.isApproved && (
                                    <button
                                      onClick={() => void handleApproveReview(review.id)}
                                      disabled={reviewSavingIds.includes(review.id)}
                                      className="rounded p-2 text-green-700 hover:bg-green-50 disabled:opacity-50"
                                      title={language === 'ar' ? 'اعتماد' : 'Approve'}
                                    >
                                      <CheckCircle size={15} />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => void handleDeleteReview(review.id)}
                                    disabled={reviewSavingIds.includes(review.id)}
                                    className="rounded p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                                    title={language === 'ar' ? 'حذف' : 'Delete'}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </ControlPanel>
              )}

              {active === 'Settings' && (
                <div className="grid gap-6 lg:grid-cols-3">
                  <SettingsCard title="Store info (preview only)" rows={['Configuration preview only', 'Saving is not wired in this section', 'Use Homepage/Products for live controls']} />
                  <SettingsCard title="Phones & WhatsApp (preview only)" rows={['Configuration preview only', 'No fake save action', 'Will be connected to store_settings later']} />
                  <SettingsCard title="Shipping (preview only)" rows={['Configuration preview only', 'No fake save action', 'Will be connected to store_settings later']} />
                  <SettingsCard title="Payments (preview only)" rows={['COD is active in storefront logic', 'Paymob placeholder is not a live switch', 'Wire via backend config in a later pass']} />
                  <SettingsCard title="Policy placeholders (preview only)" rows={['No fake saving behavior', 'Labels intentionally marked preview', 'Will be connected in a later pass']} />
                  <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-black text-gray-950">{dashLang === 'ar' ? 'اللغة' : 'Language'}</h2>
                    <p className="mt-2 text-sm text-gray-500">
                      {dashLang === 'ar'
                        ? 'لوحة التحكم تدعم العربية والإنجليزية. استخدم أزرار EN / AR في الأعلى للتبديل.'
                        : 'Admin panel supports Arabic and English. Use the EN / AR buttons in the header to switch.'}
                    </p>
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm font-semibold text-gray-600">
                      {dashLang === 'ar' ? 'الدفع: الدفع عند الاستلام نشط. Paymob قيد التطوير.' : 'Payment: COD active. Paymob placeholder only.'}
                    </div>
                  </div>
                </div>
              )}

              {active === 'Homepage' && (
                <ControlPanel title={dashLang === 'ar' ? 'الصفحة الرئيسية' : 'Homepage'}>
                  <div className="space-y-6 p-4">
                    <section>
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-black text-gray-950">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-900 text-[11px] font-bold text-white">1</span>
                        {dashLang === 'ar' ? 'البانرات' : 'Banners'}
                      </h3>
                      <HomepageBannersPanel ar={adminUiLanguage === 'ar'} />
                    </section>
                    <HomepageSettingsPanel ar={adminUiLanguage === 'ar'} />
                    <p className="text-sm font-semibold text-gray-600">
                      {SHOW_LEGACY_HOMEPAGE_CONTROLS ? 'Edit homepage hero slides, promo banners, and installment bar from here.' : 'Older promo / installment / custom-banner blocks below are kept for reference but are not shown on the current homepage layout. Use the hero banners above.'}
                    </p>
                    {SHOW_LEGACY_HOMEPAGE_CONTROLS && (
                    <div className="rounded-xl border border-gray-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-base font-black text-gray-950">Hero slides</h3>
                        <button onClick={addHeroSlide} className="btn-outline px-3 py-1.5 text-xs">
                          <Plus size={13} /> Add slide
                        </button>
                      </div>
                      <p className="mb-3 text-xs font-semibold text-gray-500">
                        Hero slides appear at the top of the homepage carousel.
                      </p>
                      <div className="space-y-4">
                        {heroSlidesDraft.map((slide, index) => (
                          <div key={`${slide.id ?? 'new'}-${index}`} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                            <div className="mb-2 flex items-center justify-between">
                              <p className="text-xs font-black text-gray-500">Slide {index + 1}</p>
                              <div className="flex items-center gap-1">
                                <button onClick={() => moveHeroSlide(index, 'up')} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700">Up</button>
                                <button onClick={() => moveHeroSlide(index, 'down')} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700">Down</button>
                                <button onClick={() => removeHeroSlide(index)} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700">Delete</button>
                              </div>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                              <FormField label="Title">
                                <input value={slide.title} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Badge">
                                <input value={slide.badge} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, badge: event.target.value } : item))} className="input-base" placeholder="Best Deals" />
                              </FormField>
                              <FormField label="Subtitle">
                                <textarea value={slide.subtitle} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, subtitle: event.target.value } : item))} className="input-base min-h-20" />
                              </FormField>
                              <div className="grid gap-3">
                                <FormField label="Desktop image URL">
                                  <div className="space-y-2">
                                    <input value={slide.desktopImage} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, desktopImage: event.target.value } : item))} className="input-base" />
                                    <div className="flex items-center gap-2">
                                      <label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (!file) return;
                                            void uploadMerchandisingImage(file, `slide-${index}-desktop`, (url) => {
                                              setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, desktopImage: url } : item));
                                            });
                                          }}
                                        />
                                        {uploadingImageField === `slide-${index}-desktop` ? 'Uploading...' : 'Upload image'}
                                      </label>
                                    </div>
                                    {slide.desktopImage && (
                                      <SafeImage src={slide.desktopImage} alt={`Slide ${index + 1} desktop`} className="h-20 w-full rounded-md border border-gray-200 object-cover" />
                                    )}
                                  </div>
                                </FormField>
                                <FormField label="Mobile image URL">
                                  <div className="space-y-2">
                                    <input value={slide.mobileImage} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, mobileImage: event.target.value } : item))} className="input-base" />
                                    <label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(event) => {
                                          const file = event.target.files?.[0];
                                          if (!file) return;
                                          void uploadMerchandisingImage(file, `slide-${index}-mobile`, (url) => {
                                            setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, mobileImage: url } : item));
                                          });
                                        }}
                                      />
                                      {uploadingImageField === `slide-${index}-mobile` ? 'Uploading...' : 'Upload image'}
                                    </label>
                                    {slide.mobileImage && (
                                      <SafeImage src={slide.mobileImage} alt={`Slide ${index + 1} mobile`} className="h-20 w-full rounded-md border border-gray-200 object-cover" />
                                    )}
                                  </div>
                                </FormField>
                              </div>
                              <FormField label="Button label">
                                <input value={slide.buttonLabel} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, buttonLabel: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Button URL">
                                <input value={slide.buttonUrl} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, buttonUrl: event.target.value } : item))} className="input-base" />
                              </FormField>
                            </div>
                            <label className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-gray-700">
                              <input type="checkbox" checked={slide.isActive} onChange={(event) => setHeroSlidesDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: event.target.checked } : item))} className="h-4 w-4 rounded border-gray-300" />
                              Active
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                    )}

                    <div className="grid gap-6 lg:grid-cols-2">
                      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
                        <h3 className="text-base font-black text-gray-950">Installment bar</h3>
                        <FormField label="Installment text">
                          <input value={installmentText} onChange={(event) => setInstallmentText(event.target.value)} className="input-base" />
                        </FormField>
                        <FormField label="Badges (comma separated)">
                          <input value={installmentBadges} onChange={(event) => setInstallmentBadges(event.target.value)} className="input-base" />
                        </FormField>
                      </div>

                      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
                      <h3 className="text-base font-black text-gray-950">Promo Banner</h3>
                        <p className="text-xs font-semibold text-gray-500">
                          Promo banner appears under homepage sections.
                        </p>
                      <FormField label="Promo title">
                        <input
                          value={homepageFormData.promoTitle}
                          onChange={(event) => setHomepageFormData((current) => ({ ...current, promoTitle: event.target.value }))}
                          className="input-base"
                        />
                      </FormField>
                      <FormField label="Promo subtitle">
                        <textarea
                          value={homepageFormData.promoSubtitle}
                          onChange={(event) => setHomepageFormData((current) => ({ ...current, promoSubtitle: event.target.value }))}
                          className="input-base min-h-24"
                        />
                      </FormField>
                      <FormField label="Promo image URL">
                        <div className="space-y-2">
                          <input
                            value={homepageFormData.promoImage}
                            onChange={(event) => setHomepageFormData((current) => ({ ...current, promoImage: event.target.value }))}
                            className="input-base"
                          />
                          <label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                if (!file) return;
                                void uploadMerchandisingImage(file, 'promo-image', (url) => {
                                  setHomepageFormData((current) => ({ ...current, promoImage: url }));
                                });
                              }}
                            />
                            {uploadingImageField === 'promo-image' ? 'Uploading...' : 'Upload image'}
                          </label>
                          {homepageFormData.promoImage && (
                            <SafeImage src={homepageFormData.promoImage} alt="Promo preview" className="h-20 w-full rounded-md border border-gray-200 object-cover" />
                          )}
                        </div>
                      </FormField>
                      <FormField label="Promo URL">
                        <input
                          value={homepageFormData.promoUrl}
                          onChange={(event) => setHomepageFormData((current) => ({ ...current, promoUrl: event.target.value }))}
                          className="input-base"
                        />
                      </FormField>
                      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                        <input
                          type="checkbox"
                          checked={homepageFormData.isActive}
                          onChange={(event) => setHomepageFormData((current) => ({ ...current, isActive: event.target.checked }))}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        Active
                      </label>
                    </div>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-base font-black text-gray-950">{SHOW_LEGACY_HOMEPAGE_CONTROLS ? 'Section engine' : 'Custom banners'}</h3>
                        <button onClick={addCmsSection} className="btn-outline px-3 py-1.5 text-xs">
                          <Plus size={13} /> Add section
                        </button>
                      </div>
                      <p className="mb-3 text-xs font-semibold text-gray-500">
                        {SHOW_LEGACY_HOMEPAGE_CONTROLS ? 'Controls dynamic homepage order and sources. Unsupported types are ignored safely in storefront.' : 'Banners added here appear on the homepage. Section types the storefront no longer reads are kept in the database but hidden here.'}
                      </p>
                      <div className="space-y-3">
                        {cmsSectionsDraft.map((section, index) => (!SHOW_LEGACY_HOMEPAGE_CONTROLS && section.sectionType !== 'custom_banner') ? null : (
                          <div key={`${section.id ?? 'new'}-${index}`} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                            <div className="mb-2 flex items-center justify-between">
                              <p className="text-xs font-black text-gray-500">Section {index + 1}</p>
                              <div className="flex items-center gap-1">
                                <button onClick={() => moveCmsSection(index, 'up')} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700">Up</button>
                                <button onClick={() => moveCmsSection(index, 'down')} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700">Down</button>
                                <button onClick={() => removeCmsSection(index)} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700">Delete</button>
                              </div>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                              <FormField label="Section type">
                                <select
                                  value={section.sectionType}
                                  onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, sectionType: event.target.value as CmsSectionType } : item))}
                                  className="input-base"
                                >
                                  {!SHOW_LEGACY_HOMEPAGE_CONTROLS ? (<option value="custom_banner">custom_banner</option>) : (<>
                                  <option value="hero_carousel">hero_carousel</option>
                                  <option value="featured_products">featured_products</option>
                                  <option value="category_products">category_products</option>
                                  <option value="product_carousel">product_carousel</option>
                                  <option value="trust_strip">trust_strip</option>
                                  <option value="custom_banner">custom_banner</option>
                                  <option value="new_arrivals">new_arrivals</option>
                                  <option value="offers">offers</option>
                                  <option value="brand_strip">brand_strip</option>
                                  <option value="why_imzone">why_imzone</option>
                                  <option value="support_before_buy">support_before_buy</option>
                                  <option value="store_directory">store_directory</option></>)}
                                </select>
                              </FormField>
                              <FormField label="Source type">
                                <input
                                  value={section.sourceType}
                                  onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, sourceType: event.target.value } : item))}
                                  className="input-base"
                                  placeholder="featured | category | manual | latest"
                                />
                              </FormField>
                              <FormField label="Title EN">
                                <input value={section.title} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Title AR">
                                <input value={section.titleAr} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, titleAr: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Subtitle EN">
                                <input value={section.subtitle} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, subtitle: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Subtitle AR">
                                <input value={section.subtitleAr} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, subtitleAr: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Source value">
                                <input value={section.sourceValue} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, sourceValue: event.target.value } : item))} className="input-base" />
                              </FormField>
                              <FormField label="Limit count">
                                <input
                                  type="number"
                                  min={1}
                                  value={section.limitCount}
                                  onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, limitCount: Math.max(1, Number(event.target.value) || 1) } : item))}
                                  className="input-base"
                                />
                              </FormField>
                            </div>
                            <label className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-gray-700">
                              <input type="checkbox" checked={section.isActive} onChange={(event) => setCmsSectionsDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: event.target.checked } : item))} className="h-4 w-4 rounded border-gray-300" />
                              Active
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-gray-100 p-4">
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => void handleSaveHomepageMerchandising()} disabled={homepageSaving} className="btn-primary">
                        {homepageSaving ? 'Saving...' : 'Save Homepage Settings'}
                      </button>
                      <button onClick={() => void handleSaveCmsSections()} disabled={homepageSaving} className="btn-outline">
                        {homepageSaving ? 'Saving...' : SHOW_LEGACY_HOMEPAGE_CONTROLS ? 'Save Section Engine' : 'Save custom banners'}
                      </button>
                    </div>
                  </div>
                </ControlPanel>
              )}

            </>
          )}
        </main>

        <footer className="border-t border-gray-200 px-6 py-3 text-center text-xs font-semibold text-gray-400">
          Powered by <span className="text-gray-500">Ivori Digitals</span>
        </footer>
      </div>

      {categoryFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl" dir={language === 'ar' ? 'rtl' : 'ltr'}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-950">
                {categoryFormMode === 'add'
                  ? (language === 'ar' ? 'إضافة قسم' : 'Add Category')
                  : (language === 'ar' ? 'تعديل القسم' : 'Edit Category')}
              </h2>
              <button onClick={() => setCategoryFormOpen(false)} className="rounded p-2 text-gray-400 hover:bg-gray-50"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              <FormField label={language === 'ar' ? 'الاسم بالإنجليزية' : 'Name in English'} error={categoryErrors.name} required>
                <input
                  value={categoryFormData.name}
                  onChange={(e) => setCategoryFormData((prev) => ({ ...prev, name: e.target.value, slug: prev.slug || slugify(e.target.value) }))}
                  className={`input-base ${categoryErrors.name ? 'border-red-400' : ''}`}
                />
              </FormField>
              <FormField label={language === 'ar' ? 'الاسم بالعربية' : 'Name in Arabic'} error={categoryErrors.nameAr} required>
                <input
                  value={categoryFormData.nameAr}
                  onChange={(e) => setCategoryFormData((prev) => ({ ...prev, nameAr: e.target.value }))}
                  className={`input-base ${categoryErrors.nameAr ? 'border-red-400' : ''}`}
                />
              </FormField>
              <FormField label="Slug" error={categoryErrors.slug} required>
                <input
                  value={categoryFormData.slug}
                  onChange={(e) => setCategoryFormData((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
                  className={`input-base ${categoryErrors.slug ? 'border-red-400' : ''}`}
                  dir="ltr"
                />
              </FormField>
              <FormField label={language === 'ar' ? 'القسم الأب (اختياري)' : 'Parent Category (optional)'}>
                <select
                  value={categoryFormData.parentSlug}
                  onChange={(e) => setCategoryFormData((prev) => ({ ...prev, parentSlug: e.target.value }))}
                  className="input-base"
                >
                  <option value="">{language === 'ar' ? 'لا يوجد — قسم رئيسي' : 'None — top-level category'}</option>
                  {categories
                    .filter((c) => !c.parentSlug && c.slug !== categoryFormData.slug)
                    .map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-gray-400">
                  {language === 'ar' ? 'اختر قسمًا أبًا لجعل هذا القسم فرعيًا.' : 'Select a parent to make this a sub-category.'}
                </p>
              </FormField>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCategoryFormOpen(false)} className="btn-outline">{language === 'ar' ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={() => void handleSaveCategory()} disabled={categorySaving} className="btn-primary">
                {categorySaving ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...') : (language === 'ar' ? 'حفظ' : 'Save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {restockProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-950">{language === 'ar' ? 'تحديث المخزون' : 'Restock Product'}</h2>
              <button onClick={() => setRestockProduct(null)} className="rounded p-2 text-gray-400 hover:bg-gray-50"><X size={18} /></button>
            </div>
            <p className="mb-3 text-sm font-semibold text-gray-600">{restockProduct.name}</p>
            <FormField label={language === 'ar' ? 'الكمية الجديدة' : 'New stock quantity'} required>
              <input
                type="number"
                min="0"
                value={restockValue}
                onChange={(e) => setRestockValue(e.target.value)}
                className="input-base"
              />
            </FormField>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setRestockProduct(null)} className="btn-outline">{language === 'ar' ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={() => void handleSaveRestock()} className="btn-primary">{language === 'ar' ? 'حفظ' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {offerFormOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOfferFormOpen(false); }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl" dir={language === 'ar' ? 'rtl' : 'ltr'}>
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <h2 className="text-lg font-black text-gray-950">
                {offerFormMode === 'add'
                  ? (language === 'ar' ? 'إضافة عرض' : 'Add Offer')
                  : (language === 'ar' ? 'تعديل العرض' : 'Edit Offer')}
              </h2>
              <button onClick={() => setOfferFormOpen(false)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-5">
              <div className="space-y-4">
                {offerFormMode === 'add' ? (
                  <FormField label={language === 'ar' ? 'المنتج' : 'Product'} error={offerErrors.productId} required>
                    <select
                      value={offerFormData.productId}
                      onChange={(e) => handleOfferProductChange(e.target.value)}
                      className={`input-base ${offerErrors.productId ? 'border-red-400' : ''}`}
                    >
                      <option value="">{language === 'ar' ? 'اختر منتجاً' : 'Select a product'}</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name_en}</option>
                      ))}
                    </select>
                  </FormField>
                ) : (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-400">{language === 'ar' ? 'المنتج' : 'Product'}</p>
                    <p className="mt-1 font-bold text-gray-950">
                      {products.find((p) => p.id === offerFormData.productId)?.name_en ?? offerFormData.productId}
                    </p>
                  </div>
                )}

                {offerFormData.productId && (() => {
                  const found = products.find((p) => p.id === offerFormData.productId);
                  return found ? (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-400">{language === 'ar' ? 'سعرنا الحالي' : 'Our Current Price'}</p>
                      <p className="mt-1 text-xl font-black text-gray-950">{formatPrice(found.price, language)}</p>
                    </div>
                  ) : null;
                })()}

                <FormField label={language === 'ar' ? 'السعر المرجعي للسوق (جنيه)' : 'Market Reference Price (EGP)'} error={offerErrors.marketPrice} required>
                  <input
                    type="number" min="0" value={offerFormData.marketPrice}
                    onChange={(e) => { setOfferFormData((p) => ({ ...p, marketPrice: e.target.value })); setOfferErrors((p) => ({ ...p, marketPrice: '' })); }}
                    className={`input-base ${offerErrors.marketPrice ? 'border-red-400' : ''}`}
                    placeholder={language === 'ar' ? 'السعر في السوق' : 'Market price'}
                  />
                </FormField>

                {SHOW_DEV_IMPORT_META ? (
                  <>
                    <FormField label={language === 'ar' ? 'المصدر (داخلي، اختياري)' : 'Reference Source (internal, optional)'}>
                      <input
                        value={offerFormData.referenceSource}
                        onChange={(e) => setOfferFormData((p) => ({ ...p, referenceSource: e.target.value }))}
                        className="input-base"
                        placeholder={language === 'ar' ? 'مثال: موقع، كتالوج' : 'e.g. website, catalog'}
                      />
                    </FormField>
                    <p className="text-xs text-gray-400">{language === 'ar' ? 'حقول المرجع داخلية فقط ولن تظهر للعملاء.' : 'Reference fields are internal only and will not appear on the website.'}</p>
                  </>
                ) : null}

                {offerFormData.productId && offerFormData.marketPrice && Number(offerFormData.marketPrice) > 0 && (() => {
                  const found = products.find((p) => p.id === offerFormData.productId);
                  if (!found) return null;
                  const marketRef = Number(offerFormData.marketPrice);
                  const savings = marketRef - found.price;
                  if (savings <= 0) return null;
                  return (
                    <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2">
                      <CheckCircle size={14} className="shrink-0 text-teal-700" />
                      <p className="text-xs font-bold text-teal-700">
                        {language === 'ar'
                          ? `توفير ${formatPrice(savings, language)} — سيتم إضافة شارة "أفضل سعر" تلقائياً`
                          : `Saves ${formatPrice(savings, language)} — "Best Price" badge will be auto-applied`}
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>
            <div className="flex gap-3 border-t border-gray-100 px-6 py-4">
              <button
                onClick={() => void handleSaveOffer()}
                disabled={offerSaving}
                className="btn-primary min-h-10 flex-1"
              >
                {offerSaving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
                {offerSaving
                  ? (adminUiLanguage === 'ar' ? 'جارٍ الحفظ...' : 'Saving...')
                  : (adminUiLanguage === 'ar' ? 'حفظ العرض' : 'Save Offer')}
              </button>
              <button onClick={() => setOfferFormOpen(false)} disabled={offerSaving} className="btn-outline min-h-10 flex-1">
                {tx('Cancel', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setFormOpen(false); }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl" dir={language === 'ar' ? 'rtl' : 'ltr'}>
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <h2 className="text-lg font-black text-gray-950">
                {formMode === 'add'
                  ? (language === 'ar' ? 'إضافة منتج جديد' : 'Add New Product')
                  : (language === 'ar' ? 'تعديل المنتج' : 'Edit Product')}
              </h2>
              <button onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[68vh] overflow-y-auto px-6 py-5">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label={language === 'ar' ? 'اسم المنتج' : 'Product Name'} error={formErrors.name} required>
                    <input
                      value={formData.name}
                      onChange={(e) => { setFormData((p) => ({ ...p, name: e.target.value })); setFormErrors((p) => ({ ...p, name: '' })); }}
                      className={`input-base ${formErrors.name ? 'border-red-400' : ''}`}
                      placeholder={language === 'ar' ? 'مثال: مكيف شارب 1.5 حصان' : 'e.g. Sharp 1.5 HP AC'}
                    />
                  </FormField>
                  <FormField label={language === 'ar' ? 'الماركة / البراند' : 'Brand'}>
                    <input
                      value={formData.brand}
                      onChange={(e) => setFormData((p) => ({ ...p, brand: e.target.value }))}
                      className="input-base"
                      placeholder={language === 'ar' ? 'مثال: شارب، توشيبا، LG' : 'e.g. Sharp, Toshiba, LG'}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label={language === 'ar' ? 'سعرنا (جنيه)' : 'Our Price (EGP)'} error={formErrors.price} required>
                    <input
                      type="number" min="0" value={formData.price}
                      onChange={(e) => { setFormData((p) => ({ ...p, price: e.target.value })); setFormErrors((p) => ({ ...p, price: '' })); }}
                      className={`input-base ${formErrors.price ? 'border-red-400' : ''}`}
                      placeholder="0"
                    />
                  </FormField>
                  <FormField label={language === 'ar' ? 'الكمية المتاحة' : 'Stock'} error={formErrors.stock} required>
                    {variantDrafts.some(variantHasData) ? (
                      <p className="input-base bg-gray-50 text-sm text-gray-600">
                        {variantDrafts.filter(variantHasData).reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock) || 0)), 0)}
                        {' '}
                        <span className="text-xs">{language === 'ar' ? '(مجموع الألوان — عدّل الكمية لكل لون)' : '(sum of colors — edit each color below)'}</span>
                      </p>
                    ) : (
                      <input
                        type="number" min="0" step="1" value={formData.stock}
                        onChange={(e) => { setFormData((p) => ({ ...p, stock: e.target.value })); setFormErrors((p) => ({ ...p, stock: '' })); }}
                        className={`input-base ${formErrors.stock ? 'border-red-400' : ''}`}
                        placeholder="0"
                      />
                    )}
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label={language === 'ar' ? 'السعر قبل الخصم (جنيه) — اختياري' : 'Compare-at price (EGP) — optional'} error={formErrors.compareAtPrice}>
                    {variantDrafts.some(variantHasData) ? (
                      <p className="input-base bg-gray-50 text-sm text-gray-600">
                        {formData.compareAtPrice || '—'}{' '}
                        <span className="text-xs">{language === 'ar' ? '(من أرخص لون متاح — سعر كل لون السابق من «العروض والأسعار»)' : '(from the cheapest color in stock — set each color\'s previous price in Offers & Pricing)'}</span>
                      </p>
                    ) : (<>
                    <input
                      type="number" min="0" step="0.01" value={formData.compareAtPrice}
                      onChange={(e) => { setFormData((p) => ({ ...p, compareAtPrice: e.target.value })); setFormErrors((p) => ({ ...p, compareAtPrice: '' })); }}
                      className={`input-base ${formErrors.compareAtPrice ? 'border-red-400' : ''}`}
                      placeholder={language === 'ar' ? 'السعر الأصلي الحقيقي فقط' : 'Genuine original price only'}
                    />
                    {(() => {
                      const pr = Number(formData.price);
                      const ca = Number(formData.compareAtPrice);
                      const pct = pr > 0 && ca > pr ? Math.floor(((ca - pr) / ca) * 100) : 0;
                      return pct > 0 ? (
                        <p className="mt-1 text-xs font-semibold text-emerald-700">
                          {language === 'ar' ? `سيظهر للعملاء: خصم ${pct}%` : `Customers will see: ${pct}% OFF`}
                        </p>
                      ) : null;
                    })()}
                    </>)}
                  </FormField>
                  <div className="hidden sm:block" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label={language === 'ar' ? 'السعر المرجعي للسوق (جنيه) — داخلي' : 'Market Reference Price (EGP) — internal'} error={formErrors.marketPrice}>
                    <input
                      type="number" min="0" value={formData.marketPrice}
                      onChange={(e) => { setFormData((p) => ({ ...p, marketPrice: e.target.value })); setFormErrors((p) => ({ ...p, marketPrice: '' })); }}
                      className={`input-base ${formErrors.marketPrice ? 'border-red-400' : ''}`}
                      placeholder={language === 'ar' ? 'اتركه فارغاً إن لم يتوفر' : 'Leave blank if unknown'}
                    />
                  </FormField>
                  <FormField label="Offer end date (optional)">
                    <input
                      type="datetime-local"
                      value={formData.offerEndDate}
                      onChange={(e) => setFormData((p) => ({ ...p, offerEndDate: e.target.value }))}
                      className="input-base"
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {SHOW_DEV_IMPORT_META ? (
                    <FormField label={language === 'ar' ? 'المصدر (داخلي)' : 'Reference Source (internal)'}>
                      <input
                        value={formData.competitorName}
                        onChange={(e) => setFormData((p) => ({ ...p, competitorName: e.target.value }))}
                        className="input-base"
                        placeholder={language === 'ar' ? 'مثال: موقع، كتالوج' : 'e.g. website, catalog'}
                      />
                    </FormField>
                  ) : <div />}
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                      <input
                        type="checkbox"
                        checked={formData.featuredHomepage}
                        onChange={(e) => setFormData((p) => ({ ...p, featuredHomepage: e.target.checked }))}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      Featured on homepage
                    </label>
                    <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-gray-700">
                      <input
                        type="checkbox"
                        checked={formData.showUrgencyBadge}
                        onChange={(e) => setFormData((p) => ({ ...p, showUrgencyBadge: e.target.checked }))}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      Show urgency badge
                    </label>
                  </div>
                </div>

                {SHOW_DEV_IMPORT_META ? (
                  <>
                    <FormField label={language === 'ar' ? 'رابط المرجع (داخلي، اختياري)' : 'Reference URL (internal, optional)'}>
                      <input
                        value={formData.competitorUrl}
                        onChange={(e) => setFormData((p) => ({ ...p, competitorUrl: e.target.value }))}
                        className="input-base"
                        placeholder="https://..."
                        dir="ltr"
                      />
                    </FormField>
                    <p className="text-xs text-gray-400">{language === 'ar' ? 'حقول المرجع داخلية فقط ولن تظهر للعملاء.' : 'Reference fields are internal only and will not appear on the website.'}</p>
                  </>
                ) : null}

                {formData.marketPrice && formData.price &&
                  Number(formData.price) > 0 &&
                  Number(formData.price) < Number(formData.marketPrice) && (
                  <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2">
                    <CheckCircle size={14} className="shrink-0 text-teal-700" />
                    <p className="text-xs font-bold text-teal-700">
                      {language === 'ar'
                        ? 'سيتم إضافة شارة "أفضل سعر" تلقائياً'
                        : 'Auto: "Best Price" badge will be added'}
                    </p>
                  </div>
                )}

                <FormField label={language === 'ar' ? 'القسم' : 'Category'}>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value }))}
                    className="input-base"
                  >
                    <option value="">{tx('Select category', 'Select category')}</option>
                    {formData.category && !categories.some((c) => c.name === formData.category) && (
                      <option value={formData.category}>{formData.category}</option>
                    )}
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </FormField>

                <FormField label={language === 'ar' ? 'الرف الأم (التصفّح بالمتجر)' : 'Parent shelf (storefront browsing)'}>
                  <select
                    value={formData.categoryParent}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFormData((p) => ({ ...p, categoryParent: v, subcategoryText: '', category: '' }));
                    }}
                    className="input-base"
                  >
                    <option value="">{language === 'ar' ? '— لم يحدد —' : '— Not set —'}</option>
                    {ADMIN_CATEGORY_PARENT_OPTIONS.map((label) => (
                      <option key={label} value={label}>{label}</option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-gray-500">
                    {language === 'ar'
                      ? 'يستخدم مع حقل فرع القسم لتصفّح الآباء/الأبناء في صفحة المنتجات.'
                      : 'Used with subcategory to drive parent / child browsing on the products page.'}
                  </p>
                </FormField>

                <FormField label={language === 'ar' ? 'النوع الفرعي (المعيار)' : 'Child shelf (canonical)'}>
                  {(() => {
                    const parentTrim = formData.categoryParent.trim();
                    const shelfOpts = adminChildOptionsForParent(parentTrim);
                    const curChild = formData.subcategoryText.trim();
                    return (
                  <select
                    value={curChild}
                    disabled={!parentTrim}
                    onChange={(e) => {
                      const ch = e.target.value;
                      setFormData((p) => ({ ...p, subcategoryText: ch, category: ch }));
                    }}
                    className="input-base"
                  >
                    <option value="">{language === 'ar' ? '— اختر —' : '— Select —'}</option>
                    {curChild && !shelfOpts.includes(curChild) ? (
                      <option value={curChild}>
                        {curChild}
                        {' '}
                        (legacy)
                      </option>
                    ) : null}
                    {shelfOpts.map((label) => (
                      <option key={label} value={label}>{label}</option>
                    ))}
                  </select>
                    );
                  })()}
                </FormField>

                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-gray-950">{language === 'ar' ? 'الألوان والخيارات' : 'Colors & variants'}</h3>
                      <p className="mt-1 text-xs text-gray-500">
                        {language === 'ar' ? 'لكل لون كمية وسعر وكود خاص. عند وجود ألوان تصبح كمية المنتج مجموع الألوان، وسعره أقل سعر لون. اترك السعر فارغًا لاستخدام سعر المنتج.' : 'Each color has its own stock, price and SKU. With colors, the product stock is the sum of the colors and its price is the lowest color price. Leave a price empty to use the product price.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVariantDrafts((current) => [...current, { ...emptyVariantDraft }])}
                      className="btn-outline px-3 py-2 text-xs"
                    >
                      <Plus size={13} /> {language === 'ar' ? 'إضافة لون' : 'Add color'}
                    </button>
                  </div>
                  {variantDrafts.length === 0 ? (
                    <p className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-gray-500">
                      {language === 'ar' ? 'لا توجد ألوان. المنتج بسعر ومخزون واحد.' : 'No colors. The product has a single price and stock.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {variantDrafts.map((variant, index) => (
                        <div key={variant.id || `new-${index}`} className="rounded-lg border border-gray-200 bg-white p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-xs font-black text-gray-500">
                              {language === 'ar' ? `لون ${index + 1}` : `Color ${index + 1}`}
                              {variant.id ? '' : (language === 'ar' ? ' (جديد)' : ' (new)')}
                            </p>
                            <button
                              type="button"
                              onClick={() => setVariantDrafts((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                              className="text-xs font-bold text-red-600"
                            >
                              {language === 'ar' ? 'إزالة' : 'Remove'}
                            </button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(['color', 'colorAr', 'sku', 'price', 'stock', 'variantName', 'size', 'capacity', 'image'] as const).map((field) => (
                              <input
                                key={field}
                                value={variant[field]}
                                onChange={(e) => setVariantDrafts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: e.target.value } : item))}
                                className="input-base"
                                placeholder={VARIANT_FIELD_LABELS[field][language === 'ar' ? 1 : 0]}
                                aria-label={VARIANT_FIELD_LABELS[field][language === 'ar' ? 1 : 0]}
                                dir={field === 'colorAr' ? 'rtl' : field === 'sku' || field === 'image' ? 'ltr' : undefined}
                                type={field === 'price' || field === 'stock' ? 'number' : 'text'}
                                min={field === 'price' || field === 'stock' ? 0 : undefined}
                              />
                            ))}
                          </div>
                          {variant.wasPrice ? (
                            <p className="mt-2 text-xs text-gray-500">
                              {language === 'ar'
                                ? `السعر السابق: ${variant.wasPrice} جنيه (يتعدّل من «العروض والأسعار»)`
                                : `Previous price: ${variant.wasPrice} EGP (edit it in Offers & Pricing)`}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {formMode === 'edit' && formProductId ? (
                  <FormField label={language === 'ar' ? 'صور المنتج' : 'Product photos'}>
                    <ProductGalleryManager productId={formProductId} ar={language === 'ar'} onPrimaryChange={handleGalleryPrimary} />
                  </FormField>
                ) : (
                <FormField label={language === 'ar' ? 'صورة المنتج' : 'Product image'}>
                  <div className="space-y-2">
                    <label className="btn-outline inline-flex cursor-pointer px-3 py-2 text-xs">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          void uploadMerchandisingImage(file, 'product-main-image', (url) => {
                            setFormData((current) => ({ ...current, image: url }));
                          });
                        }}
                      />
                      {uploadingImageField === 'product-main-image'
                        ? (language === 'ar' ? 'جارٍ الرفع...' : 'Uploading...')
                        : (language === 'ar' ? 'رفع من الجهاز' : 'Upload from device')}
                    </label>
                    <input
                      value={formData.image}
                      onChange={(e) => setFormData((p) => ({ ...p, image: e.target.value }))}
                      className="input-base"
                      placeholder="https://..."
                      dir="ltr"
                    />
                    {formData.image && (
                      <SafeImage
                        src={formData.image}
                        alt="Product preview"
                        className="h-24 w-full rounded-md border border-gray-200 object-contain bg-white"
                      />
                    )}
                    <p className="text-[11px] text-gray-500">
                      {language === 'ar' ? 'الإدخال بالرابط متاح كخيار متقدم.' : 'URL input remains available as an advanced option.'}
                    </p>
                  </div>
                </FormField>
                )}

                <FormField label={language === 'ar' ? 'وصف المنتج (اختياري)' : 'Description (optional)'}>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                    rows={3}
                    className="input-base resize-none"
                    placeholder={language === 'ar' ? 'وصف قصير عن المنتج...' : 'Short product description...'}
                  />
                </FormField>

                <FormField
                  label={language === 'ar' ? 'المواصفات (JSON)' : 'Specifications (JSON object)'}
                  error={formErrors.specificationsJson}
                >
                  <textarea
                    value={formData.specificationsJson}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, specificationsJson: e.target.value }));
                      setFormErrors((prev) => ({ ...prev, specificationsJson: '' }));
                    }}
                    rows={6}
                    className={`input-base resize-none font-mono text-xs ${formErrors.specificationsJson ? 'border-red-400' : ''}`}
                    spellCheck={false}
                    placeholder='{"capacity":"1.5 L","power":"750W"}'
                    dir="ltr"
                  />
                </FormField>

                <FormField label={language === 'ar' ? 'ميزات أساسية (سطر لكل نقطة)' : 'Key features (one per line)'}>
                  <textarea
                    value={formData.keyFeaturesText}
                    onChange={(e) => setFormData((p) => ({ ...p, keyFeaturesText: e.target.value }))}
                    rows={4}
                    className="input-base resize-none text-sm"
                    placeholder={
                      language === 'ar'
                        ? 'صف درج التخزين\nسهل التنظيف'
                        : 'Removable drip tray\nEasy-clean surfaces'
                    }
                  />
                </FormField>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label={language === 'ar' ? 'ملاحظة ضمان' : 'Warranty note'}>
                    <textarea
                      value={formData.warrantyNote}
                      onChange={(e) => setFormData((p) => ({ ...p, warrantyNote: e.target.value }))}
                      rows={2}
                      className="input-base resize-none text-sm"
                      placeholder="Warranty on eligible products. Confirm coverage before purchase."
                    />
                  </FormField>
                  <FormField label={language === 'ar' ? 'التوافق' : 'Compatibility'}>
                    <textarea
                      value={formData.compatibility}
                      onChange={(e) => setFormData((p) => ({ ...p, compatibility: e.target.value }))}
                      rows={2}
                      className="input-base resize-none text-sm"
                      placeholder={language === 'ar' ? 'مثال: مناسب لسلسلة كينوود س..."' : 'e.g. Fits Kenwood Chef XL series…'}
                    />
                  </FormField>
                </div>

                {SHOW_DEV_IMPORT_META ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label={language === 'ar' ? 'حالة الصورة' : 'Image status'}>
                        <input
                          value={formData.imageStatus}
                          onChange={(e) => setFormData((p) => ({ ...p, imageStatus: e.target.value }))}
                          className="input-base"
                          placeholder="ready / needs_review"
                        />
                      </FormField>
                      <FormField label={language === 'ar' ? 'جودة الصورة (داخلي)' : 'Image quality (internal)'}>
                        <input
                          value={formData.imageQuality}
                          onChange={(e) => setFormData((p) => ({ ...p, imageQuality: e.target.value }))}
                          className="input-base"
                          placeholder="clean_source_image / notes"
                        />
                      </FormField>
                    </div>

                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                      <input
                        type="checkbox"
                        checked={formData.needsReview}
                        onChange={(e) => setFormData((p) => ({ ...p, needsReview: e.target.checked }))}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      <div>
                        <p className="text-sm font-bold text-gray-950">{language === 'ar' ? 'يحتاج مراجعة كتالوج' : 'Needs catalog review'}</p>
                        <p className="text-xs text-gray-600">{language === 'ar' ? 'يظهر في فلاتر الأدمن فقط' : 'Visible in admin filters & quality tools'}</p>
                      </div>
                    </label>
                  </>
                ) : null}

                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-4 hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData((p) => ({ ...p, isActive: e.target.checked }))}
                    className="h-4 w-4 accent-green-700"
                  />
                  <div>
                    <p className="text-sm font-bold text-gray-950">{language === 'ar' ? 'نشط في المتجر' : 'Active in store'}</p>
                    <p className="text-xs text-gray-500">{language === 'ar' ? 'سيظهر المنتج للعملاء' : 'Product will be visible to customers'}</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex gap-3 border-t border-gray-100 px-6 py-4">
              <button
                onClick={() => void handleSaveProduct()}
                disabled={formSaving}
                className="btn-primary min-h-10 flex-1"
              >
                {formSaving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
                {formSaving
                  ? (adminUiLanguage === 'ar' ? 'جارٍ الحفظ...' : 'Saving...')
                  : (adminUiLanguage === 'ar' ? 'حفظ المنتج' : 'Save Product')}
              </button>
              <button onClick={() => setFormOpen(false)} disabled={formSaving} className="btn-outline min-h-10 flex-1">
                {tx('Cancel', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmModal.open}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        cancelLabel={confirmModal.cancelLabel}
        danger={confirmModal.danger}
        loading={confirmModal.loading}
        onCancel={closeConfirmModal}
        onConfirm={() => void handleConfirmModalConfirm()}
      />
    </div>
  );
}


function ControlPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <h2 className="text-sm font-bold text-gray-950 md:text-base">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function renderSearchHighlight(text: string, query: string) {
  const q = query.trim();
  if (!q || q.length < 2) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const start = lowerText.indexOf(lowerQ);
  if (start === -1) return text;
  const end = start + q.length;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded bg-amber-100 px-0.5 text-gray-950">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h2 className="text-lg font-black text-gray-950">{title}</h2>
        <p className="mt-2 text-sm font-semibold text-gray-600">{message}</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onCancel} disabled={loading} className="btn-outline min-h-10 flex-1">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={danger
              ? 'min-h-10 flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-black text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60'
              : 'btn-primary min-h-10 flex-1'}
          >
            {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function OrderIntelBadges({ order, allOrders, ar }: { order: AdminOrder; allOrders: AdminOrder[]; ar: boolean }) {
  const flags = deriveOrderFlags(order, allOrders, HIGH_VALUE_THRESHOLD_EGP);
  return (
    <div className="flex min-w-0 max-w-[18rem] flex-wrap gap-1.5">
      {flags.map((key) => (
        <span
          key={key}
          className={`rounded-full border px-2.5 py-1 text-[10px] font-black leading-none shadow-sm ${
            key === 'risky'
              ? 'border-red-200 bg-red-50 text-red-800'
              : key === 'highValue'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : key === 'repeat'
                  ? 'border-brand-200 bg-brand-50 text-brand-800'
                  : 'border-blue-200 bg-blue-50 text-blue-800'
          }`}
        >
          {orderIntelFlagLabel(key, ar)}
        </span>
      ))}
      {(order.items ?? []).length > 2 && (
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-black leading-none text-blue-700 shadow-sm">
          {ar ? 'متعدد المنتجات' : 'Multi-item'}
        </span>
      )}
      {order.createdAt && new Date(order.createdAt).toDateString() === new Date().toDateString() && (
        <span className="rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-[10px] font-black leading-none text-green-700 shadow-sm">
          {ar ? 'جديد اليوم' : 'New today'}
        </span>
      )}
    </div>
  );
}

function OrderDetailDrawer({
  order,
  allOrders,
  savingIds,
  onStatusChange,
  onArchive,
  onClose,
  dashLang,
}: {
  order: AdminOrder;
  allOrders: AdminOrder[];
  savingIds: string[];
  onStatusChange: (id: string, status: OrderStatus) => Promise<void>;
  onArchive?: (id: string, archived: boolean) => Promise<void>;
  onClose: () => void;
  dashLang: 'en' | 'ar';
}) {
  const ar = dashLang === 'ar';
  const dateLocale = ar ? 'ar-EG' : 'en-GB';
  function copy(text: string) { void navigator.clipboard.writeText(text); }

  const fullAddress = [order.address, order.area, order.city].filter(Boolean).join(', ');
  const cleanPhone = order.phone.replace(/\D/g, '');
  const waPhone = cleanPhone.startsWith('20') ? cleanPhone : cleanPhone.replace(/^0/, '20');
  const callPhone = cleanPhone.startsWith('20') ? `+${cleanPhone}` : `+20${cleanPhone.replace(/^0/, '')}`;
  const waMessage = `Hi ${order.name}, your homeX order is being confirmed.`;
  const waLink = `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`;
  const courierText = [
    `Name: ${order.name || '—'}`,
    `Phone: ${order.phone || '—'}`,
    `Address: ${order.address || '—'}`,
    `Area: ${order.area || '—'}`,
    `City: ${order.city || '—'}`,
  ].join('\n');

  async function copyCourierInfo() {
    await navigator.clipboard.writeText(courierText);
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <div className={`fixed inset-y-0 z-50 flex w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl ${ar ? 'left-0' : 'right-0'}`}>
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-black text-gray-950">Order #{order.id.slice(-8).toUpperCase()}</h2>
            <p className="text-xs text-gray-500" dir="ltr">
              {order.createdAt
                ? new Date(order.createdAt).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' })
                : (ar ? 'تاريخ غير معروف' : 'Unknown date')}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label className="mb-1.5 block text-xs font-black uppercase tracking-wide text-gray-500">{ar ? 'الحالة' : 'Status'}</label>
            <select
              value={order.status}
              onChange={(e) => void onStatusChange(order.id, e.target.value as OrderStatus)}
              className="input-base"
              disabled={savingIds.includes(order.id)}
            >
              {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map((s) => (
                <option key={s} value={s}>{ar ? ORDER_STATUS_I18N[s].ar : ORDER_STATUS_I18N[s].en}</option>
              ))}
            </select>
            <div className="mt-2">
              <OrderIntelBadges order={order} allOrders={allOrders} ar={ar} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button onClick={() => void onStatusChange(order.id, 'confirmed')} disabled={savingIds.includes(order.id) || order.status === 'confirmed'} className="btn-outline px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60">{ar ? 'تأكيد الطلب' : 'Confirm order'}</button>
              <button onClick={() => void onStatusChange(order.id, 'shipped')} disabled={savingIds.includes(order.id) || order.status === 'shipped'} className="btn-outline px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60">{ar ? 'تم الشحن' : 'Mark as shipped'}</button>
              <button onClick={() => void onStatusChange(order.id, 'delivered')} disabled={savingIds.includes(order.id) || order.status === 'delivered'} className="btn-outline px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60">{ar ? 'تم التوصيل' : 'Mark as delivered'}</button>
              <button onClick={() => void onStatusChange(order.id, 'cancelled')} disabled={savingIds.includes(order.id) || order.status === 'cancelled'} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60">{ar ? 'إلغاء الطلب' : 'Cancel order'}</button>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <p className="mb-3 text-xs font-black uppercase tracking-wide text-gray-500">Customer</p>
            <p className="font-bold text-gray-950">{order.name || '—'}</p>
            {order.email && <p className="mt-0.5 text-sm text-gray-500">{order.email}</p>}
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-800" dir="ltr">{order.phone || '—'}</span>
                {order.phone && (
                  <div className="flex shrink-0 gap-1">
                    <button onClick={() => copy(order.phone)} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">Copy</button>
                    <a
                      href={`tel:${callPhone}`}
                      className="flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                    >
                      <ExternalLink size={11} /> Call customer
                    </a>
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 rounded border border-green-300 bg-green-50 px-2 py-1 text-xs font-bold text-green-700 hover:bg-green-100"
                    >
                      <ExternalLink size={11} /> WhatsApp
                    </a>
                  </div>
                )}
              </div>
              {order.phone2 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-gray-600" dir="ltr">
                    {order.phone2} <span className="text-xs text-gray-400">(2nd)</span>
                  </span>
                  <button onClick={() => copy(order.phone2)} className="rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">Copy</button>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <p className="mb-2 text-xs font-black uppercase tracking-wide text-gray-500">Delivery Address</p>
            {fullAddress
              ? (
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-gray-800">{fullAddress}</p>
                  <button onClick={() => copy(fullAddress)} className="shrink-0 rounded border border-gray-300 px-2 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50">Copy</button>
                </div>
              )
              : <p className="text-sm text-gray-500">—</p>}
            <button onClick={() => void copyCourierInfo()} className="mt-3 rounded border border-gray-300 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-50">
              Copy for courier
            </button>
          </div>

          {order.notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="mb-1 text-xs font-black uppercase tracking-wide text-amber-700">Notes</p>
              <p className="text-sm text-amber-900">{order.notes}</p>
            </div>
          )}

          <div className="rounded-xl border border-gray-200 p-4">
            <p className="mb-3 text-xs font-black uppercase tracking-wide text-gray-500">Order Items</p>
            <div className="space-y-2">
              {order.items.length > 0
                ? order.items.map((item, i) => (
                  <div key={i} className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-800">{item.productName}</p>
                      <p className="text-xs text-gray-500">x{item.quantity} × {formatPrice(item.unitPrice, dashLang)}</p>
                    </div>
                    <p className="shrink-0 text-sm font-black text-gray-950">{formatPrice(item.lineTotal, dashLang)}</p>
                  </div>
                ))
                : <p className="text-sm text-gray-500">{order.product}</p>}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 p-4">
            <p className="mb-3 text-xs font-black uppercase tracking-wide text-gray-500">Payment</p>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-semibold">{formatPrice(order.subtotal || order.total, dashLang)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Shipping</span>
                <span className="font-semibold">{order.shipping > 0 ? formatPrice(order.shipping, dashLang) : (ar ? 'مجاني' : 'Free')}</span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 text-base">
                <span className="font-black text-gray-950">Total</span>
                <span className="font-black text-gray-950">{formatPrice(order.total, dashLang)}</span>
              </div>
              <p className="pt-1 text-xs text-gray-500">
                Method: <span className="font-bold text-gray-800">
                  {order.paymentMethod === 'cod' ? 'Cash on Delivery' : order.paymentMethod === 'card' ? 'Online Card (Geidea)' : order.paymentMethod === 'online' ? 'Online Payment' : order.paymentMethod}
                </span>
              </p>
              <div className="pt-1"><PaymentBadges order={order} ar={ar} /></div>
              {order.paymentMethod === 'card' && <CardPaymentInfo order={order} ar={ar} />}
            </div>
          </div>

          {onArchive && (
            <OrderArchiveControl order={order} busy={savingIds.includes(order.id)} onArchive={onArchive} ar={ar} />
          )}
        </div>
      </div>
    </>
  );
}

/** Owner-only soft archive with an explicit confirmation step. Status, stock and totals are not changed. */
function OrderArchiveControl({ order, busy, onArchive, ar }: {
  order: AdminOrder;
  busy: boolean;
  onArchive: (id: string, archived: boolean) => Promise<void>;
  ar: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const archived = Boolean(order.archivedAt);
  if (archived) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
        <p className="text-xs text-gray-600">
          {ar ? 'هذا الطلب مؤرشف' : 'Archived'} {new Date(order.archivedAt).toLocaleString(ar ? 'ar-EG' : 'en-GB')}
        </p>
        <button type="button" disabled={busy} onClick={() => void onArchive(order.id, false)}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-800 hover:bg-slate-100 disabled:opacity-50">
          <ArchiveRestore size={14} /> {ar ? 'استعادة إلى الطلبات النشطة' : 'Restore to active orders'}
        </button>
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-slate-200 p-3 text-sm">
      {!confirming ? (
        <button type="button" disabled={busy} onClick={() => setConfirming(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-slate-50 disabled:opacity-50">
          <Archive size={14} /> {ar ? 'أرشفة الطلب' : 'Archive order'}
        </button>
      ) : (
        <div role="alertdialog" aria-label={ar ? 'تأكيد الأرشفة' : 'Confirm archive'}>
          <p className="text-xs font-semibold text-gray-800">
            {ar
              ? 'سيُخفى الطلب من القائمة النشطة فقط. لن تتغير الحالة أو المخزون أو المبالغ، ويمكن استعادته لاحقًا.'
              : 'This only hides the order from the active list. Status, stock and amounts do not change, and you can restore it later.'}
          </p>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy} onClick={() => void onArchive(order.id, true)}
              className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              {ar ? 'تأكيد الأرشفة' : 'Archive'}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-gray-700">
              {ar ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function OrdersTable({
  orders: everyOrder,
  savingIds,
  onStatusChange,
  onArchive,
  dashLang,
}: {
  orders: AdminOrder[];
  savingIds: string[];
  onStatusChange: (orderId: string, status: OrderStatus) => Promise<void>;
  /** Present only for the owner. */
  onArchive?: (orderId: string, archived: boolean) => Promise<void>;
  dashLang: 'en' | 'ar';
}) {
  const ar = dashLang === 'ar';
  const [view, setView] = useState<'active' | 'archived'>('active');
  const archivedCount = useMemo(() => everyOrder.filter((o) => o.archivedAt).length, [everyOrder]);
  const orders = useMemo(
    () => everyOrder.filter((o) => (view === 'archived' ? Boolean(o.archivedAt) : !o.archivedAt)),
    [everyOrder, view],
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [orderSort, setOrderSort] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  const cities = useMemo(() => Array.from(new Set(orders.map((o) => o.city).filter(Boolean))).sort(), [orders]);

  const filtered = useMemo(() => {
    let result = [...orders];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((o) =>
        o.name.toLowerCase().includes(q)
        || o.phone.includes(q)
        || o.city.toLowerCase().includes(q)
        || o.id.toLowerCase().includes(q)
        || (o.email && o.email.toLowerCase().includes(q)),
      );
    }
    if (statusFilter) result = result.filter((o) => o.status === statusFilter);
    if (cityFilter) result = result.filter((o) => o.city === cityFilter);
    if (dateFrom) result = result.filter((o) => o.createdAt >= dateFrom);
    if (dateTo) result = result.filter((o) => o.createdAt <= `${dateTo}T23:59:59`);

    if (orderSort === 'newest') result.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    else if (orderSort === 'oldest') result.sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
    else if (orderSort === 'highest') result.sort((a, b) => b.total - a.total);
    else if (orderSort === 'lowest') result.sort((a, b) => a.total - b.total);

    return result;
  }, [orders, search, statusFilter, cityFilter, dateFrom, dateTo, orderSort]);

  const hasFilters = search || statusFilter || cityFilter || dateFrom || dateTo;

  const ordersToday = useMemo(() => {
    const today = new Date().toDateString();
    return orders.filter((o) => o.createdAt && new Date(o.createdAt).toDateString() === today);
  }, [orders]);
  const revenueToday = useMemo(() => ordersToday.filter(countsAsSale).reduce((sum, o) => sum + Number(o.total || 0), 0), [ordersToday]);
  const pendingOrders = useMemo(() => orders.filter((o) => o.status === 'pending').length, [orders]);
  const cancelRate = useMemo(() => {
    if (orders.length === 0) return 0;
    return (orders.filter((o) => o.status === 'cancelled').length / orders.length) * 100;
  }, [orders]);
  const allFilteredSelected = filtered.length > 0 && filtered.every((o) => selectedOrderIds.includes(o.id));

  useEffect(() => {
    setSelectedOrderIds((cur) => cur.filter((id) => orders.some((o) => o.id === id)));
  }, [orders]);

  useEffect(() => {
    if (!selectedOrder) return;
    const latest = orders.find((o) => o.id === selectedOrder.id);
    if (latest) setSelectedOrder(latest);
  }, [orders, selectedOrder]);

  function clearFilters() {
    setSearch(''); setStatusFilter(''); setCityFilter(''); setDateFrom(''); setDateTo('');
  }

  function toggleOrderSelection(orderId: string) {
    setSelectedOrderIds((cur) => cur.includes(orderId) ? cur.filter((id) => id !== orderId) : [...cur, orderId]);
  }

  function toggleSelectAllFiltered() {
    setSelectedOrderIds((cur) => {
      if (allFilteredSelected) return cur.filter((id) => !filtered.some((o) => o.id === id));
      const merged = new Set(cur);
      filtered.forEach((o) => merged.add(o.id));
      return Array.from(merged);
    });
  }

  async function handleBulkStatusChange(status: OrderStatus) {
    if (selectedOrderIds.length === 0) return;
    await Promise.all(selectedOrderIds.map((id) => onStatusChange(id, status)));
  }

  function exportCSV() {
    const csvRows = filtered.map((order) => ({
      [ar ? 'رقم الطلب' : 'Order ID']: order.id,
      [ar ? 'اسم العميل' : 'Customer Name']: order.name,
      [ar ? 'الهاتف' : 'Phone']: order.phone,
      [ar ? 'المدينة' : 'City']: order.city,
      [ar ? 'الحالة' : 'Status']: order.status,
      [ar ? 'الإجمالي (جنيه)' : 'Total']: order.total ?? 0,
      [ar ? 'تاريخ الطلب' : 'Created At']: order.createdAt
        ? new Date(order.createdAt).toLocaleString(ar ? 'ar-EG' : 'en-GB')
        : '',
    }));
    downloadCSV(`orders_export_${new Date().toISOString().slice(0, 10)}.csv`, csvRows);
  }

  return (
    <>
      {/* Mini KPI strip */}
      <div className="grid gap-3 border-b border-slate-200 bg-slate-50/50 p-4 md:grid-cols-4">
        {[
          { labelEn: 'Orders today',   labelAr: 'طلبات اليوم',     value: ordersToday.length },
          { labelEn: 'Revenue today',  labelAr: 'إيرادات اليوم',   value: formatPrice(revenueToday, dashLang) },
          { labelEn: 'Pending',        labelAr: 'قيد الانتظار',    value: pendingOrders },
          { labelEn: 'Cancel rate',    labelAr: 'نسبة الإلغاء',    value: `${cancelRate.toFixed(1)}%` },
        ].map(({ labelEn, labelAr, value }) => (
          <div key={labelEn} className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <p className="text-xs font-bold uppercase text-gray-500">{ar ? labelAr : labelEn}</p>
            <p className="text-lg font-black text-gray-900" dir="ltr">{value}</p>
          </div>
        ))}
      </div>

      {/* Filters row */}
      <div className="border-b border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-xs font-black uppercase tracking-wide text-gray-500">{ar ? 'فلاتر الطلبات' : 'Order filters'}</p>
          {hasFilters && <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-black text-brand-700">{filtered.length} / {orders.length}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder={ar ? 'الاسم، الهاتف، المدينة، رقم الطلب، البريد…' : 'Name, phone, city, order ID, email…'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-base ltr:pl-8 rtl:pr-8"
          />
        </div>
        <select value={view} onChange={(e) => { setView(e.target.value as 'active' | 'archived'); setSelectedOrder(null); }} className="input-base w-auto min-w-[130px]" aria-label={ar ? 'عرض الطلبات' : 'Order view'}>
          <option value="active">{ar ? 'الطلبات النشطة' : 'Active orders'}</option>
          <option value="archived">{ar ? `المؤرشفة (${archivedCount})` : `Archived (${archivedCount})`}</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-base w-auto min-w-[130px]">
          <option value="">{ar ? 'جميع الحالات' : 'All statuses'}</option>
          {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map((s) => (
            <option key={s} value={s}>{ar ? ORDER_STATUS_I18N[s].ar : ORDER_STATUS_I18N[s].en}</option>
          ))}
        </select>
        {cities.length > 0 && (
          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="input-base w-auto min-w-[130px]">
            <option value="">{ar ? 'جميع المدن' : 'All cities'}</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <select value={orderSort} onChange={(e) => setOrderSort(e.target.value as typeof orderSort)} className="input-base w-auto min-w-[140px]">
          <option value="newest">{ar ? 'الأحدث أولاً' : 'Newest first'}</option>
          <option value="oldest">{ar ? 'الأقدم أولاً' : 'Oldest first'}</option>
          <option value="highest">{ar ? 'الأعلى قيمة' : 'Highest total'}</option>
          <option value="lowest">{ar ? 'الأقل قيمة' : 'Lowest total'}</option>
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input-base w-auto" title={ar ? 'من تاريخ' : 'From date'} />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input-base w-auto" title={ar ? 'إلى تاريخ' : 'To date'} />
        {hasFilters && (
          <button onClick={clearFilters} className="btn-outline text-xs">{ar ? 'مسح الفلاتر' : 'Clear filters'}</button>
        )}
          <button
            onClick={exportCSV}
            className="ms-auto flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 transition-colors active:scale-[0.98] hover:bg-brand-100"
            title={ar ? 'تصدير إلى CSV' : 'Export to CSV'}
          >
            ↓ {ar ? 'تصدير CSV' : 'Export CSV'}
            {hasFilters && <span className="rounded-full bg-brand-700 px-1.5 py-0.5 text-[9px] font-black text-white">{filtered.length}</span>}
          </button>
        </div>
      </div>

      {/* Bulk actions row */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <button onClick={toggleSelectAllFiltered} className="btn-outline px-3 py-1.5 text-xs">
          {allFilteredSelected ? (ar ? 'إلغاء تحديد المرشحة' : 'Unselect filtered') : (ar ? 'تحديد المرشحة' : 'Select filtered')}
        </button>
        <span className="text-xs font-semibold text-gray-500">{selectedOrderIds.length} {ar ? 'محدد' : 'selected'}</span>
        <div className="ms-auto flex flex-wrap gap-2">
          <button onClick={() => void handleBulkStatusChange('confirmed')} disabled={selectedOrderIds.length === 0} className="btn-outline px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60">
            {ar ? 'تأكيد المحدد' : 'Bulk confirm'}
          </button>
          <button onClick={() => void handleBulkStatusChange('shipped')} disabled={selectedOrderIds.length === 0} className="btn-outline px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60">
            {ar ? 'شحن المحدد' : 'Bulk mark shipped'}
          </button>
          <button onClick={() => void handleBulkStatusChange('cancelled')} disabled={selectedOrderIds.length === 0} className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60">
            {ar ? 'إلغاء المحدد' : 'Bulk cancel'}
          </button>
        </div>
      </div>

      <p className="border-b border-slate-200 px-4 py-2 text-xs font-semibold text-gray-500" dir="ltr">
        {filtered.length} {ar ? 'طلب' : (filtered.length === 1 ? 'order' : 'orders')}{hasFilters ? ` / ${orders.length}` : ''}
      </p>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-sm" dir="ltr">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              {[
                { en: 'select',   ar: '' },
                { en: 'order',    ar: 'الطلب' },
                { en: 'customer', ar: 'العميل' },
                { en: 'phone',    ar: 'الهاتف' },
                { en: 'city',     ar: 'المدينة' },
                { en: 'total',    ar: 'الإجمالي' },
                { en: 'flags',    ar: '' },
                { en: 'status',   ar: 'الحالة' },
                { en: 'date',     ar: 'التاريخ' },
                { en: '',         ar: '' },
              ].map((h, i) => (
                <th key={i} className="px-4 py-3 text-start font-black">{ar ? h.ar : h.en}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((order) => (
              <tr key={order.id} className="transition-colors hover:bg-brand-50/30">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selectedOrderIds.includes(order.id)}
                    onChange={() => toggleOrderSelection(order.id)}
                    className="h-4 w-4 rounded border-gray-300"
                    aria-label={`Select order ${order.id}`}
                  />
                </td>
                <td className="px-4 py-3 font-mono text-xs font-bold text-gray-400">#{order.id.slice(-8).toUpperCase()}</td>
                <td className="max-w-[140px] truncate px-4 py-3 font-semibold text-gray-800">{order.name}</td>
                <td className="px-4 py-3 font-semibold text-gray-600" dir="ltr">{order.phone}</td>
                <td className="px-4 py-3 text-gray-600">{order.city}</td>
                <td className="px-4 py-3 font-black text-gray-950" dir="ltr">{formatPrice(order.total, dashLang)}</td>
                <td className="min-w-0 max-w-[15rem] px-4 py-3 align-top">
                  <div className="mb-1"><PaymentBadges order={order} ar={ar} /></div>
                  <OrderIntelBadges order={order} allOrders={orders} ar={ar} />
                </td>
                <td className="px-4 py-3">
                  <div className="mb-1">
                    <OrderStatusBadge status={order.status} dashLang={dashLang} />
                  </div>
                  <select
                    value={order.status}
                    onChange={(e) => void onStatusChange(order.id, e.target.value as OrderStatus)}
                    className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-bold"
                    disabled={savingIds.includes(order.id)}
                  >
                    {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map((s) => (
                      <option key={s} value={s}>{ar ? ORDER_STATUS_I18N[s].ar : ORDER_STATUS_I18N[s].en}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-xs text-gray-500" dir="ltr">
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                    : '—'}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setSelectedOrder(order)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-bold text-gray-700 transition hover:border-gray-400 hover:bg-gray-50"
                  >
                    {ar ? 'التفاصيل' : 'Details'}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm font-semibold text-gray-500">
                  {orders.length === 0
                    ? (ar ? 'لا توجد طلبات بعد.' : 'No orders yet.')
                    : (ar ? 'لا توجد طلبات تطابق الفلاتر.' : 'No orders match the filters.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedOrder && (
        <OrderDetailDrawer
          order={selectedOrder}
          allOrders={everyOrder}
          savingIds={savingIds}
          onStatusChange={onStatusChange}
          onArchive={onArchive ? async (id, archived) => { await onArchive(id, archived); setSelectedOrder(null); } : undefined}
          onClose={() => setSelectedOrder(null)}
          dashLang={dashLang}
        />
      )}
    </>
  );
}

/** A product, or one color of a product sold in colors (then id is "<product id>::<color id>"). */
type InventoryItem = Product & { inventoryProductId?: string; inventoryVariantId?: string };

function InventoryPanel({
  title,
  items,
  savingIds,
  onAdjust,
  onRestock,
}: {
  title: string;
  items: InventoryItem[];
  savingIds: string[];
  onAdjust: (product: InventoryItem, delta: number) => Promise<void>;
  onRestock: (product: InventoryItem) => void | Promise<void>;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-200 p-5">
        <h2 className="text-lg font-black text-gray-950">{title}</h2>
      </div>
      <div className="divide-y divide-gray-100">
        {items.slice(0, 14).map((product) => (
          <div key={product.id} className="flex items-center gap-3 p-4">
            <ProductVisual icon={product.icon} imageUrl={product.imageUrl} size="sm" label="" className="h-14 w-16 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-gray-950">{product.name_en}</p>
              <p className="text-xs font-semibold text-gray-500">{product.category} - {product.stockCount} units</p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => void onAdjust(product, -1)} className="btn-outline px-2 py-1 text-xs" disabled={savingIds.includes(product.id)}>-</button>
              <button onClick={() => void onAdjust(product, 1)} className="btn-outline px-2 py-1 text-xs" disabled={savingIds.includes(product.id)}>+</button>
              <button onClick={() => void onRestock(product)} className="btn-outline px-3 py-2 text-xs" disabled={savingIds.includes(product.id)}>Restock</button>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="p-5 text-sm text-gray-500">No items.</p>}
      </div>
    </section>
  );
}

function SettingsCard({ title, rows }: { title: string; rows: string[] }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-black text-gray-950">{title}</h2>
      <div className="mt-4 space-y-2">
        {rows.map((row) => <div key={row} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-700">{row}</div>)}
      </div>
    </div>
  );
}

const statusConfig: Record<string, { label: string; labelAr: string; className: string }> = {
  pending:   { label: 'Pending',   labelAr: 'قيد الانتظار', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  confirmed: { label: 'Confirmed', labelAr: 'مؤكد',         className: 'border-blue-300 bg-blue-50 text-blue-800' },
  shipped:   { label: 'Shipped',   labelAr: 'تم الشحن',     className: 'border-brand-300 bg-brand-50 text-brand-800' },
  delivered: { label: 'Delivered', labelAr: 'تم التوصيل',   className: 'border-green-300 bg-green-50 text-green-800' },
  completed: { label: 'Completed', labelAr: 'مكتمل',        className: 'border-green-300 bg-green-50 text-green-800' },
  cancelled: { label: 'Cancelled', labelAr: 'ملغي',         className: 'border-red-300 bg-red-50 text-red-800' },
};

function CardPaymentInfo({ order, ar }: { order: AdminOrder; ar: boolean }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function verify() {
    setBusy(true);
    setNote('');
    try {
      const res = await adminApiJson<{ state?: { paymentStatus?: string | null } | null }>('/api/admin/payments/reconcile', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id }),
      });
      setNote(`${ar ? 'حالة الدفع من Geidea' : 'Geidea verified status'}: ${res.state?.paymentStatus ?? '-'} ${ar ? '(حدّث الصفحة)' : '(refresh to update)'}`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 space-y-1 rounded-lg border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700">
      <p>{ar ? 'البيئة' : 'Environment'}: <b>{(order.paymentEnvironment || '-').toUpperCase()}</b>{order.isTest ? (ar ? ' — طلب تجريبي، لا يُشحن' : ' — test order, do not ship') : ''}</p>
      {order.reference && <p>{ar ? 'رقم الطلب' : 'Order ref'}: <b dir="ltr">{order.reference}</b></p>}
      {order.paymentReference && <p>{ar ? 'مرجع الدفع' : 'Merchant ref'}: <b dir="ltr">{order.paymentReference}</b></p>}
      {order.gatewayOrderId && <p>Geidea order ID: <b dir="ltr" className="break-all">{order.gatewayOrderId}</b></p>}
      {order.paidAt && <p>{ar ? 'وقت التحقق من الدفع' : 'Payment verified at'}: <b dir="ltr">{new Date(order.paidAt).toLocaleString()}</b></p>}
      {order.paymentStatus === 'needs_review' && (
        <p className="font-bold text-purple-800">{ar ? 'تم استلام دفعة لطلب ملغي أو مدفوع مسبقًا — راجع واسترد المبلغ من بوابة Geidea إذا لزم.' : 'Payment received for a cancelled or already-paid order — review and refund in the Geidea portal if needed.'}</p>
      )}
      {order.paymentStatus === 'awaiting_payment' && (
        <p className="font-bold text-amber-800">{ar ? 'لا تشحن قبل تأكيد الدفع.' : 'Do not ship until payment is verified.'}</p>
      )}
      <button type="button" disabled={busy} onClick={() => void verify()} className="mt-1 rounded-md border border-gray-300 bg-white px-2 py-1 font-bold disabled:opacity-60">
        {busy ? '...' : (ar ? 'تحقق من Geidea' : 'Verify with Geidea')}
      </button>
      {note && <p className="font-semibold">{note}</p>}
    </div>
  );
}

function OrderStatusBadge({ status, dashLang }: { status: string; dashLang: 'en' | 'ar' }) {
  const config = statusConfig[status] ?? { label: status, labelAr: status, className: 'border-gray-200 bg-gray-50 text-gray-500' };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-black leading-none shadow-sm ${config.className}`}>
      {dashLang === 'ar' ? config.labelAr : config.label}
    </span>
  );
}

function RecentOrdersTable({
  orders,
  dashLang,
}: {
  orders: AdminOrder[];
  dashLang: 'en' | 'ar';
}) {
  if (orders.length === 0) {
    return (
      <div className="px-5 py-12 text-center">
        <ShoppingCart size={36} className="mx-auto mb-3 text-gray-200" />
        <p className="text-sm font-semibold text-gray-400">
          {dashLang === 'ar' ? 'لا توجد طلبات بعد.' : 'No orders yet.'}
        </p>
      </div>
    );
  }

  const thClass = `px-4 py-3 font-black ${dashLang === 'ar' ? 'text-right' : 'text-left'}`;
  const headers = dashLang === 'ar'
    ? ['الطلب', 'العميل', 'الهاتف', 'المدينة', 'الإجمالي', 'الحالة', 'التاريخ']
    : ['Order', 'Customer', 'Phone', 'City', 'Total', 'Status', 'Date'];

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            {headers.map((head) => <th key={head} className={thClass}>{head}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {orders.map((order) => (
            <tr key={order.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-mono text-xs font-bold text-gray-400">
                #{order.id.slice(-8).toUpperCase()}
              </td>
              <td className="px-4 py-3 font-semibold text-gray-800">{order.name}</td>
              <td className="px-4 py-3 font-semibold text-gray-600" dir="ltr">{order.phone}</td>
              <td className="px-4 py-3 font-semibold text-gray-600">{order.city}</td>
              <td className="px-4 py-3 font-black text-gray-950">
                {formatPrice(order.total, dashLang)}
              </td>
              <td className="px-4 py-3">
                <OrderStatusBadge status={order.status} dashLang={dashLang} />
              </td>
              <td className="px-4 py-3 text-xs text-gray-500">
                {order.createdAt
                  ? new Date(order.createdAt).toLocaleDateString(
                      dashLang === 'ar' ? 'ar-EG' : 'en-GB',
                      { day: '2-digit', month: 'short', year: 'numeric' },
                    )
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormField({
  label,
  error,
  required = false,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-800">
        {label}
        {required && <span className="ms-1 text-red-500">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}

function ImportSection({
  categories,
  language,
  assertAdminWriteAccess,
  onCategoryCreated,
  onProductsAdded,
  showMessage,
}: {
  categories: Category[];
  language: 'en' | 'ar';
  assertAdminWriteAccess: (table: string, operation: 'insert' | 'update' | 'delete' | 'upload') => Promise<void>;
  onCategoryCreated: (cat: Category) => void;
  onProductsAdded: (products: Product[]) => void;
  showMessage: (msg: string) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [catMode, setCatMode] = useState<'existing' | 'new'>('existing');
  const [selectedCat, setSelectedCat] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatNameAr, setNewCatNameAr] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);
  const [catError, setCatError] = useState('');
  const [paste, setPaste] = useState('');
  const [parsed, setParsed] = useState<ParsedProduct[]>([]);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [importing, setImporting] = useState(false);

  const validCount = parsed.filter((p) => p.valid).length;
  const invalidCount = parsed.length - validCount;

  async function handleCreateCat() {
    if (!newCatName.trim()) { setCatError(language === 'ar' ? 'الاسم مطلوب' : 'Name required'); return; }
    setCreatingCat(true);
    setCatError('');
    try {
      await assertAdminWriteAccess('categories', 'insert');
      const slug = slugify(newCatName);
      const j = await adminApiJson<{ category: Row }>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name_en: newCatName.trim(),
          name_ar: newCatNameAr.trim() || newCatName.trim(),
          slug,
          parent_slug: null,
        }),
      });
      if (!j.category) throw new Error('No data returned');
      const newCat = normalizeCategory(j.category as Row);
      onCategoryCreated(newCat);
      setSelectedCat(newCat.name);
      setCatMode('existing');
      setNewCatName('');
      setNewCatNameAr('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setCreatingCat(false);
    }
  }

  function handleParse() {
    const result = parseBulkPaste(paste);
    setParsed(result);
    setStep(3);
  }

  async function handleImportAll() {
    const toImport = parsed.filter((p) => p.valid);
    if (!toImport.length) return;
    setImporting(true);
    const importResults: ImportResult[] = [];
    const addedProducts: Product[] = [];

    for (const p of toImport) {
      const isCheapest = !!(p.marketPrice && p.price < p.marketPrice);
      const payload = {
        name: p.name,
        price: p.price,
        market_price: p.marketPrice,
        stock: p.stock,
        image: p.image || null,
        description: p.description || null,
        category: selectedCat,
        competitor_name: p.referenceSource || null,
        competitor_url: p.referenceUrl || null,
        is_active: true,
        is_cheapest: isCheapest,
      };
      try {
        await assertAdminWriteAccess('products', 'insert');
        const j = await adminApiJson<{ product: Row }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (j.product) addedProducts.push(normalizeProduct(j.product as Row));
        importResults.push({ index: p.index, name: p.name, success: true, message: language === 'ar' ? 'تم الاستيراد' : 'Imported' });
      } catch (err) {
        importResults.push({ index: p.index, name: p.name, success: false, message: err instanceof Error ? err.message : 'Failed' });
      }
    }

    if (addedProducts.length) onProductsAdded(addedProducts);
    setResults(importResults);
    setImporting(false);
    setStep(4);
    const successCount = importResults.filter((r) => r.success).length;
    showMessage(language === 'ar' ? `تم استيراد ${successCount} منتج.` : `${successCount} product(s) imported.`);
  }

  function resetImport() {
    setStep(1);
    setSelectedCat('');
    setPaste('');
    setParsed([]);
    setResults([]);
    setCatMode('existing');
  }

  const stepLabels = language === 'ar'
    ? ['القسم', 'اللصق', 'المعاينة', 'النتائج']
    : ['Category', 'Paste', 'Preview', 'Results'];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          {([1, 2, 3, 4] as const).map((n, i) => (
            <div key={n} className="flex items-center gap-1">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${step >= n ? 'bg-brand-700 text-white' : 'bg-gray-200 text-gray-400'}`}>{n}</div>
              <span className={`text-xs font-semibold ${step >= n ? 'text-gray-700' : 'text-gray-400'}`}>{stepLabels[i]}</span>
              {i < 3 && <div className={`mx-1 h-0.5 w-6 ${step > n ? 'bg-brand-700' : 'bg-gray-200'}`} />}
            </div>
          ))}
        </div>
      </div>

      {step === 1 && (
        <ControlPanel title={language === 'ar' ? 'الخطوة 1: اختر أو أنشئ قسماً' : 'Step 1: Select or Create a Category'}>
          <div className="space-y-4 p-5">
            <div className="flex gap-2">
              {(['existing', 'new'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setCatMode(mode)}
                  className={`rounded-lg border px-4 py-2 text-sm font-bold transition ${catMode === mode ? 'border-gray-950 bg-gray-950 text-white' : 'border-gray-200 text-gray-500 hover:border-gray-400'}`}
                >
                  {mode === 'existing'
                    ? (language === 'ar' ? 'قسم موجود' : 'Existing category')
                    : (language === 'ar' ? 'قسم جديد' : 'Create new category')}
                </button>
              ))}
            </div>

            {catMode === 'existing' && (
              <select
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value)}
                className="input-base"
              >
                <option value="">{language === 'ar' ? 'اختر القسم' : 'Select category'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            )}

            {catMode === 'new' && (
              <div className="space-y-3">
                <input
                  value={newCatName}
                  onChange={(e) => { setNewCatName(e.target.value); setCatError(''); }}
                  className={`input-base ${catError ? 'border-red-400' : ''}`}
                  placeholder={language === 'ar' ? 'اسم القسم بالإنجليزية' : 'Category name in English'}
                />
                <input
                  value={newCatNameAr}
                  onChange={(e) => setNewCatNameAr(e.target.value)}
                  className="input-base"
                  placeholder={language === 'ar' ? 'اسم القسم بالعربية (اختياري)' : 'Arabic name (optional)'}
                  dir="rtl"
                />
                {catError && <p className="text-xs font-semibold text-red-600">{catError}</p>}
                <button onClick={() => void handleCreateCat()} disabled={creatingCat} className="btn-primary">
                  {creatingCat && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
                  {language === 'ar' ? 'إنشاء القسم' : 'Create Category'}
                </button>
                {selectedCat && (
                  <p className="text-sm font-bold text-green-700">✓ {language === 'ar' ? 'تم الإنشاء:' : 'Created:'} {selectedCat}</p>
                )}
              </div>
            )}

            <div className="pt-1">
              <button onClick={() => setStep(2)} disabled={!selectedCat} className="btn-primary">
                {language === 'ar' ? 'التالي →' : 'Next →'}
              </button>
              {selectedCat && (
                <p className="mt-2 text-xs text-gray-500">
                  {language === 'ar' ? 'القسم المحدد:' : 'Selected:'} <strong className="text-gray-950">{selectedCat}</strong>
                </p>
              )}
            </div>
          </div>
        </ControlPanel>
      )}

      {step === 2 && (
        <ControlPanel title={language === 'ar' ? 'الخطوة 2: الصق بيانات المنتجات' : 'Step 2: Paste Product Data'}>
          <div className="space-y-4 p-5">
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
              <p className="mb-2 text-xs font-bold text-gray-700">{language === 'ar' ? 'صيغة كل منتج:' : 'Format per product:'}</p>
              <pre className="text-xs text-gray-500 leading-5">{`Name: Product name
Price: 1500
Market Price: 2000
Stock: 10
Image: https://...
Description: Short description
Source: website
URL: https://...`}</pre>
              <p className="mt-2 text-xs text-gray-400">{language === 'ar' ? 'افصل بين المنتجات بـ ---' : 'Separate products with ---'}</p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-600">
              {language === 'ar'
                ? `القسم: ${selectedCat} — سيُطبق تلقائياً على كل المنتجات`
                : `Category: ${selectedCat} — auto-applied to every product`}
            </div>

            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={18}
              className="input-base resize-y font-mono text-sm"
              placeholder={`Name: Delonghi Espresso\nPrice: 4500\nMarket Price: 5200\nStock: 8\nDescription: 15 bar pump\n---\nName: Nespresso Vertuo\nPrice: 3200\nStock: 15`}
              dir="ltr"
            />

            <div className="flex gap-3">
              <button onClick={handleParse} disabled={!paste.trim()} className="btn-primary">
                {language === 'ar' ? 'معاينة المنتجات →' : 'Preview Products →'}
              </button>
              <button onClick={() => setStep(1)} className="btn-outline">
                {language === 'ar' ? '← رجوع' : '← Back'}
              </button>
            </div>
          </div>
        </ControlPanel>
      )}

      {step === 3 && (
        <ControlPanel title={language === 'ar' ? 'الخطوة 3: المعاينة' : 'Step 3: Preview'}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-black text-green-700">
                ✓ {validCount} {language === 'ar' ? 'صالح' : 'valid'}
              </span>
              {invalidCount > 0 && (
                <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700">
                  ✗ {invalidCount} {language === 'ar' ? 'غير صالح (سيتم تجاهله)' : 'invalid (skipped)'}
                </span>
              )}
              <span className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-500">
                {language === 'ar' ? 'القسم:' : 'Category:'} <strong className="text-gray-950">{selectedCat}</strong>
              </span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => void handleImportAll()} disabled={importing || validCount === 0} className="btn-primary">
                {importing && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
                {importing
                  ? (language === 'ar' ? 'جارٍ الاستيراد...' : 'Importing...')
                  : (language === 'ar' ? `استيراد ${validCount} منتج` : `Import ${validCount} product${validCount !== 1 ? 's' : ''}`)}
              </button>
              <button onClick={() => setStep(2)} disabled={importing} className="btn-outline">
                {language === 'ar' ? 'تعديل' : 'Edit'}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {['#', 'name', 'price', 'ref. price', 'stock', 'status'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-black">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {parsed.map((p) => (
                  <tr key={p.index} className={p.valid ? 'hover:bg-gray-50' : 'bg-red-50'}>
                    <td className="px-4 py-3 font-mono text-xs text-gray-400">{p.index}</td>
                    <td className="px-4 py-3 font-semibold text-gray-950">{p.name || <span className="italic text-gray-400">—</span>}</td>
                    <td className="px-4 py-3 font-semibold">{p.price > 0 ? formatPrice(p.price, language) : <span className="text-red-500">—</span>}</td>
                    <td className="px-4 py-3 text-gray-400">{p.marketPrice ? formatPrice(p.marketPrice, language) : '—'}</td>
                    <td className="px-4 py-3 text-gray-700">{p.stock}</td>
                    <td className="px-4 py-3">
                      {p.valid
                        ? <span className="rounded-full bg-green-50 px-2 py-1 text-[10px] font-black text-green-700">✓ {language === 'ar' ? 'صالح' : 'valid'}</span>
                        : (
                          <div>
                            <span className="rounded-full bg-red-100 px-2 py-1 text-[10px] font-black text-red-700">✗ {language === 'ar' ? 'خطأ' : 'error'}</span>
                            <p className="mt-1 text-[10px] text-red-600">{p.errors.join(' · ')}</p>
                          </div>
                        )}
                    </td>
                  </tr>
                ))}
                {parsed.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-400">{language === 'ar' ? 'لا توجد منتجات.' : 'No products parsed.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </ControlPanel>
      )}

      {step === 4 && (
        <ControlPanel title={language === 'ar' ? 'الخطوة 4: نتائج الاستيراد' : 'Step 4: Import Results'}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-black text-green-700">
                ✓ {results.filter((r) => r.success).length} {language === 'ar' ? 'نجح' : 'succeeded'}
              </span>
              {results.filter((r) => !r.success).length > 0 && (
                <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700">
                  ✗ {results.filter((r) => !r.success).length} {language === 'ar' ? 'فشل' : 'failed'}
                </span>
              )}
            </div>
            <button onClick={resetImport} className="btn-primary">
              {language === 'ar' ? '← استيراد آخر' : '← Import More'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {['#', 'name', '', 'message'].map((h, i) => (
                    <th key={i} className="px-4 py-3 text-left font-black">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {results.map((r) => (
                  <tr key={r.index} className={r.success ? 'hover:bg-gray-50' : 'bg-red-50'}>
                    <td className="px-4 py-3 font-mono text-xs text-gray-400">{r.index}</td>
                    <td className="px-4 py-3 font-semibold text-gray-950">{r.name}</td>
                    <td className="px-4 py-3">
                      {r.success
                        ? <span className="rounded-full bg-green-50 px-2 py-1 text-[10px] font-black text-green-700">✓</span>
                        : <span className="rounded-full bg-red-100 px-2 py-1 text-[10px] font-black text-red-700">✗</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ControlPanel>
      )}
    </div>
  );
}

export function AdminControlSystem(props: { initialSection?: Section }) {
  return (
    <Suspense
      fallback={(
        <div className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-2 bg-[#F7F4EF] p-10 text-center text-sm font-semibold text-gray-600">
          Loading administration…
        </div>
      )}
    >
      <AdminControlSystemImpl {...props} />
    </Suspense>
  );
}
