'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle, Info, Phone } from 'lucide-react';
import { STORE_PHONE_DISPLAY, storePhoneHref } from '@/lib/sitePublic';
import { formatPrice } from '@/lib/format';
import { useLanguage } from '@/context/LanguageContext';
import { trackPurchase } from '@/lib/analytics';

/** Written by the checkout page only after the server returned `{ ok: true, orderId }`. */
const LAST_PURCHASE_KEY = 'imzone_last_purchase';
const ORDER_ID_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;

type PurchaseItem = { id?: string; sku?: string; name?: string; category?: string; price?: number; quantity?: number };
type PurchaseRecord = { orderId: string; value: number; shipping?: number; items: PurchaseItem[]; card: boolean; test: boolean; noTrack: boolean };

/** Orders already reported, kept in localStorage so reloads, back/forward and other tabs never resend. */
const TRACKED_KEY = 'hx_purchases_tracked';

function alreadyTracked(orderId: string): boolean {
  try {
    if (window.sessionStorage.getItem(`imzone_purchase_tracked_${orderId}`)) return true;
    const list = JSON.parse(window.localStorage.getItem(TRACKED_KEY) ?? '[]') as unknown;
    return Array.isArray(list) && list.includes(orderId);
  } catch {
    return false;
  }
}

function markTracked(orderId: string) {
  try {
    window.sessionStorage.setItem(`imzone_purchase_tracked_${orderId}`, '1');
    const raw = JSON.parse(window.localStorage.getItem(TRACKED_KEY) ?? '[]') as unknown;
    const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
    window.localStorage.setItem(TRACKED_KEY, JSON.stringify([...list.filter((x) => x !== orderId), orderId].slice(-20)));
  } catch {
    /* storage blocked */
  }
}

/**
 * Returns the checkout record only when it matches the order reference in the URL.
 * Opening /order-success (or /order-success?order=anything) without a matching record from this
 * browser's checkout is NOT a confirmation. This is a UI guard, not proof: sessionStorage can be
 * edited by the visitor, and the order has not been re-checked against the backend.
 */
function readMatchingPurchase(orderParam: string): PurchaseRecord | null {
  if (!ORDER_ID_PATTERN.test(orderParam)) return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_PURCHASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { orderId?: unknown; value?: unknown; shipping?: unknown; items?: unknown; paymentMethod?: unknown; paid?: unknown; test?: unknown; noTrack?: unknown };
    if (typeof parsed.orderId !== 'string' || parsed.orderId !== orderParam) return null;
    return {
      orderId: parsed.orderId,
      value: Number(parsed.value) || 0,
      shipping: Number.isFinite(Number(parsed.shipping)) ? Number(parsed.shipping) : undefined,
      items: Array.isArray(parsed.items) ? (parsed.items as PurchaseItem[]) : [],
      // Card records are written only after the server verified the payment with Geidea.
      card: parsed.paymentMethod === 'card' && parsed.paid === true,
      test: parsed.test === true,
      noTrack: parsed.test === true || parsed.noTrack === true,
    };
  } catch {
    return null;
  }
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-store-ivory py-14" />}>
      <OrderSuccessContent />
    </Suspense>
  );
}

function OrderSuccessContent() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const phoneHref = storePhoneHref();
  const searchParams = useSearchParams();
  const orderParam = searchParams.get('order')?.trim() ?? '';
  const [state, setState] = useState<'checking' | 'confirmed' | 'unconfirmed'>('checking');
  const [orderId, setOrderId] = useState('');
  const [orderTotal, setOrderTotal] = useState(0);
  const [paidByCard, setPaidByCard] = useState(false);
  const [isTestOrder, setIsTestOrder] = useState(false);

  useEffect(() => {
    const record = readMatchingPurchase(orderParam);
    if (!record) {
      setOrderId('');
      setState('unconfirmed');
      return;
    }
    setOrderId(record.orderId);
    setOrderTotal(record.value);
    setPaidByCard(record.card);
    setIsTestOrder(record.test);
    setState('confirmed');

    // Sandbox (TEST) payments and the owner's staged LIVE test never reach GA4 / Meta revenue or conversions.
    if (record.noTrack) return;
    if (alreadyTracked(record.orderId)) return;
    // Mark first: a crash or fast reload after sending must not produce a second purchase.
    markTracked(record.orderId);
    trackPurchase({
      transaction_id: record.orderId,
      currency: 'EGP',
      value: record.value,
      shipping: record.shipping,
      items: record.items,
      content_ids: record.items.map((item) => item.id).filter(Boolean) as string[],
      content_type: 'product',
    });
  }, [orderParam]);

  if (state === 'checking') {
    return <div className="min-h-screen bg-store-ivory py-14" aria-busy="true" />;
  }

  const helpBlock = STORE_PHONE_DISPLAY && phoneHref ? (
    <div className="flex items-start gap-3 text-sm">
      <Phone size={18} className="mt-0.5 shrink-0 text-homex-terracotta" aria-hidden />
      <div>
        <p className="font-medium text-gray-900">{ar ? 'تحتاج مساعدة بخصوص طلبك؟' : 'Need help with your order?'}</p>
        <p className="text-gray-600">
          {ar ? 'اتصل بنا: ' : 'Call: '}
          <a href={phoneHref} className="font-semibold text-store-petrol hover:underline" dir="ltr">
            {STORE_PHONE_DISPLAY}
          </a>
        </p>
      </div>
    </div>
  ) : (
    <p className="text-sm text-gray-600">
      {ar ? 'لأي استفسار، ' : 'Questions? '}
      <Link href="/contact" className="font-semibold text-store-petrol underline">
        {ar ? 'تواصل معنا' : 'Contact us'}
      </Link>
      .
    </p>
  );

  if (state === 'unconfirmed') {
    return (
      <div className="min-h-screen bg-store-ivory py-14">
        <div className="container-main max-w-2xl text-start">
          <div className="card p-8">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-homex-stone text-store-navy">
              <Info size={26} aria-hidden />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold text-store-navy">
              {ar ? 'لا يوجد طلب حديث على هذا الجهاز' : 'No recent order found on this device'}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
              {ar
                ? 'هذه الصفحة تؤكد الطلب فقط بعد إتمامه مباشرة. لو أرسلت طلبًا ولم تظهر لك رسالة التأكيد، تواصل معنا قبل أن تعيد الطلب. تقدر كمان تراجع طلباتك من حسابك.'
                : 'This page only confirms an order right after you place it. If you placed an order and did not see a confirmation, contact us before ordering again. You can also check your orders from your account.'}
            </p>
            <div className="mt-6">{helpBlock}</div>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/account/orders" className="btn-primary flex-1 justify-center py-3">
              {ar ? 'طلباتي' : 'My orders'}
            </Link>
            <Link href="/contact" className="btn-outline flex-1 justify-center py-3">
              {ar ? 'تواصل معنا' : 'Contact us'}
            </Link>
            <Link href="/products" className="btn-outline flex-1 justify-center py-3">
              {ar ? 'متابعة التسوق' : 'Continue shopping'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-store-ivory py-14">
      <div className="container-main max-w-2xl text-start">
        <div className="card mb-6 p-8 text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <CheckCircle size={42} className="text-green-700" aria-hidden />
          </div>
          <h1 className="mb-2 text-2xl font-extrabold text-gray-900 md:text-3xl">
            {ar ? 'تم استلام طلبك' : 'Order received'}
          </h1>
          <p className="mb-4 text-gray-700">
            {ar
              ? 'سجّل المتجر طلبك عند إتمام الشراء من هذا الجهاز. سنتصل بك لتأكيد الطلب قبل التوصيل، فيُفضّل أن يبقى هاتفك متاحًا.'
              : 'The store accepted your order when you checked out on this device. We will call you to confirm before delivery, so please keep your phone available.'}
          </p>
          <div className="inline-block rounded-xl border border-store-divider bg-ivory-50 px-6 py-3">
            <p className="mb-0.5 text-xs text-gray-600">{ar ? 'رقم الطلب' : 'Order number'}</p>
            <p className="text-xl font-bold text-store-navy" dir="ltr">{orderId}</p>
          </div>
          {isTestOrder ? (
            <p className="mb-4 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900">
              {ar ? 'طلب تجريبي (TEST) — لن يُشحن ولم تُخصم أموال حقيقية.' : 'TEST order — it will not be shipped and no real money was charged.'}
            </p>
          ) : null}
          {paidByCard && orderTotal > 0 ? (
            <p className="mt-4 text-sm font-semibold text-green-800">
              {ar ? 'تم تأكيد الدفع بالبطاقة: ' : 'Card payment confirmed: '}
              <span dir="ltr">{formatPrice(orderTotal, language)}</span>
            </p>
          ) : orderTotal > 0 ? (
            <p className="mt-4 text-sm font-semibold text-store-navy">
              {ar ? 'الإجمالي المطلوب عند الاستلام (شامل الشحن): ' : 'Total to pay on delivery (shipping included): '}
              <span dir="ltr">{formatPrice(orderTotal, language)}</span>
            </p>
          ) : null}
          <p className="mt-4 text-xs text-gray-600">
            {ar ? 'احتفظ بهذا الرقم عند التواصل معنا.' : 'Keep this number when you contact us.'}
          </p>
        </div>

        <div className="card mb-6 p-6">
          <h2 className="mb-4 font-bold text-gray-900">{ar ? 'ماذا بعد؟' : 'What happens next'}</h2>
          <p className="mb-4 text-sm leading-relaxed text-gray-700">
            {ar
              ? `نتصل بك على رقم الموبايل الذي أدخلته لتأكيد الطلب، ثم نتفق معك على موعد التوصيل. ${paidByCard ? 'تم الدفع بالبطاقة، فلا تدفع شيئًا عند الاستلام.' : 'الدفع نقدًا عند الاستلام.'}`
              : `We call the mobile number you entered to confirm the order, then agree the delivery timing with you. ${paidByCard ? 'Your card payment is confirmed, so there is nothing to pay on delivery.' : 'You pay in cash on delivery.'}`}
          </p>
          {helpBlock}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/products" className="btn-primary flex-1 justify-center py-3">
            {ar ? 'متابعة التسوق' : 'Continue shopping'}
          </Link>
          <Link href="/contact" className="btn-outline flex-1 justify-center py-3">
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
        </div>
      </div>
    </div>
  );
}
