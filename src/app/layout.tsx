import type { Metadata } from 'next';
import { Cairo, IBM_Plex_Sans, Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-inter',
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-cairo',
});

const display = IBM_Plex_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-display',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://imzoneonline.com'),
  title: {
    default: 'IM ZONE | Buy Appliances & Coffee Online in Egypt',
    template: '%s | Buy Online in Egypt | IM ZONE',
  },
  description:
    'Kitchen appliances, coffee machines, personal care & more — nationwide delivery & cash on delivery (COD). Clear EGP prices at IM ZONE.',
  keywords: 'IM ZONE Egypt, home appliances Egypt, electronics Egypt, air fryer Egypt, coffee machines Egypt, cash on delivery, premium appliances',
  alternates: {
    canonical: 'https://imzoneonline.com',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://imzoneonline.com',
    siteName: 'IM ZONE',
    title: 'IM ZONE | Buy Appliances & Coffee Online in Egypt',
    description:
      'Shop appliances, coffee machines, personal care, health care, and spare parts in Egypt with cash on delivery.',
    images: [
      {
        url: '/brand/imzone-logo-white.svg',
        width: 200,
        height: 52,
        alt: 'IM ZONE',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IM ZONE | Buy Appliances & Coffee Online in Egypt',
    description:
      'Shop appliances, coffee machines, personal care, health care, and spare parts in Egypt with cash on delivery.',
    images: ['/brand/imzone-logo-white.svg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.png', type: 'image/png' },
      { url: '/brand/imzone-logo-white.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.png',
    apple: '/favicon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'IM ZONE',
    url: 'https://imzoneonline.com',
    logo: 'https://imzoneonline.com/brand/imzone-logo-white.svg',
  };
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'IM ZONE',
    url: 'https://imzoneonline.com',
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://imzoneonline.com/products?q={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${inter.variable} ${cairo.variable} ${display.variable}`}
    >
      <body className="flex min-h-screen flex-col overflow-x-hidden">
        <script type="application/ld+json" suppressHydrationWarning>
          {JSON.stringify(organizationJsonLd)}
        </script>
        <script type="application/ld+json" suppressHydrationWarning>
          {JSON.stringify(websiteJsonLd)}
        </script>
        {children}
      </body>
    </html>
  );
}
