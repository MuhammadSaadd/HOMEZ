import type { Metadata } from 'next';

const SITE = 'https://imzoneonline.com';

export const metadata: Metadata = {
  title: { absolute: 'Shop by Category | Buy Online in Egypt | IM ZONE' },
  description:
    'Explore kitchens, coffee, personal care & more in Egypt — clear prices in EGP, fast delivery & COD options on IM ZONE.',
  alternates: { canonical: `${SITE}/categories` },
  openGraph: {
    type: 'website',
    locale: 'en_EG',
    url: `${SITE}/categories`,
    title: 'Categories | IM ZONE Egypt',
    description: 'Browse appliances by department — delivery nationwide.',
  },
};

export default function CategoriesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
