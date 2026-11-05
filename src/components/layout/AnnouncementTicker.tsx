'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { TICKER_SECONDS, type AnnouncementSettings } from '@/lib/storefrontSettings';

/** Copies of the message inside one group; each group is also at least one viewport wide (CSS min-width). */
const REPEAT = 3;

/**
 * Seamless announcement ticker. The track holds two identical groups, each at least 100vw wide, and slides by exactly
 * one group width (-50% of the track; +50% in RTL), so the second group lands where the first started: no gap, no jump.
 * CSS-only motion; pauses on hover/focus; under prefers-reduced-motion a single static message is shown.
 */
export default function AnnouncementTicker({ settings }: { settings: AnnouncementSettings }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (!settings.enabled) return null;
  const text = (ar ? settings.text_ar : settings.text_en) || settings.text_en || settings.text_ar;
  if (!text) return null;
  const group = (copy: number) => (
    <div className="hx-ticker-group" aria-hidden={copy > 0 || undefined}>
      {Array.from({ length: REPEAT }).map((_, i) => (
        <span key={i} className="hx-ticker-item" aria-hidden={i > 0 || undefined}>
          {text}
        </span>
      ))}
    </div>
  );
  const track = (
    <div className="hx-ticker-track" dir={ar ? 'rtl' : 'ltr'} style={{ animationDuration: `${TICKER_SECONDS[settings.speed]}s` }}>
      {group(0)}
      {group(1)}
    </div>
  );
  return (
    <div className="hx-ticker bg-store-navy text-[13px] font-medium leading-5 text-white" role="region" aria-label={ar ? 'إعلان' : 'Announcement'}>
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
