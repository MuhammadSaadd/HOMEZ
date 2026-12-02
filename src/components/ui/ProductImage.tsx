'use client';

import Image from 'next/image';
import { useState } from 'react';
import SafeImage, { BrandedPlaceholder } from '@/components/ui/SafeImage';
import { isOptimizableImageUrl } from '@/lib/imageHosts';

/**
 * Fixed optimizer widths. Each stored image is transformed at most once per variant and every device and page reuses the
 * same cached file: 'card' (640 px) covers grid cards, cart/checkout/gallery thumbnails at 3x on phones; 'detail'
 * (1080 px) is the product page's main image. Both widths must stay in next.config.js deviceSizes.
 * (A responsive srcset produced up to 7 widths per image, each a separate billable Vercel image transformation.)
 */
export const PRODUCT_IMAGE_WIDTHS = { card: 640, detail: 1080 } as const;
const PRODUCT_IMAGE_QUALITY = 75;

export function productImageUrl(src: string, variant: keyof typeof PRODUCT_IMAGE_WIDTHS = 'card'): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${PRODUCT_IMAGE_WIDTHS[variant]}&q=${PRODUCT_IMAGE_QUALITY}`;
}

interface ProductImageProps {
  src?: string | null;
  alt: string;
  variant?: keyof typeof PRODUCT_IMAGE_WIDTHS;
  /** Above-the-fold image: preloaded, never lazy. Use for at most one or two images per page. */
  priority?: boolean;
  loading?: 'eager' | 'lazy';
  className?: string;
  onLoad?: () => void;
}

/**
 * Responsive product image. Fills its (relative, explicitly sized) parent, so it cannot cause layout
 * shift. Storage-hosted images go through the Next.js optimizer at one fixed width per variant (see above); other URLs
 * fall back to a plain lazy image, and failures show the branded placeholder.
 */
export default function ProductImage({ src, alt, variant = 'card', priority = false, loading = 'lazy', className = '', onLoad }: ProductImageProps) {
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
      src={productImageUrl(url, variant)}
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
