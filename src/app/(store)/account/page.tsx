'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { LogOut, Package, ShoppingBag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/context/LanguageContext';

export default function AccountPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(true);
      setUser(data.session?.user ?? null);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setAuthError(true);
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

  const rowClass = 'flex min-h-[48px] w-full items-center gap-2 rounded-lg border border-store-divider px-4 py-3 text-sm font-bold text-store-navy hover:bg-ivory-50';

  if (loading) {
    return <div className="container-main py-16 text-sm font-semibold text-gray-600" role="status">{ar ? 'جاري تحميل الحساب...' : 'Loading account...'}</div>;
  }

  if (!user) {
    return (
      <div className="container-main py-12">
        <div className="mx-auto max-w-lg rounded-xl border border-store-divider bg-white p-6">
          <h1 className="text-2xl font-bold text-store-navy">{ar ? 'الحساب' : 'Account'}</h1>
          <p className="mt-2 text-sm text-gray-600">{ar ? 'سجّل الدخول لعرض حسابك وطلباتك.' : 'Sign in to see your account and orders.'}</p>
          {authError && (
            <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              {ar ? 'تسجيل الدخول غير متاح الآن. حاول مرة أخرى بعد قليل.' : 'Account sign-in is unavailable right now. Try again in a moment.'}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/account/login" className="btn-primary">{ar ? 'تسجيل الدخول' : 'Sign in'}</Link>
            <Link href="/account/register" className="btn-outline">{ar ? 'إنشاء حساب' : 'Create account'}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-lg rounded-xl border border-store-divider bg-white p-6">
        <h1 className="text-2xl font-bold text-store-navy">{ar ? 'حسابي' : 'My account'}</h1>
        <p className="mt-2 text-sm text-gray-600">{ar ? 'مسجّل الدخول باسم' : 'Signed in as'}</p>
        <p className="break-all text-sm font-bold text-gray-900" dir="ltr">{user.email}</p>

        <div className="mt-6 space-y-2">
          <Link href="/account/orders" className={rowClass}>
            <Package size={16} aria-hidden /> {ar ? 'طلباتي' : 'My orders'}
          </Link>
          <Link href="/products" className={rowClass}>
            <ShoppingBag size={16} aria-hidden /> {ar ? 'متابعة التسوق' : 'Continue shopping'}
          </Link>
          <button type="button" onClick={() => void handleLogout()} className={`${rowClass} bg-ivory-50`}>
            <LogOut size={16} aria-hidden /> {ar ? 'تسجيل الخروج' : 'Sign out'}
          </button>
        </div>
      </div>
    </div>
  );
}
