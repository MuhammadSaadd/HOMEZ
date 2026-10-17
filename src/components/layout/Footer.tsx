'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Banknote, HeadphonesIcon, Mail, MapPin, MessageCircle, Phone, Shield } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { IM_ZONE_SLOGAN, IM_ZONE_WARRANTY_6M } from '@/lib/brandCopy';
import { STORE_EMAIL_DISPLAY, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';

export default function Footer() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';

  const shopLinks = [
    { label: t('home'), href: '/' },
    { label: t('categories'), href: '/categories' },
    { label: t('products'), href: '/products' },
    { label: t('offers'), href: '/products?category=offers' },
    { label: t('contact'), href: '/contact' },
  ];
  const policyLinks = [
    { label: ar ? 'سياسة الخصوصية' : 'Privacy Policy', href: '/privacy-policy' },
    { label: ar ? 'سياسة الاسترجاع' : 'Return Policy', href: '/return-policy' },
    { label: ar ? 'الشروط والأحكام' : 'Terms & Conditions', href: '/terms' },
  ];
  const warrantyLine = ar ? IM_ZONE_WARRANTY_6M.ar : IM_ZONE_WARRANTY_6M.en;
  const phoneHref = storePhoneHref();

  return (
    <footer className="border-t-4 border-store-wood bg-store-navy text-white/85">
      <div className="container-main py-10 md:py-12">
        <div className="grid gap-8 border-b border-white/10 pb-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <Image
              src="/brand/imzone-logo-white.svg"
              alt="IM ZONE"
              width={196}
              height={52}
              className="h-9 w-auto max-w-[200px] object-contain object-left"
              unoptimized
            />
            <p className="mt-3 max-w-sm text-[12px] font-medium leading-snug text-white/80">
              {ar ? IM_ZONE_SLOGAN.ar : IM_ZONE_SLOGAN.en}
            </p>
            <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-white/75">
              {ar
                ? 'IM ZONE: تجارة أجهزة في مصر بتشكيلة واضحة، أسعار بالجنيه، ودعم قبل الشراء للمنزل والعمل.'
                : 'IM ZONE: Egyptian appliance retailer with clear range, EGP pricing, and pre-sales help for home and work.'}
            </p>
            <p className="mt-3 max-w-sm border-s-2 border-store-wood ps-3 text-[12px] font-medium leading-snug text-white/90">
              {warrantyLine}
            </p>
            <p className="mt-4 text-[11px] text-white/55">
              <Link href="/contact" className="font-semibold text-store-wood hover:underline">
                {ar ? 'تواصل معنا' : 'Contact us'}
              </Link>
              {WHATSAPP_CHAT_URL ? (
                <>
                  {' | '}
                  <a href={WHATSAPP_CHAT_URL} className="font-semibold text-store-wood hover:underline">
                    WhatsApp
                  </a>
                </>
              ) : null}
            </p>
          </div>

          <div className="lg:col-span-3">
            <h3 className="mb-3 border-b border-store-wood/50 pb-1 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              {ar ? 'التسوق' : 'Shop'}
            </h3>
            <ul className="space-y-2 text-[13px]">
              {shopLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-white/80 hover:text-white hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="mb-3 border-b border-store-wood/50 pb-1 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              {ar ? 'خدمة العملاء' : 'Customer service'}
            </h3>
            <ul className="space-y-2 text-[13px]">
              <li>
                <Link href="/contact" className="text-white/80 hover:text-white hover:underline">
                  {ar ? 'اتصل بنا' : 'Contact us'}
                </Link>
              </li>
              {policyLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-white/80 hover:text-white hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="mb-3 border-b border-store-wood/50 pb-1 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              {ar ? 'التواصل' : 'Contact'}
            </h3>
            <ul className="space-y-2.5 text-[12px] text-white/75">
              {STORE_PHONE_DISPLAY && phoneHref && (
                <li className="flex gap-2">
                  <Phone size={13} className="mt-0.5 shrink-0 text-store-wood" />
                  <a href={phoneHref} className="hover:text-white" dir="ltr">
                    {STORE_PHONE_DISPLAY}
                  </a>
                </li>
              )}
              {WHATSAPP_CHAT_URL ? (
                <li className="flex gap-2">
                  <MessageCircle size={13} className="mt-0.5 shrink-0 text-store-wood" />
                  <a href={WHATSAPP_CHAT_URL} className="hover:text-white">
                    WhatsApp
                  </a>
                </li>
              ) : null}
              {STORE_EMAIL_DISPLAY ? (
                <li className="flex gap-2">
                  <Mail size={13} className="mt-0.5 shrink-0 text-store-wood" />
                  <a href={`mailto:${STORE_EMAIL_DISPLAY}`} className="hover:text-white">
                    {STORE_EMAIL_DISPLAY}
                  </a>
                </li>
              ) : null}
              <li className="flex gap-2">
                <MapPin size={13} className="mt-0.5 shrink-0 text-store-wood" />
                <span>{ar ? 'الإسكندرية، نخدم عملاءنا في أنحاء مصر' : 'Based in Alexandria, serving customers across Egypt'}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mb-10 grid gap-8 border-y border-white/10 py-8 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              {ar ? 'التسوق حسب القسم' : 'Departments'}
            </p>
            <ul className="space-y-1.5 text-[13px] text-white/82">
              {RETAIL_DEPARTMENTS.map((d) => (
                <li key={d.slug}>
                  <Link href={`/products?category=${d.slug}`} className="hover:text-white hover:underline">
                    {ar ? d.ar : d.en}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              <HeadphonesIcon size={13} aria-hidden /> {ar ? 'دعم العملاء' : 'Customer support'}
            </p>
            <ul className="space-y-1.5 text-[13px] text-white/82">
              <li>
                {ar
                  ? 'مكالمة لتأكيد الطلب قبل الشحن، ومتابعة عبر الهاتف عند الحاجة.'
                  : 'We call to confirm before shipping and can follow up by phone when needed.'}
              </li>
              <li>
                <Link href="/contact" className="font-semibold text-store-wood hover:underline">
                  {ar ? 'صفحة التواصل' : 'Contact form'}
                </Link>
              </li>
              <li>{ar ? 'سياسة الإرجاع والشروط من الروابط في الأسفل.' : 'Return policy and terms are linked below.'}</li>
            </ul>
          </div>
          <div>
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              <Shield size={13} aria-hidden /> {ar ? 'الضمان' : 'Warranty'}
            </p>
            <p className="text-[13px] leading-relaxed text-white/80">{warrantyLine}</p>
            <Link href="/return-policy" className="mt-2 inline-block text-[12px] font-semibold text-store-wood hover:underline">
              {policyLinks[1].label}
            </Link>
          </div>
          <div>
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-store-wood">
              <Banknote size={13} aria-hidden /> {ar ? 'الدفع عند الاستلام' : 'Cash on delivery'}
            </p>
            <p className="text-[13px] leading-relaxed text-white/80">
              {ar
                ? 'ادفع عند استلام الطلب نقدًا. لا يوجد دفع بالبطاقة على الموقع حاليًا. نتصل لتأكيد الطلب قبل التوصيل.'
                : 'Pay cash when your order arrives. Card payment is not enabled on this site yet. We call to confirm before delivery.'}
            </p>
            {(STORE_PHONE_DISPLAY && phoneHref) || WHATSAPP_CHAT_URL ? (
              <div className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-[12px] text-white/88">
                {STORE_PHONE_DISPLAY && phoneHref ? (
                  <p className="flex items-center gap-2">
                    <Phone size={13} className="shrink-0 text-store-wood" />
                    <a href={phoneHref} className="hover:text-white" dir="ltr">{STORE_PHONE_DISPLAY}</a>
                  </p>
                ) : null}
                {WHATSAPP_CHAT_URL ? (
                  <p className="flex items-center gap-2">
                    <MessageCircle size={13} className="shrink-0 text-store-wood" />
                    <a href={WHATSAPP_CHAT_URL} className="hover:text-white">
                      WhatsApp
                    </a>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-3 border-t border-white/5 pt-6 text-[11px] text-white/55 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <p className="font-display text-[12px] text-white/75">© 2026 IM ZONE Egypt.</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-white/50">
            {(ar ? ['الدفع عند الاستلام', 'أسعار بالجنيه', 'دعم قبل الشراء'] : ['Cash on delivery', 'EGP pricing', 'Pre-sales help']).map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          <p className="text-white/45">Powered by Ivori Digitals</p>
        </div>
      </div>
    </footer>
  );
}
