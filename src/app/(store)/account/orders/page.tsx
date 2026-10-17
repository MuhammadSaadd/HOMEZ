'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/format';

interface AccountOrder {
  id: string;
  total: number;
  status: string;
  created_at: string;
}

export default function AccountOrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<AccountOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load orders.');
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
    return <div className="container-main py-16 text-sm font-semibold text-gray-500">Loading orders...</div>;
  }

  if (!user) {
    return (
      <div className="container-main py-12">
        <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-black text-gray-950">My Orders</h1>
          <p className="mt-2 text-sm text-gray-600">Please login to view your order history.</p>
          <div className="mt-5 flex gap-2">
            <Link href="/account/login" className="btn-primary">Login</Link>
            <Link href="/account/register" className="btn-outline">Create Account</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-main py-12">
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-4">
          <h1 className="text-2xl font-black text-gray-950">My Orders</h1>
          <p className="mt-1 text-sm text-gray-600">{user.email}</p>
        </div>

        {error && (
          <div className="px-5 py-4">
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
              {error}
            </p>
          </div>
        )}

        {!error && orders.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-lg font-bold text-gray-900">No orders yet.</p>
            <p className="mt-2 text-sm text-gray-600">Start shopping and your order history will appear here.</p>
            <Link href="/products" className="btn-primary mt-4 inline-flex">Continue Shopping</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  {['Order ID', 'Date', 'Total', 'Status'].map((head) => (
                    <th key={head} className="px-4 py-3 text-left font-black">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-gray-500">#{order.id.slice(-8).toUpperCase()}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {order.created_at ? new Date(order.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">{formatPrice(Number(order.total || 0), 'en')}</td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs font-black text-gray-700">
                        {order.status || 'pending'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-100 px-5 py-4">
          <button onClick={() => router.push('/account')} className="btn-outline text-sm">Back to Account</button>
        </div>
      </div>
    </div>
  );
}
