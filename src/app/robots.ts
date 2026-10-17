import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/products', '/categories', '/contact', '/terms', '/privacy-policy', '/return-policy'],
        disallow: ['/admin', '/api/admin'],
      },
    ],
    sitemap: 'https://imzoneonline.com/sitemap.xml',
  };
}
