import type { Metadata } from 'next';
import HomePageClient from '@/app/(store)/HomePageClient';

const SITE = 'https://imzoneonline.com';

export const metadata: Metadata = {
  title: { absolute: 'IM ZONE | Buy Appliances & Coffee Online in Egypt' },
  description:
    'Shop home appliances, espresso and capsule machines, and kitchen essentials in Egypt. Fast delivery, cash on delivery (COD), and clear EGP prices at IM ZONE.',
  keywords: ['IM ZONE', 'home appliances Egypt', 'coffee machines Egypt', 'kitchen appliances', 'cash on delivery', 'EGP'],
  alternates: {
    canonical: SITE,
    languages: {
      'en-EG': SITE,
      'ar-EG': SITE,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    alternateLocale: ['ar_EG'],
    url: SITE,
    siteName: 'IM ZONE',
    title: 'IM ZONE | Shop Appliances Online in Egypt',
    description:
      'Kitchen appliances, coffee gear, personal care & more — delivery across Egypt with COD where available.',
    images: [{ url: '/brand/imzone-logo-white.svg', width: 200, height: 52, alt: 'IM ZONE' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'IM ZONE | Shop Appliances Online in Egypt',
    description:
      'Kitchen appliances, coffee gear & more — COD and delivery across Egypt.',
    images: ['/brand/imzone-logo-white.svg'],
  },
};

export default function HomePage() {
  return <HomePageClient />;
}
