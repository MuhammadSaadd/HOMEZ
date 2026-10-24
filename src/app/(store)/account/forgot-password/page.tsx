'use client';

import Link from 'next/link';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/context/LanguageContext';
import { authErrorMessage } from '@/lib/authMessages';

export default function ForgotPasswordPage() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/account/reset-password`,
      });
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(authErrorMessage(err instanceof Error ? err.message : '', ar));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-main py-12">
      <div className="mx-auto max-w-md rounded-xl border border-store-divider bg-white p-6">
        <h1 className="text-2xl font-bold text-store-navy">{ar ? 'استعادة كلمة المرور' : 'Reset your password'}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {ar ? 'اكتب بريدك الإلكتروني وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.' : 'Enter your email and we will send you a link to set a new password.'}
        </p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
        {sent ? (
          <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-semibold text-green-800">
            {ar ? 'إذا كان البريد مسجّلًا، ستصلك رسالة بها رابط الاستعادة.' : 'If that email is registered, a reset link is on its way.'}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="mb-1 block text-sm font-bold text-gray-800">{ar ? 'البريد الإلكتروني' : 'Email'}</label>
              <input id="forgot-email" type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="input-base" required />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? (ar ? 'جاري الإرسال...' : 'Sending...') : (ar ? 'إرسال الرابط' : 'Send reset link')}
            </button>
          </form>
        )}
        <p className="mt-4 text-sm">
          <Link href="/account/login" className="font-bold text-store-petrol underline-offset-4 hover:underline">{ar ? 'العودة لتسجيل الدخول' : 'Back to sign in'}</Link>
        </p>
      </div>
    </div>
  );
}
