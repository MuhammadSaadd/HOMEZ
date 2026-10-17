'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Phone, Mail, MapPin, Clock, MessageSquare, Send, CheckCircle } from 'lucide-react';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { STORE_EMAIL_DISPLAY, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';
import { useLanguage } from '@/context/LanguageContext';
export default function ContactPage() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSubmitError('');
    const nameTrim = clampText(form.name, 160);
    const phoneDigits = normalizePhoneDigits(form.phone);
    const emailTrim = clampText(form.email, 140);
    const subjectTrim = form.subject.trim();
    const msgTrim = clampText(form.message, 4000);
    if (!nameTrim || !subjectTrim || !msgTrim) {
      setSubmitError(ar ? 'املأ الاسم والموضوع والرسالة.' : 'Please fill in name, subject, and message.');
      setLoading(false);
      return;
    }
    if (!phoneDigits || phoneDigits.length > 15 || !isValidEgyptianPhoneLoose(phoneDigits)) {
      setSubmitError(ar ? 'أدخل رقمًا مصريًا صحيحًا.' : 'Enter a valid Egyptian phone number.');
      setLoading(false);
      return;
    }
    const response = await fetch('/api/store/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: nameTrim,
        phone: phoneDigits,
        email: emailTrim || '',
        subject: subjectTrim,
        message: msgTrim,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.ok) {
      const tooMany = response.status === 429;
      setSubmitError(
        tooMany
          ? (ar ? 'طلبات إرسال كثيرة من هذا الاتصال. حاول لاحقاً.' : 'Too many messages from this connection. Try again later.')
          : (ar ? 'تعذر إرسال الرسالة حالياً. حاول مرة أخرى.' : 'Could not submit your message right now. Please try again.'),
      );
      setLoading(false);
      return;
    }
    setSubmitted(true);
    setLoading(false);
  }

  const navHome = ar ? 'الرئيسية' : 'Home';

  const inputCls =
    'w-full rounded-xl border border-store-divider bg-white px-3 py-2.5 text-sm shadow-sm focus:border-store-wood focus:outline-none focus:ring-2 focus:ring-store-wood/20 text-start';

  return (
    <div className="py-10 bg-gray-50">
      <div className="container-main">
        <nav className="mb-6 flex items-center gap-1.5 text-sm text-gray-500">
          <Link href="/" className="hover:text-brand-500">
            {navHome}
          </Link>
          <ChevronRight size={14} className="rtl:rotate-180 shrink-0" />
          <span className="font-medium text-gray-900">{t('contact')}</span>
        </nav>

        <div className="mb-10 text-center">
          <h1 className="section-heading mb-2">{ar ? 'تواصل معنا' : 'Get in Touch'}</h1>
          <p className="mx-auto max-w-lg text-gray-500">
            {ar
              ? 'لديك استفسار أو تحتاج دعماً؟ فريقنا جاهز للمساعدة.'
              : 'Have a question or need support? Our team is here to help.'}
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            {STORE_PHONE_DISPLAY && storePhoneHref() && (
              <div className="card flex gap-4 p-4 text-start">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50">
                  <Phone size={20} className="text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="mb-1 text-sm font-semibold text-gray-900">{ar ? 'الهاتف' : 'Phone'}</p>
                  <a href={storePhoneHref()!} className="text-sm text-gray-600 hover:text-brand-600" dir="ltr">
                    {STORE_PHONE_DISPLAY}
                  </a>
                </div>
              </div>
            )}
            {WHATSAPP_CHAT_URL && (
              <div className="card flex gap-4 p-4 text-start">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50">
                  <MessageSquare size={20} className="text-green-700" />
                </div>
                <div className="min-w-0">
                  <p className="mb-1 text-sm font-semibold text-gray-900">WhatsApp</p>
                  <a href={WHATSAPP_CHAT_URL} className="text-sm text-gray-600 hover:text-brand-600">
                    {ar ? 'افتح المحادثة' : 'Open chat'}
                  </a>
                </div>
              </div>
            )}
            {STORE_EMAIL_DISPLAY && (
              <div className="card flex gap-4 p-4 text-start">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50">
                  <Mail size={20} className="text-brand-600" />
                </div>
                <div className="min-w-0">
                  <p className="mb-1 text-sm font-semibold text-gray-900">{ar ? 'البريد الإلكتروني' : 'Email'}</p>
                  <a href={`mailto:${STORE_EMAIL_DISPLAY}`} className="break-all text-sm text-gray-600 hover:text-brand-600">
                    {STORE_EMAIL_DISPLAY}
                  </a>
                </div>
              </div>
            )}
            <div className="card flex gap-4 p-4 text-start">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50">
                <MapPin size={20} className="text-green-600" />
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-sm font-semibold text-gray-900">{ar ? 'الموقع' : 'Location'}</p>
                <p className="text-sm text-gray-500">
                  {ar ? 'الإسكندرية؛ توصيل لجميع المحافظات' : 'Based in Alexandria, Egypt. Delivery to governorates nationwide.'}
                </p>
              </div>
            </div>
            <div className="card flex gap-4 p-4 text-start">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50">
                <Clock size={20} className="text-amber-800" />
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-sm font-semibold text-gray-900">{ar ? 'أوقات العمل' : 'Working hours'}</p>
                <p className="text-sm text-gray-500">
                  {ar
                    ? 'من الأحد إلى الخميس: 9 صباحًا إلى 6 مساءً بتوقيت مصر'
                    : 'Sunday to Thursday: 9:00 AM to 6:00 PM (Egypt time)'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="card p-6 text-start">
              {submitted ? (
                <div className="py-10 text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                    <CheckCircle size={32} className="text-green-500" />
                  </div>
                  <h2 className="mb-2 text-xl font-bold text-gray-900">{ar ? 'تم إرسال رسالتك' : 'Message sent'}</h2>
                  <p className="mb-6 text-gray-500">
                    {ar ? 'شكراً لتواصلك. سنرد خلال يوم عمل واحد.' : 'Thanks for reaching out. We will reply within one business day.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
                    }}
                    className="btn-primary"
                  >
                    {ar ? 'رسالة أخرى' : 'Send another message'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-5 flex items-center gap-2">
                    <MessageSquare size={18} className="text-brand-500 shrink-0" />
                    <h2 className="font-bold text-gray-900">{ar ? 'أرسل لنا رسالة' : 'Send us a message'}</h2>
                  </div>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {submitError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                        {submitError}
                      </div>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الاسم' : 'Your name'}{' *'}</label>
                        <input
                          required
                          name="name"
                          value={form.name}
                          onChange={handleChange}
                          placeholder={ar ? 'محمد أحمد' : 'Ahmed Mohamed'}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'رقم الموبايل' : 'Phone number'}{' *'}</label>
                        <input
                          required
                          name="phone"
                          value={form.phone}
                          onChange={handleChange}
                          placeholder="01xxxxxxxxx"
                          className={inputCls}
                          dir="ltr"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'البريد الإلكتروني' : 'Email'}</label>
                      <input
                        type="email"
                        name="email"
                        value={form.email}
                        onChange={handleChange}
                        placeholder="your@email.com"
                        className={inputCls}
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الموضوع' : 'Subject'}{' *'}</label>
                      <select
                        required
                        name="subject"
                        value={form.subject}
                        onChange={handleChange}
                        className={`${inputCls} appearance-none bg-[linear-gradient(45deg,transparent_50%,#8B5A2B_50%),linear-gradient(135deg,#8B5A2B_50%,transparent_50%)] bg-[position:calc(100%-16px)_50%,calc(100%-11px)_50%] bg-[size:5px_5px,5px_5px] bg-no-repeat pe-8`}
                      >
                        <option value="">{ar ? 'اختر الموضوع' : 'Select subject'}</option>
                        <option value="order">{ar ? 'استفسار عن الطلب' : 'Order inquiry'}</option>
                        <option value="product">{ar ? 'سؤال عن منتج' : 'Product question'}</option>
                        <option value="warranty">{ar ? 'الضمان أو الاسترجاع' : 'Warranty / return'}</option>
                        <option value="delivery">{ar ? 'التوصيل' : 'Delivery issue'}</option>
                        <option value="other">{ar ? 'أخرى' : 'Other'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الرسالة' : 'Message'}{' *'}</label>
                      <textarea
                        required
                        name="message"
                        value={form.message}
                        onChange={handleChange}
                        rows={5}
                        placeholder={ar ? 'كيف يمكننا مساعدتك؟' : 'Tell us how we can help...'}
                        className={`${inputCls} resize-none`}
                      />
                    </div>
                    <button type="submit" disabled={loading} className="btn-primary px-8 py-3 disabled:opacity-70">
                      {loading ? (
                        <span className="flex items-center justify-center gap-2">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          {ar ? 'جار الإرسال...' : 'Sending...'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <Send size={15} />
                          {ar ? 'إرسال' : 'Send message'}
                        </span>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="card mt-6 overflow-hidden">
          <div className="flex h-48 items-center justify-center bg-gray-100">
            <div className="text-center">
              <MapPin size={32} className="mx-auto mb-2 text-gray-500" />
              <p className="text-sm font-medium text-gray-600">{ar ? 'خرائط (قيد الإعداد)' : 'Map placeholder - Alexandria, Egypt'}</p>
              <p className="text-xs text-gray-400">{ar ? 'سيتم تضمين الخريطة هنا' : 'Google Maps will be embedded here'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
