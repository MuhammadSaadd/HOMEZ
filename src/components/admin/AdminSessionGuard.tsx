'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { adminLoginPublicPath } from '@/lib/adminBasePath';

const INACTIVITY_MS = 2 * 60 * 60 * 1000; // 2 hours

const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'] as const;

export default function AdminSessionGuard() {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function reset() {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        try {
          await fetch('/api/admin-logout', { method: 'POST' });
        } catch {
          // best-effort
        }
        router.replace(adminLoginPublicPath());
      }, INACTIVITY_MS);
    }

    reset();
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, reset, { passive: true });
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, reset);
      }
    };
  }, [router]);

  return null;
}
