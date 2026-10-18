import type { MetadataRoute } from 'next';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND_NAME,
    short_name: BRAND_NAME,
    description: BRAND_TAGLINE.en,
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F4EF',
    theme_color: '#182B2D',
    icons: [
      { src: '/brand/homex-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/homex-icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
