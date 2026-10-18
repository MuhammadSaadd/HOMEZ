'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface LazyMountProps {
  children: ReactNode;
  /** Reserved height while the content is not mounted yet (keeps scroll position stable). */
  minHeight?: number;
  /** Start mounting this far before the placeholder enters the viewport. */
  rootMargin?: string;
}

/**
 * Mounts below-the-fold content only when it is about to be seen. Skips React render/commit work
 * for sections the visitor may never reach (homepage rails), which lowers main-thread time at load.
 * Content that is already in or near the viewport mounts immediately; browsers without
 * IntersectionObserver mount straight away.
 */
export default function LazyMount({ children, minHeight = 420, rootMargin = '700px 0px' }: LazyMountProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShow(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [show, rootMargin]);

  if (show) return <>{children}</>;
  return <div ref={ref} style={{ minHeight }} aria-hidden="true" />;
}
