'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell } from 'lucide-react';

/** One genuine, data-backed admin alert. `signature` changes when the underlying count changes, so it shows as unread again. */
export type AdminAlert = {
  id: string;
  tone: 'urgent' | 'warn' | 'info';
  title: string;
  body?: string;
  section: string;
  /** Optional product search applied when the alert opens the Products section. */
  productSearch?: string;
  signature: string;
};

export type AlertInputs = {
  ar: boolean;
  pendingOrders: number;
  newContacts: number;
  pendingReviews: number;
  lowStock: { soldOut: number; one: number; two: number } | null;
  draftsNeedingPrice: number | null;
  onHold: number | null;
};

/** Builds alerts only from real counts; nothing is shown when a count is zero or unknown. */
export function buildAdminAlerts(i: AlertInputs): AdminAlert[] {
  const tx = (en: string, ar: string) => (i.ar ? ar : en);
  const out: AdminAlert[] = [];
  if (i.pendingOrders > 0) {
    out.push({ id: 'orders-pending', tone: 'urgent', section: 'Orders', signature: `o${i.pendingOrders}`,
      title: tx(`${i.pendingOrders} order${i.pendingOrders === 1 ? '' : 's'} waiting for confirmation`, `${i.pendingOrders} طلب في انتظار التأكيد`) });
  }
  if (i.lowStock && i.lowStock.soldOut > 0) {
    out.push({ id: 'stock-out', tone: 'urgent', section: 'Inventory', signature: `s${i.lowStock.soldOut}`,
      title: tx(`${i.lowStock.soldOut} published product${i.lowStock.soldOut === 1 ? '' : 's'} sold out`, `${i.lowStock.soldOut} منتج منشور نفد`) });
  }
  if (i.lowStock && i.lowStock.one + i.lowStock.two > 0) {
    const n = i.lowStock.one + i.lowStock.two;
    out.push({ id: 'stock-low', tone: 'warn', section: 'Inventory', signature: `l${i.lowStock.one}-${i.lowStock.two}`,
      title: tx(`${n} product${n === 1 ? '' : 's'} with only 1–2 units left`, `${n} منتج فاضل منه 1–2 قطعة`) });
  }
  if (i.newContacts > 0) {
    out.push({ id: 'contacts-new', tone: 'info', section: 'Contacts', signature: `c${i.newContacts}`,
      title: tx(`${i.newContacts} new contact message${i.newContacts === 1 ? '' : 's'}`, `${i.newContacts} رسالة تواصل جديدة`) });
  }
  if (i.pendingReviews > 0) {
    out.push({ id: 'reviews-pending', tone: 'info', section: 'Reviews', signature: `r${i.pendingReviews}`,
      title: tx(`${i.pendingReviews} review${i.pendingReviews === 1 ? '' : 's'} waiting for approval`, `${i.pendingReviews} تقييم في انتظار الموافقة`) });
  }
  if (i.draftsNeedingPrice) {
    out.push({ id: 'drafts-price', tone: 'warn', section: 'Products', signature: `d${i.draftsNeedingPrice}`,
      title: tx(`${i.draftsNeedingPrice} draft product${i.draftsNeedingPrice === 1 ? '' : 's'} need a selling price`, `${i.draftsNeedingPrice} منتج مسودة محتاج سعر بيع`),
      body: tx('Unpublished until you add price, stock and photo.', 'مش منشور لحد ما تضيف السعر والمخزون والصورة.') });
  }
  if (i.onHold) {
    out.push({ id: 'products-hold', tone: 'info', section: 'Products', signature: `h${i.onHold}`,
      title: tx(`${i.onHold} approved product${i.onHold === 1 ? '' : 's'} hidden (on hold)`, `${i.onHold} منتج معتمد مخفي (معلّق)`) });
  }
  return out;
}

const SEEN_KEY = 'hx_admin_seen_alerts';
function readSeen(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

const TONE: Record<AdminAlert['tone'], string> = {
  urgent: 'bg-red-500',
  warn: 'bg-amber-500',
  info: 'bg-blue-500',
};

/** Header bell: real alerts only, unread dot until opened, each alert links to its Admin section. */
export function AdminNotificationBell({ alerts, ar, onOpen }: { alerts: AdminAlert[]; ar: boolean; onOpen: (a: AdminAlert) => void }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Record<string, string>>({});
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setSeen(readSeen()), []);
  const unread = useMemo(() => alerts.filter((a) => seen[a.id] !== a.signature).length, [alerts, seen]);

  useEffect(() => {
    if (!open) return;
    const next = { ...readSeen() };
    for (const a of alerts) next[a.id] = a.signature;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
    const t = window.setTimeout(() => setSeen(next), 1200);
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { window.clearTimeout(t); document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open, alerts]);

  const tx = (en: string, a: string) => (ar ? a : en);
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog"
        aria-label={unread ? tx(`Notifications, ${unread} unread`, `الإشعارات، ${unread} غير مقروء`) : tx('Notifications', 'الإشعارات')}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50">
        <Bell size={18} aria-hidden />
        {unread > 0 ? (
          <span className="absolute -end-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white" dir="ltr">{unread}</span>
        ) : null}
      </button>
      {open ? (
        <div role="dialog" aria-label={tx('Notifications', 'الإشعارات')}
          className="absolute end-0 top-[calc(100%+0.4rem)] z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white shadow-xl">
          <p className="border-b border-gray-100 px-4 py-2.5 text-sm font-black text-gray-950">{tx('Notifications', 'الإشعارات')}</p>
          {alerts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm font-semibold text-gray-500">{tx('Nothing needs attention right now.', 'مفيش حاجة محتاجة انتباه دلوقتي.')}</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-gray-100 overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { setOpen(false); onOpen(a); }} className="flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-gray-50">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[a.tone]}`} aria-hidden />
                    <span className="min-w-0">
                      <span className={`block text-sm ${seen[a.id] !== a.signature ? 'font-black text-gray-950' : 'font-semibold text-gray-700'}`}>{a.title}</span>
                      {a.body ? <span className="mt-0.5 block text-xs text-gray-500">{a.body}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
