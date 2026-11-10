import type { Metadata } from 'next';
import Link from 'next/link';
import HomexLogo from '@/components/brand/HomexLogo';

export const metadata: Metadata = { title: 'Page not found | homeX', robots: { index: false, follow: true } };

/** Branded 404 (bilingual; the language preference lives client-side, so both are shown). Keeps a real 404 status. */
export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center bg-[#f7f4ef] px-4 py-16 text-center">
      <Link href="/" aria-label="homeX home"><HomexLogo className="text-4xl" /></Link>
      <div className="mt-8 grid max-w-2xl gap-6 sm:grid-cols-2">
        <section lang="en" dir="ltr">
          <h1 className="text-2xl font-black text-gray-950">Page not found</h1>
          <p className="mt-2 text-sm text-gray-600">The page you are looking for does not exist or is no longer available.</p>
        </section>
        <section lang="ar" dir="rtl">
          <h2 className="text-2xl font-black text-gray-950">الصفحة مش موجودة</h2>
          <p className="mt-2 text-sm text-gray-600">الصفحة اللي بتدور عليها مش موجودة أو مبقتش متاحة.</p>
        </section>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn-primary px-5 py-2 text-sm">Home · الرئيسية</Link>
        <Link href="/products" className="btn-outline px-5 py-2 text-sm">Shop · المنتجات</Link>
      </div>
    </main>
  );
}
