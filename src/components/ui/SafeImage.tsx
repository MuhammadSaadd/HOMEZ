'use client';
/* eslint-disable @next/next/no-img-element */

import { useState } from 'react';
import { HomexSymbol } from '@/components/brand/HomexLogo';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fallbackSrc?: string;
  /** Default = catalog placeholder; hero = dark stage grid (hero-only) */
  placeholderVariant?: 'default' | 'hero';
}

export function BrandedPlaceholder({
  className,
  alt,
  variant,
}: {
  className: string;
  alt: string;
  variant: 'default' | 'hero';
}) {
  if (variant === 'hero') {
    return (
      <div
        className={`homex-image-placeholder homex-image-placeholder--hero ${className}`}
        role={alt ? 'img' : 'presentation'}
        aria-label={alt || undefined}
        aria-hidden={!alt}
      />
    );
  }

  return (
    <div
      className={`homex-image-placeholder homex-image-placeholder--card relative overflow-hidden ${className}`}
      role={alt ? 'img' : 'presentation'}
      aria-label={alt || undefined}
      aria-hidden={!alt}
    >
      <span className="homex-placeholder-mark" aria-hidden>
        <HomexSymbol className="h-4 w-auto" />
      </span>
    </div>
  );
}

export default function SafeImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fallbackSrc,
  placeholderVariant = 'default',
}: SafeImageProps) {
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  const trimmed = src?.trim() ?? '';
  const fb = fallbackSrc?.trim() ?? '';

  if (!trimmed) {
    return <BrandedPlaceholder className={className} alt={alt} variant={placeholderVariant} />;
  }

  if (primaryFailed && !fb) {
    return <BrandedPlaceholder className={className} alt={alt} variant={placeholderVariant} />;
  }

  if (primaryFailed && fb && fallbackFailed) {
    return <BrandedPlaceholder className={className} alt={alt} variant={placeholderVariant} />;
  }

  const resolved = primaryFailed ? fb : trimmed;

  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      onError={() => {
        if (!primaryFailed) setPrimaryFailed(true);
        else setFallbackFailed(true);
      }}
    />
  );
}
