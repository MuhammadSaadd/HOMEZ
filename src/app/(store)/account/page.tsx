'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { LogOut, Package, ShoppingBag } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError('Account login is unavailable right now.');
      setUser(data.session?.user ?? null);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setAuthError('Account login is unavailable right now.');
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/account/login');
  }

  if (loading) {
    return <div className="container-main py-16 text-sm font-semibold text-gray-500">Loading account...</div>;
  }

  if (!user) {
    return (
      <div className="container-main py-12">
        <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-black text-gray-950">Account</h1>
          <p className="mt-2 text-sm text-gray-600">Please log in to access your account and orders.</p>
          {authError && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">{authError}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/account/login" className="btn-primary">Login</Link>
            <Link href="/account/register" className="btn-outline">Create Account</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-black text-gray-950">My Account</h1>
        <p className="mt-2 text-sm text-gray-500">Signed in as</p>
        <p className="text-sm font-bold text-gray-900">{user.email}</p>

        <div className="mt-6 space-y-2">
          <Link href="/account/orders" className="flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-sm font-bold text-gray-800 hover:bg-gray-50">
            <Package size={16} /> My Orders
          </Link>
          <Link href="/products" className="flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-sm font-bold text-gray-800 hover:bg-gray-50">
            <ShoppingBag size={16} /> Continue Shopping
          </Link>
          <button onClick={() => void handleLogout()} className="flex w-full items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-bold text-gray-800 hover:bg-gray-100">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
}
