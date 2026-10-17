'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle, Home, Package, Phone, Truck } from 'lucide-react';
import { STORE_PHONE_DISPLAY, storePhoneHref } from '@/lib/sitePublic';
import { useLanguage } from '@/context/LanguageContext';
import { trackPurchase } from '@/lib/analytics';

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 py-14" />}>
      <OrderSuccessContent />
    </Suspense>
  );
}

function OrderSuccessContent() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const phoneHref = storePhoneHref();
  const searchParams = useSearchParams();
  const [orderId, setOrderId] = useState('');
  const [dateStr, setDateStr] = useState('');

  useEffect(() => {
    const storedOrderId = searchParams.get('order');
    const id = storedOrderId || `AS-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    setOrderId(id);

    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + 3);
    const localeTag = language === 'ar' ? 'ar-EG' : 'en-EG';
    setDateStr(
      deliveryDate.toLocaleDateString(localeTag, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    );
  }, [language, searchParams]);

  useEffect(() => {
    if (!orderId || typeof window === 'undefined') return;
    const eventKey = `imzone_purchase_tracked_${orderId}`;
    if (window.sessionStorage.getItem(eventKey)) return;

    const raw = window.sessionStorage.getItem('imzone_last_purchase');
    let value = 0;
    let items: Array<{ id?: string; name?: string; category?: string; price?: number; quantity?: number }> = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as {
          orderId?: string;
          value?: number;
          items?: Array<{ id?: string; name?: string; category?: string; price?: number; quantity?: number }>;
        };
        if (!parsed.orderId || parsed.orderId === orderId) {
          value = Number(parsed.value) || 0;
          items = Array.isArray(parsed.items) ? parsed.items : [];
        }
      } catch {
        // ignore malformed payload
      }
    }

    trackPurchase({
      transaction_id: orderId,
      currency: 'EGP',
      value,
      items,
      content_ids: items.map((item) => item.id).filter(Boolean) as string[],
      content_type: 'product',
    });
    window.sessionStorage.setItem(eventKey, '1');
  }, [orderId]);

  const steps = ar
    ? [
        { icon: CheckCircle, label: 'تم استلام الطلب', done: true },
        { icon: Package, label: 'قيد التجهيز', done: false },
        { icon: Truck, label: 'في الطريق', done: false },
        { icon: Home, label: 'تم التسليم', done: false },
      ]
    : [
        { icon: CheckCircle, label: 'Order placed', done: true },
        { icon: Package, label: 'Processing', done: false },
        { icon: Truck, label: 'On the way', done: false },
        { icon: Home, label: 'Delivered', done: false },
      ];

  return (
    <div className="min-h-screen bg-gray-50 py-14">
      <div className="container-main max-w-2xl text-start">
        <div className="card mb-6 p-8 text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <CheckCircle size={42} className="text-green-500" />
          </div>
          <h1 className="mb-2 text-2xl font-extrabold text-gray-900 md:text-3xl">
            {ar ? 'تم استلام الطلب' : 'Order received'}
          </h1>
          <p className="mb-4 text-gray-500">
            {ar ? (
              <>
                تم استلام طلبك — سنتصل بك لتأكيده قبل التوصيل.
                {' '}
                يُفضَّل أن يبقى هاتفك متاحاً، ووقت التوصيل يعتمد على مدينتك.
              </>
            ) : (
              <>
                Order received — we&apos;ll call you to confirm before delivery.
                {' '}
                Please keep your phone available. Delivery timing depends on your city.
              </>
            )}
          </p>
          <div className="inline-block rounded-xl border border-gray-100 bg-gray-50 px-6 py-3">
            <p className="mb-0.5 text-xs text-gray-500">{ar ? 'رقم الطلب' : 'Order number'}</p>
            <p className="min-h-[28px] text-xl font-bold text-brand-500">
              {orderId || '-'}
            </p>
          </div>
        </div>

        <div className="card mb-6 p-6">
          <h2 className="mb-6 font-bold text-gray-900">{ar ? 'حالة الطلب' : 'Order status'}</h2>
          <div className="relative">
            <div className="absolute left-4 right-4 top-4 h-0.5 bg-gray-100">
              <div className="h-0.5 bg-green-500" style={{ width: '5%' }} />
            </div>
            <div className="relative flex justify-between">
              {steps.map(({ icon: Icon, label, done }) => (
                <div key={label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                  <div
                    className={`z-10 flex h-8 w-8 items-center justify-center rounded-full ${
                      done ? 'bg-green-500 text-white' : 'border-2 border-gray-200 bg-white text-gray-400'
                    }`}
                  >
                    <Icon size={16} />
                  </div>
                  <p
                    className={`max-w-[4.5rem] text-center text-[11px] font-medium leading-tight sm:max-w-none sm:text-xs ${
                      done ? 'text-green-600' : 'text-gray-400'
                    }`}
                  >
                    {label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card mb-6 p-6">
          <h2 className="mb-4 font-bold text-gray-900">{ar ? 'معلومات التوصيل' : 'Delivery information'}</h2>
          <div className="space-y-4">
            <div className="flex items-start gap-3 text-sm">
              <Truck size={18} className="mt-0.5 shrink-0 text-brand-500" />
              <div>
                <p className="font-medium text-gray-900">{ar ? 'التوصيل المتوقع' : 'Estimated delivery'}</p>
                <p className="min-h-[20px] text-gray-500">{dateStr || (ar ? 'جار الحساب...' : 'Calculating...')}</p>
              </div>
            </div>
            {STORE_PHONE_DISPLAY && phoneHref ? (
              <div className="flex items-start gap-3 text-sm">
                <Phone size={18} className="mt-0.5 shrink-0 text-brand-500" />
                <div>
                  <p className="font-medium text-gray-900">{ar ? 'تحتاج مساعدة بخصوص طلبك؟' : 'Need help with your order?'}</p>
                  <p className="text-gray-500">
                    {ar ? 'اتصل بنا: ' : 'Call: '}
                    <a href={phoneHref} className="font-semibold text-navy-900 hover:text-brand-500" dir="ltr">
                      {STORE_PHONE_DISPLAY}
                    </a>
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                {ar ? (
                  <>
                    استخدم{' '}
                    <Link href="/contact" className="font-semibold text-brand-700 underline">
                      صفحة التواصل
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    Questions?{' '}
                    <Link href="/contact" className="font-semibold text-brand-700 underline">
                      Contact support
                    </Link>
                    .
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/products" className="btn-primary flex-1 justify-center py-3">
            {ar ? 'متابعة التسوق' : 'Continue shopping'}
          </Link>
          <Link href="/contact" className="btn-outline flex-1 justify-center py-3">
            {ar ? 'التواصل والدعم' : 'Contact support'}
          </Link>
        </div>
      </div>
    </div>
  );
}
