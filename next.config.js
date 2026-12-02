/** @type {import('next').NextConfig} */

function contentSecurityPolicy() {
  /** Single-line CSP — accommodates GA4 / GTM / Meta Pixel / Supabase. */
  return [
    "default-src 'self'",
    [
      'script-src',
      "'self'",
      "'unsafe-inline'",
      'https://www.googletagmanager.com',
      'https://www.google-analytics.com',
      'https://www.googleadservices.com',
      'https://googleads.g.doubleclick.net',
      'https://connect.facebook.net',
      'https://vercel.live',
      'https://va.vercel-scripts.com',
      // Geidea Checkout V2 hosted payment popup (Egypt).
      'https://www.merchant.geidea.net',
    ].join(' '),
    ["style-src", "'self'", "'unsafe-inline'", 'https://www.merchant.geidea.net'].join(' '),
    ["img-src", "'self'", 'data:', 'blob:', 'https:'].join(' '),
    ["font-src", "'self'", 'data:', 'https:'].join(' '),
    [
      'connect-src',
      "'self'",
      'https://*.supabase.co',
      'wss://*.supabase.co',
      // GA4 / Google Ads collection endpoints (Google's documented CSP for gtag.js).
      'https://*.google-analytics.com',
      'https://analytics.google.com',
      'https://*.analytics.google.com',
      'https://*.googletagmanager.com',
      'https://*.g.doubleclick.net',
      'https://www.google.com',
      'https://www.google.com.eg',
      'https://pagead2.googlesyndication.com',
      'https://www.googleadservices.com',
      'https://www.facebook.com',
      'https://connect.facebook.net',
      'https://www.merchant.geidea.net',
      'https://api.merchant.geidea.net',
    ].join(' '),
    // Card 3-D Secure (issuer ACS pages) can navigate the Geidea frame to bank domains, so frames allow https:.
    ["frame-src", 'https:', "'self'", 'https://www.facebook.com', 'https://td.doubleclick.net', 'https://www.googletagmanager.com'].join(' '),
    ["frame-ancestors", "'none'"].join(' '),
    ["base-uri", "'self'"].join(' '),
    ["form-action", "'self'"].join(' '),
    'upgrade-insecure-requests',
  ].join('; ');
}

/** Hosts allowed to go through the image optimizer: the Supabase project (public Storage bucket) plus
 * anything listed in NEXT_PUBLIC_IMAGE_HOSTS. Mirrors `src/lib/imageHosts.ts`. */
function imageRemotePatterns() {
  const hosts = new Set();
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) hosts.add(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host);
  } catch {
    /* malformed env: no remote images */
  }
  for (const h of (process.env.NEXT_PUBLIC_IMAGE_HOSTS || '').split(',')) {
    if (h.trim()) hosts.add(h.trim());
  }
  return Array.from(hosts).map((host) => {
    const [hostname, port] = host.split(':');
    return port ? { hostname, port } : { hostname };
  });
}

const nextConfig = {
  images: {
    // Every stored image is already WebP sized at upload (products <=1600 px, banners <=2400/1200 px), so next/image
    // serves the files as-is: zero Vercel image transformations (the Hobby quota was exhausted -> HTTP 402).
    unoptimized: true,
    remotePatterns: imageRemotePatterns(),
    formats: ['image/webp'],
    // Fewer distinct widths = fewer billable image transformations (Vercel Hobby quota); covers phone to 1920px desktop.
    deviceSizes: [384, 640, 828, 1080, 1440, 1920],
    imageSizes: [64, 96, 128, 256],
    // Product images are re-uploaded under new file names when replaced, so cache them for a long time.
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin' },
          {
            key: 'Permissions-Policy',
            value: [
              'camera=()',
              'microphone=()',
              'geolocation=()',
              'interest-cohort=()',
              'payment=()',
              'usb=()',
              'midi=()',
            ].join(', '),
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
