'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';

interface PolicyPageProps {
  titleEn: string;
  titleAr: string;
  sections: { headingEn: string; headingAr: string; bodyEn: string; bodyAr: string }[];
}

export default function PolicyPage({ titleEn, titleAr, sections }: PolicyPageProps) {
  const { language } = useLanguage();
  return (
    <div className="bg-gray-50 py-10">
      <div className="container-main max-w-4xl">
        <Link href="/" className="mb-6 inline-flex text-sm font-bold text-brand-700">{language === 'ar' ? 'العودة للرئيسية' : 'Back to home'}</Link>
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm md:p-8">
          <h1 className="text-3xl font-black text-gray-950">{language === 'ar' ? titleAr : titleEn}</h1>
          <div className="mt-6 space-y-6">
            {sections.map((section) => (
              <section key={section.headingEn}>
                <h2 className="text-lg font-black text-gray-950">{language === 'ar' ? section.headingAr : section.headingEn}</h2>
                <p className="mt-2 leading-7 text-gray-600">{language === 'ar' ? section.bodyAr : section.bodyEn}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
