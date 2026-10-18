import type { Metadata } from 'next';

import { BRAND_NAME, SITE_URL as SITE } from '@/lib/brand';

export const metadata: Metadata = {
  title: { absolute: `Shop all products | ${BRAND_NAME}` },
  description:
    'Browse kitchen appliances, coffee machines, small appliances and more in Egypt, with clear EGP prices.',
  alternates: { canonical: `${SITE}/products` },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    url: `${SITE}/products`,
    title: `Shop all products | ${BRAND_NAME}`,
    description:
      'Browse home appliances and coffee essentials with clear EGP prices.',
  },
};

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
