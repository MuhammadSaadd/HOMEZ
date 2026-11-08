import type { Metadata, Viewport } from 'next';
import { Manrope, Readex_Pro } from 'next/font/google';
import { BRAND_NAME, BRAND_SOCIAL_IMAGE, BRAND_TAGLINE, SITE_URL } from '@/lib/brand';
import JsonLd from '@/components/seo/JsonLd';
import './globals.css';

/** One variable Latin family for display + body; Arabic glyphs load only when Arabic text renders. */
const sans = Manrope({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

const arabic = Readex_Pro({
  subsets: ['arabic'],
  display: 'swap',
  preload: false,
  variable: '--font-arabic',
});

const DEFAULT_TITLE = `${BRAND_NAME} | ${BRAND_TAGLINE.en}`;
const DEFAULT_DESCRIPTION =
  "Shop coffee machines, kitchen appliances and personal care from Braun, Philips, Kenwood, De'Longhi and more in Egypt. Clear EGP prices and cash on delivery.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${BRAND_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: BRAND_NAME,
  keywords: [BRAND_NAME, 'home appliances Egypt', 'coffee machines Egypt', 'kitchen appliances Egypt', 'personal care Egypt', 'أجهزة منزلية مصر', 'ماكينات قهوة', 'أجهزة مطبخ'],
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    alternateLocale: ['ar_EG'],
    url: SITE_URL,
    siteName: BRAND_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [BRAND_SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [BRAND_SOCIAL_IMAGE.url],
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
};

export const viewport: Viewport = {
  themeColor: '#182B2D',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: BRAND_NAME,
    slogan: BRAND_TAGLINE.en,
    url: SITE_URL,
    logo: `${SITE_URL}/brand/homex-icon-512.png`,
    areaServed: 'EG',
  };
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: BRAND_NAME,
    url: SITE_URL,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/products?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${sans.variable} ${arabic.variable}`}
    >
      <body className="flex min-h-screen flex-col overflow-x-hidden">
        <JsonLd data={organizationJsonLd} />
        <JsonLd data={websiteJsonLd} />
        {children}
      </body>
    </html>
  );
}
