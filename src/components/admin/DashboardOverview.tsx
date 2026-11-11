'use client';

import { useEffect, useState } from 'react';
import { LayoutDashboard, Package, ShoppingCart, Tag } from 'lucide-react';
import { adminApiJson } from '@/lib/adminApiClient';
import { formatPrice } from '@/lib/format';
import type { AdminAlert } from '@/components/admin/AdminNotifications';

export type ProductStats = { total: number; published: number; drafts: number; on_hold: number | null; drafts_needing_price: number | null };

/**
 * Compact dashboard summary from global database totals (never the paginated product list):
 * products, orders, order value (cancelled excluded), attention count, alerts and quick links.
 */
export default function DashboardOverview({ ar, stats, ordersTotal, ordersPending, orderValue, alerts, onOpen, onAlert }: {
  ar: boolean;
  stats: ProductStats | null;
  ordersTotal: number;
  ordersPending: number;
  orderValue: number;
  alerts: AdminAlert[];
  onOpen: (section: string) => void;
  onAlert: (a: AdminAlert) => void;
}) {
  const tx = (en: string, a: string) => (ar ? a : en);
  const lang = ar ? 'ar' : 'en';
  const [liveComparisons, setLiveComparisons] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    adminApiJson<{ overview?: { live?: number } }>('/api/admin/price-intel')
      .then((r) => { if (alive && typeof r.overview?.live === 'number') setLiveComparisons(r.overview.live); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const urgent = alerts.filter((a) => a.tone !== 'info').length;

  const tiles: { label: string; value: string; sub: string; section: string }[] = [
    {
      label: tx('Products', 'المنتجات'),
      value: stats ? String(stats.total) : '—',
      sub: stats ? tx(`${stats.published} published · ${stats.drafts} hidden/draft`, `${stats.published} منشور · ${stats.drafts} مخفي/مسودة`) : tx('Unavailable', 'غير متاح'),
      section: 'Products',
    },
    {
      label: tx('Orders', 'الطلبات'),
      value: String(ordersTotal),
      sub: tx(`${ordersPending} pending`, `${ordersPending} قيد الانتظار`),
      section: 'Orders',
    },
    {
      label: tx('Order value', 'قيمة الطلبات'),
      value: formatPrice(orderValue, lang),
      sub: tx('Excludes cancelled · COD', 'بدون الملغي · دفع عند الاستلام'),
      section: 'Orders',
    },
    {
      label: tx('Needs attention', 'محتاج انتباه'),
      value: String(urgent),
      sub: tx('See the bell for details', 'التفاصيل في الجرس'),
      section: alerts[0]?.section ?? 'Dashboard',
    },
  ];

  const links = [
    { label: tx('Products', 'المنتجات'), section: 'Products', icon: Package },
    { label: tx('Orders', 'الطلبات'), section: 'Orders', icon: ShoppingCart },
    { label: tx('Offers & Pricing', 'العروض والأسعار'), section: 'Offers', icon: Tag },
    { label: tx('Homepage', 'الصفحة الرئيسية'), section: 'Homepage', icon: LayoutDashboard },
  ];

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {tiles.map((t) => (
          <button key={t.label} type="button" onClick={() => onOpen(t.section)} className="min-w-0 bg-white p-4 text-start hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t.label}</p>
            <p className="mt-1 truncate text-xl font-black text-gray-950 sm:text-2xl" dir="ltr">{t.value}</p>
            <p className="mt-0.5 truncate text-xs text-gray-500">{t.sub}</p>
          </button>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-black text-gray-950">{tx('Alerts', 'التنبيهات')}</h2>
          {alerts.length === 0 ? (
            <p className="px-4 py-4 text-sm font-semibold text-green-700">{tx('Nothing needs attention right now.', 'مفيش حاجة محتاجة انتباه دلوقتي.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {alerts.slice(0, 5).map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onAlert(a)} className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm hover:bg-slate-50">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${a.tone === 'urgent' ? 'bg-red-500' : a.tone === 'warn' ? 'bg-amber-500' : 'bg-blue-500'}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-semibold text-gray-800">{a.title}</span>
                    <span className="shrink-0 text-xs font-bold text-brand-700">{tx('Open', 'افتح')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-black text-gray-950">{tx('Quick links', 'روابط سريعة')}</h2>
          <div className="grid grid-cols-2 gap-2 p-3">
            {links.map(({ label, section, icon: Icon }) => (
              <button key={section} type="button" onClick={() => onOpen(section)} className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-bold text-gray-800 hover:border-brand-200 hover:bg-brand-50/40">
                <Icon size={15} className="shrink-0 text-brand-700" aria-hidden />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          {liveComparisons !== null ? (
            <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-gray-500">
              {tx(`${liveComparisons} active market comparisons (5%+ saving)`, `${liveComparisons} مقارنة سوق فعالة (توفير 5% أو أكتر)`)}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
