'use client';

import Image from 'next/image';
import { useState } from 'react';
import SafeImage, { BrandedPlaceholder } from '@/components/ui/SafeImage';
import { isOptimizableImageUrl } from '@/lib/imageHosts';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  /** Above-the-fold image: preloaded, never lazy. Use for at most one or two images per page. */
  priority?: boolean;
  loading?: 'eager' | 'lazy';
  className?: string;
  onLoad?: () => void;
}

/**
 * Responsive product image. Fills its (relative, explicitly sized) parent, so it cannot cause layout
 * shift. Storage images are served as uploaded: the upload route already converts them to WebP of at most 1600 px
 * (median ~37 KB), so they never go through Vercel's image optimizer (Hobby quota exhausted on 2026-12-02 → HTTP 402).
 * Other URLs fall back to a plain lazy image, and failures show the branded placeholder.
 */
export default function ProductImage({ src, alt, priority = false, loading = 'lazy', className = '', onLoad }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const url = src?.trim() ?? '';

  if (!url || failed) {
    return <BrandedPlaceholder className="absolute inset-0" alt={alt} variant="default" />;
  }

  if (!isOptimizableImageUrl(url)) {
    return <SafeImage src={url} alt={alt} className={`absolute inset-0 h-full w-full ${className}`} loading={priority ? 'eager' : loading} />;
  }

  return (
    <Image
      src={url}
      alt={alt}
      fill
      unoptimized
      priority={priority}
      loading={priority ? undefined : loading}
      className={className}
      onLoad={onLoad}
      onError={() => setFailed(true)}
    />
  );
}
