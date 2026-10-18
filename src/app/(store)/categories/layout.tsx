import type { Metadata } from 'next';

import { BRAND_NAME, SITE_URL as SITE } from '@/lib/brand';

export const metadata: Metadata = {
  title: { absolute: `Shop by category | ${BRAND_NAME}` },
  description:
    'Explore kitchen, coffee, personal care and more departments in Egypt, with clear EGP prices.',
  alternates: { canonical: `${SITE}/categories` },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    url: `${SITE}/categories`,
    title: `Categories | ${BRAND_NAME}`,
    description: 'Browse home appliances by department.',
  },
};

export default function CategoriesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
