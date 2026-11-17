'use client';

import { useEffect, useState } from 'react';
import { adminApiJson } from '@/lib/adminApiClient';
import { formatPrice } from '@/lib/format';

type Range = 'today' | '7d' | '30d';
type Pair = { name: string; value: number };
type Ga4 =
  | { connected: false; missing?: string[]; error?: string }
  | {
    connected: true;
    totals: { users: number; sessions: number; pageViews: number; newUsers: number; addToCarts: number; checkouts: number; purchases: number; revenue: number; conversionRate: number };
    trend: { label: string; users: number; sessions: number }[];
    pages: { name: string; views: number; users: number }[];
    products: { name: string; views: number; addedToCart: number }[];
    sources: Pair[]; channels: Pair[]; devices: Pair[]; geo: Pair[]; visitors: Pair[];
  };
type Data = {
  ok: true;
  generatedAt: string;
  orders: { orders: number; cancelled: number; revenue: number; daily: { date: string; orders: number; revenue: number }[]; governorates: { name: string; orders: number }[] };
  ga4: Ga4;
};

const n = (v: number) => new Intl.NumberFormat('en-US').format(Math.round(v));

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-xl font-black text-gray-950">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-gray-500">{hint}</p>}
    </div>
  );
}

function Bars({ title, rows, unit }: { title: string; rows: Pair[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <h3 className="mb-2 text-sm font-bold text-gray-950">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-gray-500">No data for this period.</p> : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.name} className="text-xs">
              <div className="flex justify-between gap-2"><span className="truncate text-gray-700" dir="auto">{r.name}</span><span className="shrink-0 font-bold text-gray-950">{n(r.value)}{unit ?? ''}</span></div>
              <div className="mt-0.5 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${(r.value / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Trend({ title, points }: { title: string; points: { label: string; value: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <h3 className="mb-2 text-sm font-bold text-gray-950">{title}</h3>
      <div className="flex h-32 items-end gap-0.5" role="img" aria-label={title}>
        {points.map((p) => (
          <div key={p.label} className="group relative flex-1" title={`${p.label}: ${n(p.value)}`}>
            <div className="rounded-t bg-brand-600/80 group-hover:bg-brand-700" style={{ height: `${Math.max(2, (p.value / max) * 128)}px` }} />
          </div>
        ))}
      </div>
      {points.length > 0 && <div className="mt-1 flex justify-between text-[10px] text-gray-500"><span>{points[0].label}</span><span>{points[points.length - 1].label}</span></div>}
    </div>
  );
}

const fmtGaDate = (v: string) => (/^\d{8}$/.test(v) ? `${v.slice(6, 8)}/${v.slice(4, 6)}` : /^\d{1,2}$/.test(v) ? `${v}:00` : v);

export default function AdminAnalyticsPanel({ dashLang }: { dashLang: 'en' | 'ar' }) {
  const ar = dashLang === 'ar';
  const [range, setRange] = useState<Range>('7d');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    adminApiJson<Data>(`/api/admin/analytics?range=${range}`)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Could not load analytics.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [range]);

  const ga = data?.ga4;
  const ranges: { key: Range; en: string; ar: string }[] = [
    { key: 'today', en: 'Today', ar: 'اليوم' }, { key: '7d', en: '7 days', ar: '7 أيام' }, { key: '30d', en: '30 days', ar: '30 يومًا' },
  ];

  return (
    <div className="space-y-4 p-3 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Date range">
          {ranges.map((r) => (
            <button key={r.key} type="button" onClick={() => setRange(r.key)} aria-pressed={range === r.key}
              className={`rounded-md px-3 py-1.5 text-xs font-bold ${range === r.key ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-600'}`}>
              {ar ? r.ar : r.en}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-gray-500">{loading ? (ar ? 'جارٍ التحميل…' : 'Loading…') : data ? `${ar ? 'آخر تحديث' : 'Updated'} ${new Date(data.generatedAt).toLocaleTimeString(ar ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })} · ${ar ? 'يُحدَّث كل 10 دقائق' : 'refreshes every 10 min'}` : ''}</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}

      {data && (
        <>
          <section>
            <h3 className="mb-2 text-xs font-black uppercase tracking-wide text-gray-500">{ar ? 'طلبات الموقع (قاعدة بيانات homeX)' : 'Website orders (homeX database)'}</h3>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Kpi label={ar ? 'الطلبات' : 'Orders'} value={n(data.orders.orders)} hint={data.orders.cancelled ? `${data.orders.cancelled} ${ar ? 'ملغي (غير محسوب)' : 'cancelled (excluded)'}` : undefined} />
              <Kpi label={ar ? 'قيمة الطلبات' : 'Order value'} value={formatPrice(data.orders.revenue, dashLang)} hint={ar ? 'الدفع عند الاستلام، غير محصّل بالضرورة' : 'COD — not necessarily collected'} />
              <Kpi label={ar ? 'متوسط الطلب' : 'Average order'} value={data.orders.orders ? formatPrice(data.orders.revenue / data.orders.orders, dashLang) : '—'} />
              <Kpi label={ar ? 'معدل التحويل' : 'Conversion rate'} value={ga?.connected ? `${(ga.totals.conversionRate * 100).toFixed(2)}%` : '—'} hint={ga?.connected ? (ar ? 'مشتريات GA4 ÷ الجلسات' : 'GA4 purchases ÷ sessions') : (ar ? 'يتطلب GA4' : 'Needs GA4 connection')} />
            </div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <Trend title={ar ? 'الطلبات يوميًا' : 'Orders per day'} points={data.orders.daily.map((d) => ({ label: d.date.slice(5), value: d.orders }))} />
              <Bars title={ar ? 'الطلبات حسب المحافظة' : 'Orders by governorate'} rows={data.orders.governorates.map((g) => ({ name: g.name, value: g.orders }))} />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-black uppercase tracking-wide text-gray-500">{ar ? 'زيارات الموقع (Google Analytics 4)' : 'Website traffic (Google Analytics 4)'}</h3>
            {!ga?.connected ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-bold">{ar ? 'تقارير GA4 غير متصلة بعد.' : 'GA4 reporting is not connected yet.'}</p>
                <p className="mt-1 text-xs">{ar ? 'التتبّع على الموقع يعمل؛ لعرض الأرقام هنا يلزم:' : 'Website tracking is working; to show the numbers here the server needs:'}</p>
                <ul className="mt-1 list-disc ps-5 text-xs">
                  {(ga?.missing?.length ? ga.missing : [ga?.error === 'GA4_PERMISSION_DENIED' ? 'Grant the service account Viewer access on the GA4 property' : `GA4 request failed (${ga?.error ?? 'unknown'})`]).map((m) => <li key={m}>{m}</li>)}
                </ul>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <Kpi label={ar ? 'المستخدمون' : 'Users'} value={n(ga.totals.users)} hint={`${n(ga.totals.newUsers)} ${ar ? 'جديد' : 'new'}`} />
                  <Kpi label={ar ? 'الجلسات' : 'Sessions'} value={n(ga.totals.sessions)} />
                  <Kpi label={ar ? 'مشاهدات الصفحات' : 'Page views'} value={n(ga.totals.pageViews)} />
                  <Kpi label={ar ? 'إيراد مشتريات GA4' : 'GA4 purchase revenue'} value={formatPrice(ga.totals.revenue, dashLang)} hint={`${n(ga.totals.purchases)} ${ar ? 'عملية شراء' : 'purchases'}`} />
                  <Kpi label={ar ? 'إضافة للسلة' : 'Add to cart'} value={n(ga.totals.addToCarts)} />
                  <Kpi label={ar ? 'بدء الدفع' : 'Begin checkout'} value={n(ga.totals.checkouts)} />
                  <Kpi label={ar ? 'المشتريات' : 'Purchases'} value={n(ga.totals.purchases)} />
                  <Kpi label={ar ? 'معدل التحويل' : 'Conversion'} value={`${(ga.totals.conversionRate * 100).toFixed(2)}%`} />
                </div>
                <Trend title={ar ? 'المستخدمون' : 'Users over time'} points={ga.trend.map((p) => ({ label: fmtGaDate(p.label), value: p.users }))} />
                <div className="grid gap-2 md:grid-cols-2">
                  <Bars title={ar ? 'أكثر الصفحات زيارة' : 'Top pages'} rows={ga.pages.map((p) => ({ name: p.name, value: p.views }))} />
                  <Bars title={ar ? 'أكثر المنتجات مشاهدة' : 'Top viewed products'} rows={ga.products.map((p) => ({ name: p.name, value: p.views }))} />
                  <Bars title={ar ? 'قنوات الزيارات' : 'Traffic channels'} rows={ga.channels} />
                  <Bars title={ar ? 'المصدر / الوسيط' : 'Source / medium'} rows={ga.sources} />
                  <Bars title={ar ? 'الأجهزة' : 'Devices'} rows={ga.devices} />
                  <Bars title={ar ? 'جديد / عائد' : 'New vs returning'} rows={ga.visitors} />
                  <Bars title={ar ? 'الدولة / المدينة' : 'Country / city'} rows={ga.geo} />
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
