'use client';

import Link from 'next/link';
import { CloudOff, PackageSearch, RotateCcw } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

type Kind = 'unavailable' | 'empty';

interface ServiceStateProps {
  kind: Kind;
  /** Overrides the default title / body (pass already-localised strings). */
  title?: string;
  body?: string;
  onRetry?: () => void;
  /** Secondary navigation, e.g. clear filters or browse all. */
  action?: { href: string; label: string };
  className?: string;
}

const COPY = {
  unavailable: {
    en: { title: 'Products can’t be loaded right now', body: 'The store catalogue is temporarily unavailable. Try again in a moment, or contact us if you need help with an order.' },
    ar: { title: 'تعذّر تحميل المنتجات الآن', body: 'كتالوج المتجر غير متاح مؤقتًا. حاول مرة أخرى بعد قليل، أو تواصل معنا إذا احتجت مساعدة في طلب.' },
  },
  empty: {
    en: { title: 'No products to show yet', body: 'Nothing matches here at the moment. Try another department or browse all products.' },
    ar: { title: 'لا توجد منتجات لعرضها حاليًا', body: 'لا توجد نتائج هنا الآن. جرّب قسمًا آخر أو تصفح كل المنتجات.' },
  },
} as const;

/**
 * Truthful service-state panel. "unavailable" means a request failed — never render it as an
 * empty result; "empty" means the request succeeded with no rows.
 */
export default function ServiceState({ kind, title, body, onRetry, action, className = '' }: ServiceStateProps) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const copy = COPY[kind][ar ? 'ar' : 'en'];
  const Icon = kind === 'unavailable' ? CloudOff : PackageSearch;

  return (
    <div className={`state-panel ${className}`} role={kind === 'unavailable' ? 'alert' : 'status'}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-homex-stone text-store-navy">
        <Icon size={22} strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-bold text-store-navy">{title ?? copy.title}</h2>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-store-muted">{body ?? copy.body}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn-primary">
            <RotateCcw size={16} aria-hidden />
            {ar ? 'حاول مرة أخرى' : 'Try again'}
          </button>
        ) : null}
        {action ? (
          <Link href={action.href} className="btn-outline">
            {action.label}
          </Link>
        ) : kind === 'unavailable' ? (
          <Link href="/contact" className="btn-outline">
            {ar ? 'تواصل معنا' : 'Contact us'}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
