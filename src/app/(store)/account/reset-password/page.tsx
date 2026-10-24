'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/context/LanguageContext';
import { authErrorMessage } from '@/lib/authMessages';

type LinkState = 'checking' | 'ready' | 'invalid';

export default function ResetPasswordPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [linkState, setLinkState] = useState<LinkState>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // The recovery link signs the visitor in through the URL fragment; wait for that session before showing the form.
  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session))) setLinkState('ready');
    });
    const timer = window.setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => {
        if (active) setLinkState((prev) => (prev === 'ready' || data.session ? 'ready' : 'invalid'));
      });
    }, 1500);
    return () => {
      active = false;
      window.clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError(ar ? 'كلمة المرور يجب ألا تقل عن 8 أحرف.' : 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError(ar ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
      await supabase.auth.signOut();
      window.setTimeout(() => router.push('/account/login'), 2000);
    } catch (err) {
      setError(authErrorMessage(err instanceof Error ? err.message : '', ar));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-md rounded-xl border border-store-divider bg-white p-6">
        <h1 className="text-2xl font-bold text-store-navy">{ar ? 'كلمة مرور جديدة' : 'Set a new password'}</h1>
        {linkState === 'checking' && <p role="status" className="mt-4 text-sm font-semibold text-gray-600">{ar ? 'جاري التحقق من الرابط...' : 'Checking your link...'}</p>}
        {linkState === 'invalid' && (
          <div className="mt-4">
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              {ar ? 'الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.' : 'This link is invalid or has expired. Request a new one.'}
            </p>
            <Link href="/account/forgot-password" className="btn-primary mt-4 inline-flex">{ar ? 'طلب رابط جديد' : 'Request a new link'}</Link>
          </div>
        )}
        {linkState === 'ready' && !done && (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
            <div>
              <label htmlFor="new-password" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'كلمة المرور الجديدة' : 'New password'}</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="input-base" required />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'تأكيد كلمة المرور' : 'Confirm password'}</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input-base" required />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? (ar ? 'جاري الحفظ...' : 'Saving...') : (ar ? 'حفظ كلمة المرور' : 'Save password')}
            </button>
          </form>
        )}
        {done && <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-800">{ar ? 'تم تغيير كلمة المرور. سننقلك لتسجيل الدخول.' : 'Password updated. Redirecting you to sign in.'}</p>}
      </div>
    </div>
  );
}
