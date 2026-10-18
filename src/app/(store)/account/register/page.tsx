'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/context/LanguageContext';

export default function AccountRegisterPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function handleRegister(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        router.push('/account');
        return;
      }
      setMessage(ar ? 'تم إنشاء الحساب. افتح بريدك لتأكيده، ثم سجّل الدخول.' : 'Account created. Check your email to confirm, then sign in.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setError(
        /fetch|network/i.test(raw) || !raw
          ? (ar ? 'تعذّر إنشاء الحساب الآن. حاول مرة أخرى بعد قليل.' : 'Registration is unavailable right now. Try again in a moment.')
          : raw,
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-md rounded-xl border border-store-divider bg-white p-6">
        <h1 className="text-2xl font-bold text-store-navy">{ar ? 'إنشاء حساب' : 'Create account'}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {ar ? 'الحساب اختياري ويساعدك على متابعة طلباتك.' : 'An account is optional and helps you keep track of your orders.'}
        </p>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-800">{message}</p>}

        <form onSubmit={handleRegister} className="mt-5 space-y-4">
          <div>
            <label htmlFor="register-email" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'البريد الإلكتروني' : 'Email'}</label>
            <input
              id="register-email"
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
            <label htmlFor="register-password" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'كلمة المرور' : 'Password'}</label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              aria-describedby="register-password-hint"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input-base"
              minLength={6}
              required
            />
            <p id="register-password-hint" className="mt-1 text-xs text-gray-500">{ar ? '6 أحرف على الأقل.' : 'At least 6 characters.'}</p>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? (ar ? 'جاري إنشاء الحساب...' : 'Creating account...') : (ar ? 'إنشاء الحساب' : 'Create account')}
          </button>
        </form>

        <p className="mt-4 text-sm text-gray-600">
          {ar ? 'لديك حساب بالفعل؟' : 'Already registered?'}{' '}
          <Link href="/account/login" className="font-bold text-store-petrol underline-offset-4 hover:underline">{ar ? 'تسجيل الدخول' : 'Sign in'}</Link>
        </p>
      </div>
    </div>
  );
}
