'use client';

import Link from 'next/link';
import { HelpCircle, MessageCircle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { CONTACT_FORM_ENABLED, STORE_EMAIL_DISPLAY, STORE_PHONE_DISPLAY, WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';

type Variant = 'compact' | 'prominent';

export default function SupportBeforeBuy({ variant = 'compact' }: { variant?: Variant }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const phoneHref = storePhoneHref();
  const hasPhone = Boolean(STORE_PHONE_DISPLAY && phoneHref);
  const hasWa = Boolean(WHATSAPP_CHAT_URL);
  if (!hasPhone && !hasWa && !STORE_EMAIL_DISPLAY && !CONTACT_FORM_ENABLED) return null;

  const title = ar ? 'توافق وتأكيد قبل الشراء' : 'Fit check before you buy';
  const body = ar
    ? 'غير متأكد أن القطعة تناسب جهازك؟ تواصل معنا قبل الشراء.'
    : 'Not sure this fits? Contact us before buying.';

  const cardCls =
    variant === 'prominent'
      ? 'rounded-xl border-2 border-store-wood/30 bg-ivory-50 p-5 text-start shadow-sm'
      : 'rounded-lg border border-store-divider bg-ivory-50/80 p-4 text-start';

  return (
    <aside className={cardCls} dir={ar ? 'rtl' : 'ltr'}>
      <div className="flex gap-3">
        <HelpCircle className="mt-0.5 shrink-0 text-store-wood" size={variant === 'prominent' ? 22 : 18} aria-hidden />
        <div className="min-w-0">
          <p className={`font-display font-semibold text-store-navy ${variant === 'prominent' ? 'text-base' : 'text-sm'}`}>
            {title}
          </p>
          <p className={`mt-1.5 text-store-ink ${variant === 'prominent' ? 'text-sm leading-relaxed' : 'text-xs leading-relaxed text-store-muted'}`}>
            {body}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
            {hasWa ? (
              <a href={WHATSAPP_CHAT_URL!} className="inline-flex items-center gap-1.5 text-emerald-800 hover:underline">
                <MessageCircle size={14} />
                WhatsApp
              </a>
            ) : null}
            {hasPhone ? (
              <a href={phoneHref!} className="text-store-navy hover:underline" dir="ltr">
                {STORE_PHONE_DISPLAY}
              </a>
            ) : null}
            <Link href="/contact" className="inline-flex items-center gap-1 text-store-navy hover:underline">
              {ar ? 'صفحة التواصل' : 'Contact page'}
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
