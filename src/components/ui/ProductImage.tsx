'use client';

import Image from 'next/image';
import { useState } from 'react';
import SafeImage, { BrandedPlaceholder } from '@/components/ui/SafeImage';
import { isOptimizableImageUrl } from '@/lib/imageHosts';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  /** Rendered size hint so the optimizer picks a small file (e.g. cards are ~50vw on phones). */
  sizes: string;
  /** Above-the-fold image: preloaded, never lazy. Use for at most one or two images per page. */
  priority?: boolean;
  loading?: 'eager' | 'lazy';
  className?: string;
  onLoad?: () => void;
}

/**
 * Responsive product image. Fills its (relative, explicitly sized) parent, so it cannot cause layout
 * shift. Storage-hosted images are resized and re-encoded by the Next.js optimizer; other URLs fall
 * back to a plain lazy image, and failures show the branded placeholder.
 */
export default function ProductImage({ src, alt, sizes, priority = false, loading = 'lazy', className = '', onLoad }: ProductImageProps) {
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
      sizes={sizes}
      priority={priority}
      loading={priority ? undefined : loading}
      className={className}
      onLoad={onLoad}
      onError={() => setFailed(true)}
    />
  );
}
