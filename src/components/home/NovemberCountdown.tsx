'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { NOVEMBER_CAMPAIGN_END_MS, countdownParts } from '@/lib/campaign';

/**
 * Countdown to the fixed Cairo deadline (same for every visitor; nothing stored per visitor, so a refresh cannot
 * reset it). Rendered after mount only, inside a fixed-size box, so there is no hydration mismatch or layout shift.
 * No animation; the ticking digits are hidden from screen readers, which get one static sentence instead.
 */
export default function NovemberCountdown({ onExpire }: { onExpire?: () => void }) {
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

  const units: [keyof NonNullable<typeof parts>, string, string][] = [
    ['days', 'Days', 'يوم'], ['hours', 'Hours', 'ساعة'], ['minutes', 'Min', 'دقيقة'], ['seconds', 'Sec', 'ثانية'],
  ];
  const endText = ar ? 'تنتهي اختيارات نوفمبر يوم 30 نوفمبر 2026 الساعة 11:59 مساءً بتوقيت القاهرة.' : 'November Picks end on 30 November 2026 at 11:59 PM Cairo time.';

  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-store-navy px-3 py-2.5 text-white sm:w-auto sm:px-4" data-countdown-end={NOVEMBER_CAMPAIGN_END_MS}>
      <p className="text-[13px] font-semibold text-homex-terracotta-soft">{ar ? 'اختيارات نوفمبر بتنتهي خلال' : 'November Picks End In'}</p>
      <span className="sr-only">{endText}</span>
      <div className="flex items-center gap-1.5 tabular-nums" dir="ltr" aria-hidden="true">
        {units.map(([k, en, a], i) => (
          <div key={k} className="flex items-center gap-1.5">
            {i > 0 ? <span className="text-sm font-bold text-homex-terracotta-soft">:</span> : null}
            <div className="flex min-w-[2.6rem] flex-col items-center rounded-md bg-white/10 px-1.5 py-1">
              <span className="font-display text-lg font-extrabold leading-none">{parts ? String(parts[k]).padStart(2, '0') : '--'}</span>
              <span className="mt-0.5 text-[10px] uppercase tracking-wide text-white/70">{ar ? a : en}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
