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
      'https://connect.facebook.net',
      'https://vercel.live',
      'https://va.vercel-scripts.com',
    ].join(' '),
    ["style-src", "'self'", "'unsafe-inline'"].join(' '),
    ["img-src", "'self'", 'data:', 'blob:', 'https:'].join(' '),
    ["font-src", "'self'", 'data:', 'https:'].join(' '),
    [
      'connect-src',
      "'self'",
      'https://*.supabase.co',
      'wss://*.supabase.co',
      'https://www.google-analytics.com',
      'https://region1.google-analytics.com',
      'https://www.googletagmanager.com',
      'https://www.facebook.com',
      'https://connect.facebook.net',
    ].join(' '),
    ["frame-src", "'self'", 'https://www.facebook.com'].join(' '),
    ["frame-ancestors", "'none'"].join(' '),
    ["base-uri", "'self'"].join(' '),
    ["form-action", "'self'"].join(' '),
    'upgrade-insecure-requests',
  ].join('; ');
}

const nextConfig = {
  images: {
    remotePatterns: [],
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
