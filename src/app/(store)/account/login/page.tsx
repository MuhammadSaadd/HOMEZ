'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/context/LanguageContext';

export default function AccountLoginPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      router.push('/account');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('Invalid login credentials')) {
        setError(ar ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'Invalid email or password.');
      } else if (/fetch|network/i.test(raw) || !raw) {
        setError(ar ? 'تعذّر تسجيل الدخول الآن. حاول مرة أخرى بعد قليل.' : 'Sign-in is unavailable right now. Try again in a moment.');
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-md rounded-xl border border-store-divider bg-white p-6">
        <h1 className="text-2xl font-bold text-store-navy">{ar ? 'تسجيل الدخول' : 'Sign in'}</h1>
        <p className="mt-2 text-sm text-gray-600">{ar ? 'سجّل الدخول لمتابعة طلباتك من homeX.' : 'Sign in to track your homeX orders.'}</p>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'البريد الإلكتروني' : 'Email'}</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="input-base"
              required
            />
          </div>
          <div>
            <label htmlFor="login-password" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'كلمة المرور' : 'Password'}</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input-base"
              required
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? (ar ? 'جاري تسجيل الدخول...' : 'Signing in...') : (ar ? 'تسجيل الدخول' : 'Sign in')}
          </button>
        </form>

        <p className="mt-4 text-sm text-gray-600">
          {ar ? 'ليس لديك حساب؟' : 'No account?'}{' '}
          <Link href="/account/register" className="font-bold text-store-petrol underline-offset-4 hover:underline">{ar ? 'أنشئ حسابًا' : 'Create one'}</Link>
        </p>
      </div>
    </div>
  );
}
