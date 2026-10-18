'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/format';
import { useLanguage } from '@/context/LanguageContext';

interface AccountOrder {
  id: string;
  total: number;
  status: string;
  created_at: string;
}

const STATUS_AR: Record<string, string> = {
  pending: 'قيد المراجعة',
  confirmed: 'تم التأكيد',
  processing: 'قيد التجهيز',
  shipped: 'تم الشحن',
  delivered: 'تم التوصيل',
  cancelled: 'ملغي',
};

export default function AccountOrdersPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<AccountOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const currentUser = sessionData.session?.user ?? null;
        if (!active) return;
        setUser(currentUser);

        if (!currentUser?.email) {
          setOrders([]);
          setLoading(false);
          return;
        }

        const accessToken = sessionData.session?.access_token ?? '';
        if (!accessToken) {
          throw new Error('Session expired.');
        }
        const res = await fetch('/api/store/account-orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: accessToken }),
        });
        const body = await res.json().catch(() => ({})) as { ok?: boolean; orders?: AccountOrder[]; error?: string };
        if (!res.ok || !body.ok) {
          throw new Error(body.error || 'Could not load orders.');
        }
        if (!active) return;
        setOrders(body.orders ?? []);
      } catch {
        if (!active) return;
        setError(true);
      } finally {
        if (!active) return;
        setLoading(false);
      }
    }

    void loadOrders();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="container-main py-16 text-sm font-semibold text-gray-600" role="status">{ar ? 'جاري تحميل الطلبات...' : 'Loading orders...'}</div>;
  }

  if (!user) {
    return (
      <div className="container-main py-12">
        <div className="mx-auto max-w-lg rounded-xl border border-store-divider bg-white p-6">
          <h1 className="text-2xl font-bold text-store-navy">{ar ? 'طلباتي' : 'My orders'}</h1>
          <p className="mt-2 text-sm text-gray-600">{ar ? 'سجّل الدخول لعرض سجل طلباتك.' : 'Sign in to see your order history.'}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/account/login" className="btn-primary">{ar ? 'تسجيل الدخول' : 'Sign in'}</Link>
            <Link href="/account/register" className="btn-outline">{ar ? 'إنشاء حساب' : 'Create account'}</Link>
          </div>
        </div>
      </div>
    );
  }

  const heads = ar ? ['رقم الطلب', 'التاريخ', 'الإجمالي', 'الحالة'] : ['Order', 'Date', 'Total', 'Status'];

  return (
    <div className="container-main py-12">
      <div className="rounded-xl border border-store-divider bg-white">
        <div className="border-b border-store-divider px-5 py-4">
          <h1 className="text-2xl font-bold text-store-navy">{ar ? 'طلباتي' : 'My orders'}</h1>
          <p className="mt-1 break-all text-sm text-gray-600" dir="ltr">{user.email}</p>
        </div>

        {error ? (
          <div className="px-5 py-6">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
              {ar ? 'تعذّر تحميل طلباتك الآن. حاول مرة أخرى بعد قليل.' : 'Your orders can’t be loaded right now. Try again in a moment.'}
            </p>
          </div>
        ) : orders.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-lg font-bold text-gray-900">{ar ? 'لا توجد طلبات بعد.' : 'No orders yet.'}</p>
            <p className="mt-2 text-sm text-gray-600">{ar ? 'ستظهر طلباتك هنا بعد أول عملية شراء.' : 'Your orders will appear here after your first purchase.'}</p>
            <Link href="/products" className="btn-primary mt-4 inline-flex">{ar ? 'متابعة التسوق' : 'Continue shopping'}</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-gray-50 text-xs text-gray-600">
                <tr>
                  {heads.map((head) => (
                    <th key={head} scope="col" className="px-4 py-3 text-start font-bold">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => {
                  const status = (order.status || 'pending').toLowerCase();
                  return (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-gray-600" dir="ltr">#{order.id.slice(-8).toUpperCase()}</td>
                      <td className="px-4 py-3 text-gray-700">
                        {order.created_at ? new Date(order.created_at).toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">{formatPrice(Number(order.total || 0), language)}</td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-full border border-store-divider bg-ivory-50 px-2.5 py-0.5 text-xs font-bold text-gray-700">
                          {ar ? STATUS_AR[status] ?? status : status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-store-divider px-5 py-4">
          <button type="button" onClick={() => router.push('/account')} className="btn-outline">{ar ? 'العودة إلى الحساب' : 'Back to account'}</button>
        </div>
      </div>
    </div>
  );
}
