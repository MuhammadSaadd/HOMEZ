'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Headset, MessageCircle, Phone, Mail, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { WHATSAPP_CHAT_URL, storePhoneHref } from '@/lib/sitePublic';

/** One small support button; the WhatsApp / Call / Contact options only appear on demand. */
export default function FloatingSupport() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const phoneHref = storePhoneHref();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open]);

  // Checkout and cart keep their own controls clear.
  if (pathname.startsWith('/checkout') || pathname.startsWith('/cart')) return null;
  // Product pages have a sticky add-to-cart bar on mobile.
  const hasStickyBar = /^\/products\/[^/]+/.test(pathname);

  const itemClass =
    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold text-store-navy transition-colors hover:bg-store-stone focus-visible:outline focus-visible:outline-2 focus-visible:outline-store-navy';

  return (
    <div
      ref={rootRef}
      className={`fixed z-30 flex flex-col items-end gap-3 end-4 md:bottom-6 md:end-6 ${
        hasStickyBar ? 'bottom-[calc(7.75rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      }`}
    >
      {open ? (
        <div
          id="support-menu"
          role="menu"
          aria-label={ar ? 'خيارات الدعم' : 'Support options'}
          className="w-52 rounded-2xl border border-store-divider bg-white p-1.5 shadow-xl"
        >
          {WHATSAPP_CHAT_URL ? (
            <a role="menuitem" href={WHATSAPP_CHAT_URL} target="_blank" rel="noopener noreferrer" className={itemClass}>
              <MessageCircle size={18} className="text-[#1f8a4c]" aria-hidden />
              {ar ? 'واتساب' : 'WhatsApp'}
            </a>
          ) : null}
          {phoneHref ? (
            <a role="menuitem" href={phoneHref} className={itemClass}>
              <Phone size={18} className="text-homex-terracotta-ink" aria-hidden />
              {ar ? 'اتصل بنا' : 'Call us'}
            </a>
          ) : null}
          <Link role="menuitem" href="/contact" className={itemClass}>
            <Mail size={18} className="text-store-petrol" aria-hidden />
            {ar ? 'تواصل معنا' : 'Contact'}
          </Link>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="support-menu"
        aria-haspopup="menu"
        aria-label={open ? (ar ? 'إغلاق الدعم' : 'Close support') : (ar ? 'الدعم والتواصل' : 'Support and contact')}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-homex-terracotta-ink text-white shadow-lg ring-2 ring-white transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-navy"
      >
        {open ? <X size={22} aria-hidden /> : <Headset size={22} aria-hidden />}
      </button>
    </div>
  );
}
