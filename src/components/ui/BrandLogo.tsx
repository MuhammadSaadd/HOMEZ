'use client';

import { useState } from 'react';

/** Plain <img> (the Next optimizer rejects SVG) with a text fallback so a bad asset never shows a broken-image icon. */
export default function BrandLogo({ src, name, className }: { src?: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="text-lg font-bold tracking-tight text-store-navy">{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} width={140} height={48} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />;
}
