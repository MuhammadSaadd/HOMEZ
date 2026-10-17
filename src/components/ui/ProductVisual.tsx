'use client';

/* eslint-disable @next/next/no-img-element */

import RetailIcon from '@/components/ui/RetailIcon';
import { useState } from 'react';

interface ProductVisualProps {
  icon: string;
  imageUrl?: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export default function ProductVisual({ icon, imageUrl, label = 'IM ZONE', size = 'md', className = '' }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const dims = {
    sm: 'h-32',
    md: 'h-48 md:h-56',
    lg: 'h-[380px] md:h-[520px]',
  }[size];

  const iconSize = {
    sm: 38,
    md: 62,
    lg: 120,
  }[size];

  return (
    <div className={`relative flex ${dims} items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_0%,#ffffff_0%,#f3f4f6_42%,#e5e7eb_100%)] ${className}`}>
      <div className="absolute inset-x-6 bottom-5 h-8 rounded-full bg-gray-900/10 blur-xl" />
      <div className="relative flex flex-col items-center">
        <div className="flex h-28 w-28 items-center justify-center rounded-2xl border border-gray-200 bg-white p-3 shadow-lg md:h-36 md:w-36">
          {imageUrl && !failed ? (
            <img src={imageUrl} alt={label || icon} className="h-full w-full object-contain mix-blend-multiply" loading="lazy" onError={() => setFailed(true)} />
          ) : (
            <RetailIcon name={icon} size={iconSize} className="text-gray-800" />
          )}
        </div>
        <div className="mt-3 rounded-full border border-gray-200 bg-white px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-gray-500 shadow-sm">
          {label}
        </div>
      </div>
      <div className="absolute left-4 top-4 h-2 w-16 rounded-full bg-white/80" />
      <div className="absolute right-5 top-8 h-2 w-10 rounded-full bg-white/70" />
    </div>
  );
}
