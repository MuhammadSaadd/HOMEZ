'use client';

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, CheckCircle, ChevronRight, Headphones, Lock, PhoneCall, Shield, Truck } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/context/LanguageContext';
import RetailIcon from '@/components/ui/RetailIcon';
import PaymentBadges from '@/components/ui/PaymentBadges';
import { Product } from '@/types';
import { formatPrice } from '@/lib/format';
import { clampText, isValidEgyptianPhoneLoose, normalizePhoneDigits } from '@/lib/contactValidation';
import { supabase } from '@/lib/supabase';
import { trackInitiateCheckout } from '@/lib/analytics';

const egyptCities = [
  'Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Tanta', 'Zagazig', 'Ismailia', 'Suez',
  'Port Said', 'Damietta', 'Asyut', 'Sohag', 'Qena', 'Fayoum', 'Minya',
];

const emptyForm = {
  firstName: '',
  lastName: '',
  phone: '',
  phone2: '',
  email: '',
  address: '',
  city: '',
  area: '',
  building: '',
  floor: '',
  apartment: '',
  notes: '',
};

export default function CheckoutPage() {
  const { items, total, itemCount, clearCart, hydrated } = useCart();
  const { language, t } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Partial<typeof form>>({});

  const shippingFee = total >= 500 ? 0 : 50;
  const grandTotal = total + shippingFee;
  const ar = language === 'ar';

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
      value: grandTotal,
      items: items.map(({ product, quantity }) => ({
        id: product.id,
        name: product.name,
        category: product.category,
        price: product.price,
        quantity,
      })),
    });
  }, [grandTotal, hydrated, items]);

  function validate() {
    const errs: Partial<typeof form> = {};
    if (!form.firstName.trim()) errs.firstName = 'Required';
    if (!form.lastName.trim()) errs.lastName = 'Required';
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
    if (!form.address.trim()) errs.address = 'Required';
    if (!form.city) errs.city = 'Required';
    return errs;
  }

  function handleChange(event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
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

      const res = await fetch('/api/store/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: normalizePhoneDigits(form.phone),
          email: form.email ? clampText(form.email, 120) : undefined,
          address: deliveryAddress,
          city: form.city.trim(),
          area: form.area ? clampText(form.area, 120) : undefined,
          notes: deliveryNotes || undefined,
          paymentMethod: 'cod',
          subtotal: total,
          shippingFee,
          total: grandTotal,
          items: items.map(({ product, quantity }) => ({ productId: product.id, quantity })),
        }),
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok || !raw?.ok || typeof raw.orderId !== 'string') {
        throw new Error(
          typeof raw?.error === 'string' && raw.error.includes('out of date')
            ? 'TOTAL_MISMATCH'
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
          items: items.map(({ product, quantity }) => ({
            id: product.id,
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
        setSubmitError(ar ? 'طلبات كثيرة من هذا الاتصال. حاول لاحقاً.' : 'Too many checkout attempts from this connection. Try again shortly.');
      } else if (code === 'TOTAL_MISMATCH') {
        setSubmitError(ar ? 'تحديث الصفحة ثم المحاولة — إجمالي السلة غير محدّث.' : 'Please refresh the page — your cart total is out of date.');
      } else if (code === 'PHONE_INVALID' || code === 'ORDER_ITEMS_INVALID') {
        setSubmitError(
          ar
            ? 'تعذّر إتمام الطلب. تأكد من البيانات وحجم السلة وحاول مجدداً.'
            : 'Could not place this order. Check your details and cart, then try again.',
        );
      } else {
        setSubmitError("Couldn't place order. Please check your details and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) {
    return <div className="container-main py-20" />;
  }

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

        <form onSubmit={handleSubmit} className="grid min-w-0 gap-6 lg:grid-cols-[1fr_390px]">
          <div className="space-y-5">
            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                {submitError}
              </div>
            )}

            <CheckoutPanel number="1" title={t('contactInfo')} subtitle={ar ? 'بيانات التأكيد والتواصل' : 'Confirmation and contact details'}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={ar ? 'الاسم الأول' : 'First Name'} name="firstName" value={form.firstName} error={errors.firstName} onChange={handleChange} placeholder="Ahmed" />
                <Field label={ar ? 'اسم العائلة' : 'Last Name'} name="lastName" value={form.lastName} error={errors.lastName} onChange={handleChange} placeholder="Mohamed" />
                <Field label={ar ? 'رقم الموبايل' : 'Phone Number'} name="phone" value={form.phone} error={errors.phone} onChange={handleChange} placeholder="01xxxxxxxxx" type="tel" />
                <Field label={ar ? 'رقم موبايل إضافي' : 'Second Phone'} name="phone2" value={form.phone2} error={errors.phone2} onChange={handleChange} placeholder="Optional" type="tel" required={false} />
                <div className="sm:col-span-2">
                  <Field label={ar ? 'البريد الإلكتروني' : 'Email'} name="email" value={form.email} onChange={handleChange} placeholder="email@example.com" type="email" required={false} />
                </div>
              </div>
              <p className="mt-4 text-xs font-semibold text-gray-500">
                {ar ? 'نستخدم رقم الموبايل لتأكيد الطلب قبل الشحن.' : 'We call to confirm before delivery.'}
              </p>
            </CheckoutPanel>

            <CheckoutPanel number="2" title={t('deliveryAddress')} subtitle={ar ? 'اكتب العنوان بالتفصيل لتقليل تأخير التوصيل' : 'Add complete address details to avoid delivery delays'}>
              <div className="space-y-4">
                <Field label={ar ? 'العنوان / الشارع' : 'Street Address'} name="address" value={form.address} error={errors.address} onChange={handleChange} placeholder={ar ? 'اسم الشارع والعلامة المميزة' : 'Street name and nearest landmark'} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ar ? 'المبنى / رقم العمارة' : 'Building Name / Number'} name="building" value={form.building} onChange={handleChange} placeholder={ar ? 'مثال: عمارة 12' : 'Example: Building 12'} required={false} />
                  <Field label={ar ? 'الدور' : 'Floor'} name="floor" value={form.floor} onChange={handleChange} placeholder={ar ? 'مثال: الدور الثالث' : 'Example: 3rd floor'} required={false} />
                  <Field label={ar ? 'الشقة' : 'Apartment'} name="apartment" value={form.apartment} onChange={handleChange} placeholder={ar ? 'رقم الشقة' : 'Apartment number'} required={false} />
                  <Field label={ar ? 'المنطقة / الحي' : 'Area / District'} name="area" value={form.area} onChange={handleChange} placeholder="Nasr City" required={false} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">
                    {ar ? 'المحافظة / المدينة' : 'City'} <span className="text-red-600">*</span>
                  </label>
                  <select name="city" value={form.city} onChange={handleChange} className={`input-base min-h-11 ${errors.city ? 'border-red-400' : ''}`}>
                    <option value="">{ar ? 'اختر المدينة' : 'Select city'}</option>
                    {egyptCities.map((city) => <option key={city} value={city}>{city}</option>)}
                  </select>
                  {errors.city && <p className="mt-1 text-xs font-semibold text-red-600">{errors.city}</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">{ar ? 'ملاحظات التوصيل' : 'Delivery Notes'} <span className="font-medium text-gray-400">({ar ? 'اختياري' : 'optional'})</span></label>
                  <textarea name="notes" value={form.notes} onChange={handleChange} rows={4} className="input-base min-h-28 resize-none" placeholder={ar ? 'أي تعليمات للتوصيل أو وقت مناسب للتواصل' : 'Any delivery instructions or preferred call time'} />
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
                      <span className="rounded bg-green-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t('codRecommended')}</span>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-gray-600">
                      {ar ? 'ادفع عند استلام الطلب. سنتصل لتأكيد الطلب أولا.' : 'Pay cash on delivery. No upfront payment. We call first to confirm.'}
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
                {items.map(({ product, quantity }) => {
                  const name = ar && product.nameAr ? product.nameAr : product.name;
                  return (
                    <div key={product.id} className="flex gap-3 rounded-xl border border-gray-100 bg-white p-2.5">
                      <LineItemThumb product={product} alt={name} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-bold leading-snug text-gray-950">{name}</p>
                        <p className="mt-1 text-xs font-semibold text-gray-500">Qty: {quantity}</p>
                      </div>
                      <p className="shrink-0 text-sm font-extrabold text-gray-950">{formatPrice(product.price * quantity, language)}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 space-y-3 border-t border-gray-200 pt-4 text-sm">
                <SummaryRow label={`${ar ? 'المجموع الفرعي' : 'Subtotal'} (${itemCount})`} value={formatPrice(total, language)} />
                <SummaryRow label={ar ? 'الشحن' : 'Shipping'} value={shippingFee === 0 ? (ar ? 'مجاني' : 'FREE') : formatPrice(shippingFee, language)} positive={shippingFee === 0} />
                <div className="flex justify-between border-t border-gray-200 pt-4 text-lg font-extrabold text-gray-950">
                  <span>{ar ? 'الإجمالي' : 'Total'}</span>
                  <span>{formatPrice(grandTotal, language)}</span>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-green-100 bg-green-50 p-4 text-sm text-green-900">
                <TrustLine Icon={Banknote} text={ar ? 'الدفع عند الاستلام متاح' : 'COD available'} />
                <TrustLine Icon={PhoneCall} text={ar ? 'مكالمة تأكيد آمنة قبل التوصيل' : 'Secure confirmation call'} />
                <TrustLine Icon={Headphones} text={ar ? 'دعم للتوصيل والمتابعة' : 'Delivery support'} />
              </div>

              <div className="sticky bottom-3 z-10 mt-5 rounded-2xl bg-white/95 pt-2 backdrop-blur lg:static lg:rounded-none lg:bg-transparent lg:p-0">
                <button type="submit" disabled={loading} className="btn-primary min-h-12 w-full text-base shadow-lg lg:shadow-sm">
                  {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Shield size={17} />}
                  {loading ? (ar ? 'جاري تأكيد الطلب...' : 'Placing order...') : t('placeOrder')}
                </button>
                <p className="mt-2 text-center text-xs font-semibold text-gray-500">
                  <Lock size={13} className="me-1 inline" />
                  {ar ? 'بدون دفع مقدم' : 'No upfront payment'}
                </p>
              </div>

              <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <p className="mb-2 text-xs font-black uppercase text-gray-500">
                  {ar ? 'التوصيل والدفع عند الاستلام' : 'Delivery & Cash on Delivery'}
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
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{number}</span>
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
}

function Field({ label, name, value, onChange, placeholder, error, type = 'text', required = true }: FieldProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  return (
    <div>
      <label className="mb-1.5 block text-sm font-bold text-gray-800">
        {label}{' '}
        {required ? <span className="text-red-600">*</span> : <span className="font-medium text-gray-400">({ar ? 'اختياري' : 'optional'})</span>}
      </label>
      <input type={type} name={name} value={value} onChange={onChange} placeholder={placeholder} className={`input-base min-h-11 ${error ? 'border-red-400' : ''}`} />
      {error && <p className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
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
    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-white">
      {product.imageUrl && !failed ? (
        <img
          src={product.imageUrl}
          alt={alt}
          className="h-full w-full object-contain p-2"
          onError={() => setFailed(true)}
        />
      ) : (
        <RetailIcon name={product.icon} size={25} className="text-gray-400" />
      )}
    </div>
  );
}
