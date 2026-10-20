'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, MapPin, Phone, Mail, MessageSquare, Send, CheckCircle } from 'lucide-react';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { STORE_ADDRESS_AR, STORE_ADDRESS_EN, CONTACT_FORM_ENABLED, STORE_EMAIL_DISPLAY, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';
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
    let response: Response;
    try {
      response = await fetch('/api/store/contact', {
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
    } catch {
      setSubmitError(ar ? 'تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.' : 'Could not reach the server. Check your connection and try again.');
      setLoading(false);
      return;
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.ok) {
      const tooMany = response.status === 429;
      setSubmitError(
        tooMany
          ? (ar ? 'أرسلت رسائل كثيرة في وقت قصير. حاول مرة أخرى بعد قليل.' : 'Too many messages from this connection. Try again later.')
          : (ar ? 'تعذّر إرسال رسالتك الآن. حاول مرة أخرى.' : 'Could not submit your message right now. Please try again.'),
      );
      setLoading(false);
      return;
    }
    setSubmitted(true);
    setLoading(false);
  }

  const navHome = ar ? 'الرئيسية' : 'Home';
  const hasDirectContact = Boolean((STORE_PHONE_DISPLAY && storePhoneHref()) || WHATSAPP_CHAT_URL || STORE_EMAIL_DISPLAY);

  const inputCls = 'input-base min-h-11 text-start';

  return (
    <div className="py-10 bg-store-ivory">
      <div className="container-main">
        <nav className="mb-6 flex items-center gap-1.5 text-sm text-gray-500" aria-label={ar ? 'مسار التنقل' : 'Breadcrumb'}>
          <Link href="/" className="hover:text-brand-500">
            {navHome}
          </Link>
          <ChevronRight size={14} className="rtl:rotate-180 shrink-0" aria-hidden />
          <span className="font-medium text-gray-900" aria-current="page">{t('contact')}</span>
        </nav>

        <div className="mb-10 text-center">
          <h1 className="section-heading mb-2">{ar ? 'تواصل معنا' : 'Contact us'}</h1>
          <p className="mx-auto max-w-lg text-gray-600">
            {ar
              ? 'اسألنا عن منتج أو موديل أو طلب قبل الشراء أو بعده.'
              : 'Ask us about a product, a model or an order, before or after you buy.'}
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
                  <a href={WHATSAPP_CHAT_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-gray-600 hover:text-brand-600">
                    {ar ? 'افتح المحادثة' : 'Open chat'}
                  </a>
                </div>
              </div>
            )}
            <div className="card flex gap-4 p-4 text-start">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50">
                <MapPin size={20} className="text-amber-700" />
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-sm font-semibold text-gray-900">{ar ? 'العنوان' : 'Address'}</p>
                <p className="text-sm text-gray-600">{ar ? STORE_ADDRESS_AR : STORE_ADDRESS_EN}</p>
              </div>
            </div>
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
            {!hasDirectContact ? (
              <div className="card p-5 text-start">
                <p className="text-sm font-semibold text-gray-900">{ar ? 'راسلنا من خلال النموذج' : 'Message us using the form'}</p>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">
                  {ar
                    ? 'اكتب رقم موبايلك وتفاصيل استفسارك، وسنتواصل معك.'
                    : 'Add your mobile number and the details of your question, and we will get back to you.'}
                </p>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-2">
            <div className="card p-6 text-start">
              {!CONTACT_FORM_ENABLED ? (
                <p className="py-6 text-gray-700">
                  {ar
                    ? 'خدمة الرسائل أونلاين غير متاحة حاليًا. سنضيف وسائل التواصل هنا قريبًا.'
                    : 'Online messaging is not available yet. Contact details will be added here soon.'}
                </p>
              ) : submitted ? (
                <div className="py-10 text-center">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                    <CheckCircle size={32} className="text-green-500" />
                  </div>
                  <h2 className="mb-2 text-xl font-bold text-gray-900">{ar ? 'تم إرسال رسالتك' : 'Message sent'}</h2>
                  <p className="mb-6 text-gray-500">
                    {ar ? 'شكرًا لتواصلك. سنرد عليك باستخدام بيانات التواصل التي أرسلتها.' : 'Thanks for reaching out. We will reply using the contact details you sent.'}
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
                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    {submitError && (
                      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                        {submitError}
                      </div>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="contact-name" className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الاسم' : 'Your name'}{' *'}</label>
                        <input
                          id="contact-name"
                          autoComplete="name"
                          required
                          name="name"
                          value={form.name}
                          onChange={handleChange}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="contact-phone" className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'رقم الموبايل' : 'Mobile number'}{' *'}</label>
                        <input
                          id="contact-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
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
                      <label htmlFor="contact-email" className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'البريد الإلكتروني' : 'Email'} <span className="text-gray-500">({ar ? 'اختياري' : 'optional'})</span></label>
                      <input
                        id="contact-email"
                        autoComplete="email"
                        type="email"
                        name="email"
                        value={form.email}
                        onChange={handleChange}
                        placeholder="name@example.com"
                        className={inputCls}
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-subject" className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الموضوع' : 'Subject'}{' *'}</label>
                      <select
                        id="contact-subject"
                        required
                        name="subject"
                        value={form.subject}
                        onChange={handleChange}
                        className={inputCls}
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
                      <label htmlFor="contact-message" className="mb-1 block text-sm font-medium text-gray-700">{ar ? 'الرسالة' : 'Message'}{' *'}</label>
                      <textarea
                        id="contact-message"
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
                          {ar ? 'جاري الإرسال...' : 'Sending...'}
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

      </div>
    </div>
  );
}
