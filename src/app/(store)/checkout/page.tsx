'use client';

/* eslint-disable @next/next/no-img-element */

import { ORDERING_ENABLED } from '@/lib/sitePublic';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, CheckCircle, ChevronRight, Headphones, Lock, PhoneCall, RotateCcw, Shield, Truck } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import RetailIcon from '@/components/ui/RetailIcon';
import PaymentBadges from '@/components/ui/PaymentBadges';
import { Product } from '@/types';
import { formatPrice } from '@/lib/format';
import { STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';
import { RETURN_POLICY_HREF, returnsSummary } from '@/lib/returnsPolicy';
import CartSkeleton from '@/components/ui/CartSkeleton';
import ProductImage from '@/components/ui/ProductImage';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { supabase } from '@/lib/supabase';
import { trackInitiateCheckout } from '@/lib/analytics';
import { deliveryFeeFor, enabledGovernorates, findGovernorate, MAX_DELIVERY_FEE, MIN_DELIVERY_FEE } from '@/lib/deliveryZones';

const governorates = enabledGovernorates();
const singleGovernorate = governorates.length === 1 ? governorates[0] : null;

/** City-dropdown value that reveals a free-text city field. */
const OTHER_CITY = '__other__';

const emptyForm = {
  firstName: '',
  lastName: '',
  phone: '',
  phone2: '',
  email: '',
  address: '',
  governorate: singleGovernorate?.value ?? '',
  city: '',
  area: '',
  building: '',
  floor: '',
  apartment: '',
  notes: '',
};

function CheckoutPageInner() {
  const { items, total, itemCount, clearCart, hydrated } = useCart();
  const { language, t } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [form, setForm] = useState(emptyForm);
  /** True when the customer chose "Other city" and types the city name. */
  const [otherCity, setOtherCity] = useState(false);
  const [errors, setErrors] = useState<Partial<typeof form>>({});

  /** null until a governorate is chosen; the server charges the same per-governorate fee. */
  const shippingFee = deliveryFeeFor(form.governorate);
  const grandTotal = total + (shippingFee ?? 0);
  const ar = language === 'ar';
  const selectedGovernorate = findGovernorate(form.governorate);
  const governorateCities = selectedGovernorate?.cities ?? [];

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const email = data.session?.user?.email;
      if (email) {
        setForm((prev) => (prev.email ? prev : { ...prev, email }));
      }
    }).catch(() => {
      // Keep guest checkout flow untouched if auth is unavailable.
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || items.length === 0) return;
    trackInitiateCheckout({
      currency: 'EGP',
      // Fired once on arrival, before a governorate is chosen: lowest delivery fee as the estimate.
      value: total + MIN_DELIVERY_FEE,
      items: items.map(({ product, quantity }) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        category: product.category,
        price: product.price,
        quantity,
      })),
    });
  }, [total, hydrated, items]);

  function validate() {
    const errs: Partial<typeof form> = {};
    const required = ar ? 'هذا الحقل مطلوب' : 'This field is required';
    if (!form.firstName.trim()) errs.firstName = required;
    if (!form.lastName.trim()) errs.lastName = required;
    const primary = normalizePhoneDigits(form.phone);
    if (!primary || primary.length > 15 || !isValidEgyptianPhoneLoose(primary)) {
      errs.phone = ar ? 'أدخل رقمًا مصريًا صحيحًا للجوال أو الأرضي' : 'Enter a valid Egyptian phone number';
    }
    if (form.phone2.trim()) {
      const second = normalizePhoneDigits(form.phone2);
      if (!second || second.length > 15 || !isValidEgyptianPhoneLoose(second)) {
        errs.phone2 = ar ? 'أدخل رقمًا مصريًا صحيحًا للجوال أو الأرضي' : 'Enter a valid Egyptian phone number';
      }
    }
    if (!form.address.trim()) errs.address = required;
    if (!form.governorate) errs.governorate = ar ? 'اختر المحافظة' : 'Select a governorate';
    if (!form.city.trim()) errs.city = otherCity ? required : (ar ? 'اختر المدينة' : 'Select a city');
    return errs;
  }

  function handleChange(event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { value } = event.target;
    const name = event.target.name === 'citySelect' ? 'city' : event.target.name;
    if (event.target.name === 'citySelect') {
      // "Other city" opens a text field; picking a listed city closes it.
      const other = value === OTHER_CITY;
      setOtherCity(other);
      setForm((prev) => ({ ...prev, city: other ? '' : value }));
      if (other) window.requestAnimationFrame(() => document.getElementById('checkout-city-other')?.focus());
    } else if (name === 'governorate') {
      // A new governorate clears the city so a city from another governorate cannot be submitted.
      setOtherCity(false);
      setForm((prev) => ({ ...prev, governorate: value, city: '' }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
    if (submitError) {
      setSubmitError('');
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errs = validate();

    if (Object.keys(errs).length) {
      setErrors(errs);
      const firstInvalid = (['firstName', 'lastName', 'phone', 'phone2', 'address', 'governorate', 'city'] as const).find((k) => errs[k]);
      if (firstInvalid) {
        const focusId = firstInvalid === 'city' && otherCity ? 'checkout-city-other' : `checkout-${firstInvalid}`;
        window.requestAnimationFrame(() => document.getElementById(focusId)?.focus());
      }
      return;
    }

    setLoading(true);
    setSubmitError('');

    try {
      const deliveryAddress = clampText([
        form.address.trim(),
        form.building.trim() ? `Building: ${form.building.trim()}` : '',
        form.floor.trim() ? `Floor: ${form.floor.trim()}` : '',
        form.apartment.trim() ? `Apartment: ${form.apartment.trim()}` : '',
      ].filter(Boolean).join(', '), 750);
      const phone2digits = form.phone2.trim() ? normalizePhoneDigits(form.phone2) : '';
      const deliveryNotes = clampText([
        phone2digits ? `Second phone: ${phone2digits}` : '',
        form.notes.trim(),
      ].filter(Boolean).join('\n'), 2000);

      const requestBody = {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: normalizePhoneDigits(form.phone),
          email: form.email ? clampText(form.email, 120) : undefined,
          address: deliveryAddress,
          city: form.city.trim(),
          governorate: form.governorate,
          area: form.area ? clampText(form.area, 120) : undefined,
          notes: deliveryNotes || undefined,
          paymentMethod: 'cod',
          subtotal: total,
          shippingFee: shippingFee ?? 0,
          total: grandTotal,
          items: items.map(({ product, quantity, variantId }) => ({ productId: product.id, quantity, variantId })),
      };
      // Same body => same key, so a double-click or network retry cannot create two orders.
      const signature = JSON.stringify(requestBody);
      if (idempotencyRef.current?.signature !== signature) {
        idempotencyRef.current = { signature, key: crypto.randomUUID() };
      }
      const res = await fetch('/api/store/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...requestBody, idempotencyKey: idempotencyRef.current.key }),
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok || !raw?.ok || typeof raw.orderId !== 'string') {
        throw new Error(
          typeof raw?.error === 'string' && raw.error.includes('out of date')
            ? 'TOTAL_MISMATCH'
            : raw?.code === 'STOCK_UNAVAILABLE'
              ? 'STOCK_UNAVAILABLE'
            : res.status === 429
              ? 'RATE_LIMIT'
              : 'CHECKOUT_FAILED',
        );
      }
      const orderId = raw.orderId as string;

      if (typeof window !== 'undefined') {
        const payload = {
          orderId,
          currency: 'EGP' as const,
          value: grandTotal,
          shipping: shippingFee ?? 0,
          items: items.map(({ product, quantity }) => ({
            id: product.id,
            sku: product.sku,
            name: product.name,
            category: product.category,
            price: product.price,
            quantity,
          })),
        };
        window.sessionStorage.setItem('imzone_last_purchase', JSON.stringify(payload));
      }

      clearCart();
      router.push(orderId ? `/order-success?order=${encodeURIComponent(orderId)}` : '/order-success');
    } catch (submitErr) {
      const code = submitErr instanceof Error ? submitErr.message : '';
      if (code === 'RATE_LIMIT') {
        setSubmitError(ar ? 'محاولات كثيرة في وقت قصير. حاول مرة أخرى بعد قليل.' : 'Too many checkout attempts from this connection. Try again shortly.');
      } else if (code === 'TOTAL_MISMATCH') {
        setSubmitError(ar ? 'حدّث الصفحة وحاول مرة أخرى، فإجمالي السلة تغيّر.' : 'Please refresh the page — your cart total is out of date.');
      } else if (code === 'STOCK_UNAVAILABLE') {
        setSubmitError(ar ? 'بعض المنتجات لم تعد متوفرة بالكمية المطلوبة. راجع السلة وحاول مرة تانية.' : 'Some items are no longer available in the requested quantity. Review your cart and try again.');
      } else if (code === 'PHONE_INVALID' || code === 'ORDER_ITEMS_INVALID') {
        setSubmitError(
          ar
            ? 'تعذّر إتمام الطلب. راجع بياناتك وحاول مرة أخرى.'
            : 'Could not place this order. Check your details and cart, then try again.',
        );
      } else {
        setSubmitError("Couldn't place order. Please check your details and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) return <CartSkeleton />;

  if (items.length === 0) {
    return (
      <div className="container-main py-20 text-center">
        <h2 className="mb-4 text-xl font-bold text-gray-800">{ar ? 'السلة فارغة' : 'Your cart is empty'}</h2>
        <Link href="/products" className="btn-primary">{t('shopNow')}</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory-50 pb-28 py-6 md:pb-8 md:py-8">
      <div className="container-main">
        <nav className="mb-5 flex items-center gap-1.5 text-sm text-gray-500">
          <Link href="/" className="hover:text-brand-700">{t('home')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <Link href="/cart" className="hover:text-brand-700">{t('cart')}</Link>
          <ChevronRight size={14} className="rtl:rotate-180" />
          <span className="font-semibold text-gray-950">{t('checkout')}</span>
        </nav>

        <div className="mb-5 rounded-2xl border border-green-100 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
          <PhoneCall size={16} className="me-2 inline" />
          {ar ? 'سنتصل بك لتأكيد الطلب قبل التوصيل. الدفع عند الاستلام دون دفع مقدم.' : 'We call to confirm before delivery. Cash on delivery, no upfront payment.'}
        </div>

        <form onSubmit={handleSubmit} noValidate className="grid min-w-0 gap-6 lg:grid-cols-[1fr_390px]">
          <div className="space-y-5">
            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                {submitError}
              </div>
            )}

            <CheckoutPanel number="1" title={t('contactInfo')} subtitle={ar ? 'بيانات التأكيد والتواصل' : 'Confirmation and contact details'}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={ar ? 'الاسم الأول' : 'First name'} name="firstName" value={form.firstName} error={errors.firstName} onChange={handleChange} autoComplete="given-name" />
                <Field label={ar ? 'اسم العائلة' : 'Last name'} name="lastName" value={form.lastName} error={errors.lastName} onChange={handleChange} autoComplete="family-name" />
                <Field label={ar ? 'رقم الموبايل' : 'Mobile number'} name="phone" value={form.phone} error={errors.phone} onChange={handleChange} placeholder="01xxxxxxxxx" type="tel" autoComplete="tel-national" dirLtr />
                <Field label={ar ? 'رقم موبايل إضافي' : 'Second mobile number'} name="phone2" value={form.phone2} error={errors.phone2} onChange={handleChange} placeholder="01xxxxxxxxx" type="tel" required={false} autoComplete="off" dirLtr />
                <div className="sm:col-span-2">
                  <Field label={ar ? 'البريد الإلكتروني' : 'Email'} name="email" value={form.email} onChange={handleChange} placeholder="name@example.com" type="email" required={false} autoComplete="email" dirLtr />
                </div>
              </div>
              <p className="mt-4 text-xs font-semibold text-gray-500">
                {ar ? 'نستخدم رقم الموبايل لتأكيد الطلب قبل الشحن.' : 'We call to confirm before delivery.'}
              </p>
            </CheckoutPanel>

            <CheckoutPanel number="2" title={t('deliveryAddress')} subtitle={ar ? 'اكتب العنوان بالتفصيل لتقليل تأخير التوصيل' : 'Add complete address details to avoid delivery delays'}>
              <div className="space-y-4">
                <Field label={ar ? 'العنوان / الشارع' : 'Street address'} name="address" value={form.address} error={errors.address} onChange={handleChange} placeholder={ar ? 'اسم الشارع والعلامة المميزة' : 'Street name and nearest landmark'} autoComplete="address-line1" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ar ? 'المبنى / رقم العمارة' : 'Building name or number'} name="building" value={form.building} onChange={handleChange} placeholder={ar ? 'مثال: عمارة 12' : 'e.g. Building 12'} required={false} autoComplete="address-line2" />
                  <Field label={ar ? 'الدور' : 'Floor'} name="floor" value={form.floor} onChange={handleChange} placeholder={ar ? 'مثال: الدور الثالث' : 'e.g. 3rd floor'} required={false} autoComplete="off" />
                  <Field label={ar ? 'الشقة' : 'Apartment'} name="apartment" value={form.apartment} onChange={handleChange} placeholder={ar ? 'رقم الشقة' : 'Apartment number'} required={false} autoComplete="off" />
                  <Field label={ar ? 'المنطقة / الحي' : 'Area / district'} name="area" value={form.area} onChange={handleChange} required={false} autoComplete="address-level3" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="checkout-governorate" className="mb-1.5 block text-sm font-bold text-gray-800">
                      {ar ? 'المحافظة' : 'Governorate'} <span className="text-red-700" aria-hidden>*</span>
                    </label>
                    <select
                      id="checkout-governorate"
                      name="governorate"
                      required
                      autoComplete="address-level1"
                      value={form.governorate}
                      onChange={handleChange}
                      aria-invalid={errors.governorate ? true : undefined}
                      aria-describedby={errors.governorate ? 'checkout-governorate-error' : undefined}
                      className={`input-base min-h-11 ${errors.governorate ? 'border-red-500' : ''}`}
                    >
                      {singleGovernorate ? null : <option value="">{ar ? 'اختر المحافظة' : 'Select governorate'}</option>}
                      {governorates.map((g) => (
                        <option key={g.value} value={g.value}>{ar ? `${g.ar} (${g.feeEgp} ج.م شحن)` : `${g.en} (${g.feeEgp} EGP delivery)`}</option>
                      ))}
                    </select>
                    {errors.governorate && <p id="checkout-governorate-error" className="mt-1 text-sm font-semibold text-red-700">{errors.governorate}</p>}
                  </div>
                  <div>
                    <label htmlFor="checkout-city" className="mb-1.5 block text-sm font-bold text-gray-800">
                      {ar ? 'المدينة' : 'City'} <span className="text-red-700" aria-hidden>*</span>
                    </label>
                    <select
                      id="checkout-city"
                      name="citySelect"
                      required
                      autoComplete="address-level2"
                      value={otherCity ? OTHER_CITY : form.city}
                      onChange={handleChange}
                      disabled={!form.governorate}
                      aria-invalid={errors.city && !otherCity ? true : undefined}
                      aria-describedby={errors.city && !otherCity ? 'checkout-city-error' : undefined}
                      className={`input-base min-h-11 ${errors.city && !otherCity ? 'border-red-500' : ''}`}
                    >
                      <option value="">{form.governorate ? (ar ? 'اختر المدينة' : 'Select city') : (ar ? 'اختر المحافظة أولًا' : 'Select governorate first')}</option>
                      {governorateCities.map((c) => (
                        <option key={c.value} value={c.value}>{ar ? c.ar : c.en}</option>
                      ))}
                      {form.governorate && <option value={OTHER_CITY}>{ar ? 'مدينة أخرى…' : 'Other city…'}</option>}
                    </select>
                    {otherCity && (
                      <input
                        id="checkout-city-other"
                        name="city"
                        type="text"
                        required
                        maxLength={50}
                        value={form.city}
                        onChange={handleChange}
                        placeholder={ar ? 'اكتب اسم المدينة أو القرية' : 'Type your city or village'}
                        aria-label={ar ? 'اسم المدينة' : 'City name'}
                        aria-invalid={errors.city ? true : undefined}
                        aria-describedby={errors.city ? 'checkout-city-error' : undefined}
                        className={`input-base mt-2 min-h-11 ${errors.city ? 'border-red-500' : ''}`}
                      />
                    )}
                    {errors.city && <p id="checkout-city-error" className="mt-1 text-sm font-semibold text-red-700">{errors.city}</p>}
                  </div>
                </div>
                <div>
                  <label htmlFor="checkout-notes" className="mb-1.5 block text-sm font-bold text-gray-800">{ar ? 'ملاحظات التوصيل' : 'Delivery notes'} <span className="font-medium text-gray-500">({ar ? 'اختياري' : 'optional'})</span></label>
                  <textarea id="checkout-notes" name="notes" value={form.notes} onChange={handleChange} rows={4} className="input-base min-h-28 resize-none" placeholder={ar ? 'أي تعليمات للتوصيل أو وقت مناسب للتواصل' : 'Any delivery instructions or preferred call time'} />
                </div>
              </div>
            </CheckoutPanel>

            <CheckoutPanel number="3" title={t('paymentMethod')} subtitle={ar ? 'الدفع عند الاستلام هو الخيار الحالي' : 'Cash on delivery is the current option'}>
              <div className="rounded-xl border-2 border-green-600 bg-green-50 p-4">
                <div className="flex gap-3">
                  <Banknote size={23} className="mt-0.5 shrink-0 text-green-700" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-gray-950">{t('cashOnDelivery')}</p>
                      <span className="rounded bg-green-700 px-2 py-0.5 text-xs font-semibold text-white">{t('codRecommended')}</span>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-gray-600">
                      {ar ? 'ادفع نقدًا عند استلام الطلب. سنتصل بك أولًا لتأكيده.' : 'Pay cash on delivery. No upfront payment. We call first to confirm.'}
                    </p>
                  </div>
                </div>
              </div>
            </CheckoutPanel>
          </div>

          <aside>
            <div className="card sticky top-28 p-4 md:p-5">
              <h2 className="mb-4 text-lg font-extrabold text-gray-950">{t('orderSummary')}</h2>
              <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                {items.map(({ product, quantity, cartKey, variantLabel }) => {
                  const name = ar && product.nameAr ? product.nameAr : product.name;
                  return (
                    <div key={cartKey ?? product.id} className="flex gap-3 rounded-xl border border-gray-100 bg-white p-2.5">
                      <LineItemThumb product={product} alt={name} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-bold leading-snug text-gray-950">{name}</p>
                        {variantLabel && <p className="mt-1 text-xs font-semibold text-gray-700">{variantLabel}</p>}
                        <p className="mt-1 text-xs font-semibold text-gray-600">
                          {ar ? 'الكمية' : 'Qty'}: {quantity}
                          {quantity > 1 ? ` · ${formatPrice(product.price, language)} ${ar ? 'للقطعة' : 'each'}` : ''}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-extrabold text-gray-950">{formatPrice(product.price * quantity, language)}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 space-y-3 border-t border-gray-200 pt-4 text-sm">
                <SummaryRow label={`${ar ? 'المجموع الفرعي' : 'Subtotal'} (${itemCount})`} value={formatPrice(total, language)} />
                <SummaryRow
                  label={ar ? 'الشحن' : 'Shipping'}
                  value={shippingFee === null
                    ? (ar ? 'حسب المحافظة' : 'By governorate')
                    : shippingFee === 0 ? (ar ? 'شحن مجاني' : 'Free') : formatPrice(shippingFee, language)}
                  positive={shippingFee === 0}
                />
                <div className="flex justify-between border-t border-gray-200 pt-4 text-lg font-extrabold text-gray-950">
                  <span>{ar ? 'الإجمالي' : 'Total'}</span>
                  <span>{shippingFee === null
                    ? `${ar ? 'من' : 'From'} ${formatPrice(total + MIN_DELIVERY_FEE, language)}`
                    : formatPrice(grandTotal, language)}</span>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-green-100 bg-green-50 p-4 text-sm text-green-900">
                <TrustLine Icon={Banknote} text={ar ? 'الدفع عند الاستلام متاح' : 'COD available'} />
                <TrustLine Icon={PhoneCall} text={ar ? 'مكالمة لتأكيد الطلب قبل التوصيل' : 'Confirmation call before delivery'} />
                <TrustLine Icon={Headphones} text={ar ? 'لأي استفسار عن طلبك تواصل معنا' : 'Questions about your order? Contact us'} />
                <TrustLine Icon={RotateCcw} text={`${returnsSummary(ar).title} · ${returnsSummary(ar).detail}`} />
                <p className="mt-2 text-xs text-green-900">
                  {STORE_PHONE_DISPLAY && <a href={storePhoneHref() ?? undefined} dir="ltr" className="font-bold underline">{STORE_PHONE_DISPLAY}</a>}
                  {STORE_PHONE_DISPLAY && WHATSAPP_CHAT_URL ? ' · ' : ''}
                  {WHATSAPP_CHAT_URL && <a href={WHATSAPP_CHAT_URL} rel="noopener noreferrer" className="font-bold underline">WhatsApp</a>}
                  {!STORE_PHONE_DISPLAY && !WHATSAPP_CHAT_URL && <Link href="/contact" className="font-bold underline">{ar ? 'صفحة التواصل' : 'Contact page'}</Link>}
                </p>
                <p className="mt-2 text-xs text-green-900">
                  {ar
                    ? `الدفع نقدًا عند الاستلام فقط. الشحن من ${MIN_DELIVERY_FEE} إلى ${MAX_DELIVERY_FEE} جنيهًا للطلب حسب المحافظة. الأسعار بالجنيه المصري. بإتمام الطلب فأنت توافق على `
                    : `Cash on delivery only. Shipping ${MIN_DELIVERY_FEE}–${MAX_DELIVERY_FEE} EGP per order depending on governorate. Prices in EGP. By placing your order you agree to our `}
                  <Link href="/terms" className="font-bold underline">{ar ? 'الشروط' : 'terms'}</Link>
                  {ar ? ' و' : ' and '}
                  <Link href={RETURN_POLICY_HREF} className="font-bold underline">{ar ? 'سياسة الاسترجاع والاستبدال' : 'returns & exchanges policy'}</Link>.
                </p>
              </div>

              <div className="sticky bottom-3 z-10 mt-5 rounded-2xl bg-white/95 pt-2 backdrop-blur lg:static lg:rounded-none lg:bg-transparent lg:p-0">
                <button type="submit" disabled={loading} className="btn-primary min-h-12 w-full text-base shadow-lg lg:shadow-sm">
                  {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Shield size={17} />}
                  {loading ? (ar ? 'جاري تأكيد الطلب...' : 'Placing order...') : t('placeOrder')}
                </button>
                <p className="mt-2 text-center text-xs font-semibold text-gray-500">
                  <Lock size={13} className="me-1 inline" />
                  {ar ? 'لا يوجد دفع مسبق' : 'No upfront payment'}
                </p>
              </div>

              <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <p className="mb-2 text-xs font-bold text-gray-600">
                  {ar ? 'الدفع' : 'Payment'}
                </p>
                <PaymentBadges />
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}

function CheckoutPanel({ number, title, subtitle, children }: { number: string; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 md:p-6">
      <div className="mb-5 flex gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-store-navy text-xs font-bold text-white" aria-hidden>{number}</span>
        <div>
          <h2 className="text-lg font-extrabold text-gray-950">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

interface FieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  error?: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
  /** Phone numbers and emails stay left-to-right inside RTL layouts. */
  dirLtr?: boolean;
}

function Field({ label, name, value, onChange, placeholder, error, type = 'text', required = true, autoComplete, dirLtr = false }: FieldProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const id = `checkout-${name}`;
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-gray-800">
        {label}{' '}
        {required ? <span className="text-red-700" aria-hidden>*</span> : <span className="font-medium text-gray-500">({ar ? 'اختياري' : 'optional'})</span>}
      </label>
      <input
        id={id}
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        inputMode={type === 'tel' ? 'tel' : type === 'email' ? 'email' : undefined}
        dir={dirLtr ? 'ltr' : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`input-base min-h-11 ${dirLtr && ar ? 'text-end' : ''} ${error ? 'border-red-500' : ''}`}
      />
      {error && <p id={errorId} className="mt-1 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}

function SummaryRow({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className="flex justify-between text-gray-600">
      <span>{label}</span>
      <span className={positive ? 'font-bold text-green-700' : 'font-bold text-gray-950'}>{value}</span>
    </div>
  );
}

function TrustLine({ Icon, text }: { Icon: typeof Truck; text: string }) {
  return (
    <p className="flex items-center gap-2 py-1 font-semibold">
      <Icon size={15} className="shrink-0" />
      {text}
    </p>
  );
}

function LineItemThumb({ product, alt }: { product: Product; alt: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-white">
      {product.imageUrl && !failed ? (
        <div className="absolute inset-2">
          <ProductImage src={product.imageUrl} alt={alt} sizes="64px" className="object-contain" />
        </div>
      ) : (
        <RetailIcon name={product.icon} size={25} className="text-gray-400" />
      )}
    </div>
  );
}

export default function CheckoutPage() {
  const { language } = useLanguage();
  if (ORDERING_ENABLED) return <CheckoutPageInner />;
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <p className="text-lg font-bold text-gray-900">
        {language === 'ar' ? 'الطلب أونلاين غير متاح حاليًا.' : 'Online ordering is not available yet.'}
      </p>
      <Link href="/products" className="mt-4 inline-block font-semibold underline">
        {language === 'ar' ? 'تصفح المنتجات' : 'Browse products'}
      </Link>
    </div>
  );
}
