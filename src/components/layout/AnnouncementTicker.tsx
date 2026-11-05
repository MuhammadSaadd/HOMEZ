'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { TICKER_SECONDS, type AnnouncementSettings } from '@/lib/storefrontSettings';

/**
 * Slim owner-managed announcement strip. CSS-only motion (no JS timers); it pauses on hover/focus and is
 * static under prefers-reduced-motion. The text is rendered twice for a seamless loop; the copy is aria-hidden.
 */
export default function AnnouncementTicker({ settings }: { settings: AnnouncementSettings }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (!settings.enabled) return null;
  const text = (ar ? settings.text_ar : settings.text_en) || settings.text_en || settings.text_ar;
  if (!text) return null;
  const seconds = TICKER_SECONDS[settings.speed];
  const run = (hidden: boolean) => (
    <span className="hx-ticker-item" aria-hidden={hidden || undefined}>
      {text}
    </span>
  );
  const track = (
    <div className="hx-ticker-track" style={{ animationDuration: `${seconds}s` }} dir={ar ? 'rtl' : 'ltr'}>
      {run(false)}
      {run(true)}
    </div>
  );
  return (
    <div className="hx-ticker bg-store-navy text-[13px] font-medium text-white" role="region" aria-label={ar ? 'إعلان' : 'Announcement'}>
      {settings.href ? (
        <Link href={settings.href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-homex-terracotta">
          {track}
        </Link>
      ) : (
        track
      )}
    </div>
  );
}
