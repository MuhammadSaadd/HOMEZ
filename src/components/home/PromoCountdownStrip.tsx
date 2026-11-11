'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { NOVEMBER_CAMPAIGN_END_MS, countdownParts } from '@/lib/campaign';

/**
 * Compact homepage promo strip with the single November countdown (fixed Cairo deadline: 30 Nov 2026, 23:59:59).
 * Rendered after mount only inside a fixed-height box (no hydration mismatch or layout shift); no animation.
 * Hides itself at the deadline. Market comparisons are separate records and are not affected by it.
 */
export default function PromoCountdownStrip({ onExpire }: { onExpire?: () => void }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = now === null ? null : countdownParts(now);
  useEffect(() => {
    if (parts && parts.total === 0) onExpire?.();
  }, [parts, onExpire]);
  if (parts && parts.total === 0) return null;

  const units: ['days' | 'hours' | 'minutes' | 'seconds', string, string][] = [
    ['days', 'Days', 'يوم'], ['hours', 'Hrs', 'ساعة'], ['minutes', 'Min', 'دقيقة'], ['seconds', 'Sec', 'ثانية'],
  ];
  const endText = ar
    ? 'عروض نوفمبر بتنتهي يوم 30 نوفمبر 2026 الساعة 11:59 مساءً بتوقيت القاهرة.'
    : 'November offers end on 30 November 2026 at 11:59 PM Cairo time.';

  return (
    <section className="container-main py-4 md:py-5" aria-label={ar ? 'عروض نوفمبر' : 'November offers'}>
      <div className="flex flex-col gap-3 rounded-2xl bg-store-navy px-4 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5"
        data-countdown-end={NOVEMBER_CAMPAIGN_END_MS}>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-homex-terracotta-soft">{ar ? 'عروض نوفمبر' : 'November offers'}</p>
          <p className="mt-0.5 font-display text-base font-bold leading-snug md:text-lg">{ar ? 'بتنتهي خلال' : 'Ending in'}</p>
          <span className="sr-only">{endText}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end sm:gap-5">
          <div className="flex items-center gap-1 tabular-nums" dir="ltr" aria-hidden="true">
            {units.map(([k, en, a], i) => (
              <div key={k} className="flex items-center gap-1">
                {i > 0 ? <span className="pb-3 text-sm font-bold text-white/40">:</span> : null}
                <div className="flex w-[3.1rem] flex-col items-center rounded-lg bg-white/10 py-1.5">
                  <span className="font-display text-xl font-extrabold leading-none md:text-2xl">{parts ? String(parts[k]).padStart(2, '0') : '--'}</span>
                  <span className="mt-1 text-[10px] uppercase tracking-wide text-white/70">{ar ? a : en}</span>
                </div>
              </div>
            ))}
          </div>
          <Link href="/offers" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-2 text-sm font-bold text-store-navy hover:bg-ivory-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            {ar ? 'شوف العروض' : 'View offers'} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
