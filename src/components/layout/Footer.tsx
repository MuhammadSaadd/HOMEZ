'use client';

import { ORDERING_ENABLED } from '@/lib/sitePublic';
import Link from 'next/link';
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { RETAIL_DEPARTMENTS } from '@/lib/retailNav';
import { useDepartmentAvailability, visibleDepartments } from '@/lib/departmentAvailability';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';
import HomexLogo, { HomexSymbol } from '@/components/brand/HomexLogo';
import { STORE_ADDRESS_AR, STORE_ADDRESS_EN, STORE_EMAIL_DISPLAY, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';

export default function Footer() {
  const { language, t } = useLanguage();
  const ar = language === 'ar';
  const { availability } = useDepartmentAvailability();
  const departments = visibleDepartments(RETAIL_DEPARTMENTS, availability);

  const shopLinks = [
    { label: t('products'), href: '/products' },
    { label: t('categories'), href: '/categories' },
    { label: t('offers'), href: '/offers' },
    ...(ORDERING_ENABLED ? [{ label: t('cart'), href: '/cart' }] : []),
    { label: ar ? 'حسابي' : 'My account', href: '/account' },
  ];
  const helpLinks = [
    { label: ar ? 'تواصل معنا' : 'Contact us', href: '/contact' },
    { label: ar ? 'من نحن' : 'About', href: '/about' },
    { label: ar ? 'سياسة الاسترجاع' : 'Return policy', href: '/return-policy' },
    { label: ar ? 'سياسة الخصوصية' : 'Privacy policy', href: '/privacy-policy' },
    { label: ar ? 'الشروط والأحكام' : 'Terms & conditions', href: '/terms' },
  ];
  const phoneHref = storePhoneHref();
  const hasDirectContact = Boolean((STORE_PHONE_DISPLAY && phoneHref) || WHATSAPP_CHAT_URL || STORE_EMAIL_DISPLAY);

  const headingClass = 'mb-3 text-sm font-semibold text-white';
  const linkClass = 'inline-block py-1 text-white/75 transition-colors hover:text-white hover:underline underline-offset-4';
  const showDepartments = availability.status !== 'ready' || departments.length > 0;

  return (
    <footer className="relative overflow-hidden bg-store-navy text-white/80">
      <HomexSymbol className="pointer-events-none absolute -bottom-16 h-72 w-auto text-white/[0.035] ltr:-right-10 rtl:-left-10" />
      <div className="container-main relative py-10 md:py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-12 lg:gap-x-8">
          <div className="col-span-2 lg:col-span-4">
            <HomexLogo tone="light" className="text-[2rem]" />
            <p className="mt-2 text-[13px] font-medium tracking-[0.08em] text-homex-terracotta-soft">
              {ar ? BRAND_TAGLINE.ar : BRAND_TAGLINE.en}
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">
              {ORDERING_ENABLED
                ? (ar ? 'أجهزة منزلية وعناية شخصية بأسعار بالجنيه المصري، والدفع عند الاستلام.' : 'Home appliances and personal care with EGP prices and cash on delivery.')
                : (ar ? 'تصفح الأجهزة المنزلية ومنتجات العناية الشخصية، والأسعار بالجنيه المصري حيث تتوفر.' : 'Explore home appliances and personal care, with EGP prices where available.')}
            </p>
          </div>

          <nav className="order-2 lg:col-span-2" aria-label={ar ? 'التسوق' : 'Shop'}>
            <h2 className={headingClass}>{ar ? 'تسوّق' : 'Shop'}</h2>
            <ul className="space-y-0.5 text-sm">
              {shopLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={linkClass}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="order-3 lg:order-4 lg:col-span-3">
            <nav aria-label={ar ? 'المساعدة' : 'Help'}>
              <h2 className={headingClass}>{ar ? 'المساعدة' : 'Help'}</h2>
              <ul className="space-y-0.5 text-sm">
                {helpLinks.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={linkClass}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
            {hasDirectContact ? (
              <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
                {STORE_PHONE_DISPLAY && phoneHref ? (
                  <li className="flex items-center gap-2">
                    <Phone size={15} className="shrink-0 text-homex-terracotta-soft" aria-hidden />
                    <a href={phoneHref} className="hover:text-white" dir="ltr">{STORE_PHONE_DISPLAY}</a>
                  </li>
                ) : null}
                {WHATSAPP_CHAT_URL ? (
                  <li className="flex items-center gap-2">
                    <MessageCircle size={15} className="shrink-0 text-homex-terracotta-soft" aria-hidden />
                    <a href={WHATSAPP_CHAT_URL} className="hover:text-white" rel="noopener noreferrer" target="_blank">WhatsApp</a>
                  </li>
                ) : null}
                <li className="flex items-start gap-2">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-homex-terracotta-soft" aria-hidden />
                  <span>{ar ? STORE_ADDRESS_AR : STORE_ADDRESS_EN}</span>
                </li>
                {STORE_EMAIL_DISPLAY ? (
                  <li className="flex items-center gap-2">
                    <Mail size={15} className="shrink-0 text-homex-terracotta-soft" aria-hidden />
                    <a href={`mailto:${STORE_EMAIL_DISPLAY}`} className="break-all hover:text-white">{STORE_EMAIL_DISPLAY}</a>
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>

          {showDepartments ? (
            <nav className="order-4 col-span-2 lg:order-3 lg:col-span-3" aria-label={ar ? 'الأقسام' : 'Departments'}>
              <h2 className={headingClass}>{ar ? 'الأقسام' : 'Departments'}</h2>
              {availability.status === 'loading' ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-1" aria-busy="true">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-5 w-3/4 rounded bg-white/10" />
                  ))}
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-x-4 text-sm lg:grid-cols-1">
                  {departments.map((d) => (
                    <li key={d.slug}>
                      <Link href={`/products?category=${d.slug}`} className={linkClass}>
                        {ar ? d.ar : d.en}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </nav>
          ) : null}
        </div>

        <div className="mt-8 flex flex-col gap-1.5 border-t border-white/10 pt-5 text-[13px] text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BRAND_NAME}
          </p>
          <p>Powered by Ivori Digitals</p>
        </div>
      </div>
    </footer>
  );
}
