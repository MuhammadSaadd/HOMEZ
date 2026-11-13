'use client';

import NovemberCountdown from '@/components/home/NovemberCountdown';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import ProductRail from '@/components/home/ProductRail';
import SafeImage from '@/components/ui/SafeImage';
import ProductImage from '@/components/ui/ProductImage';
import { formatPrice } from '@/lib/format';
import { useLanguage } from '@/context/LanguageContext';
import { departmentChildren, useDepartmentAvailability } from '@/lib/departmentAvailability';
import { RETAIL_CHILD_CHIPS } from '@/lib/catalog/retailBrowsing';
import type { MerchSection } from '@/lib/storefrontSettings';
import type { Product } from '@/types';

type Props = { section: MerchSection; products: Product[]; curated: boolean };

const text = (ar: boolean, en: string, a: string) => (ar ? a || en : en || a);
const imageOf = (p?: Product) => (p ? p.imageUrl || p.images?.[0] || '' : '');

/** Subcategory shortcuts that have published products right now (no empty chips). */
function Chips({ dept, ar }: { dept: string; ar: boolean }) {
  const { availability } = useDepartmentAvailability();
  const kids = departmentChildren(availability, dept).slice(0, 6);
  const chips = RETAIL_CHILD_CHIPS[dept] ?? [];
  if (!kids.length) return null;
  return (
    <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      {kids.map((k) => {
        const chip = chips.find((c) => c.labelEn === k.en);
        return (
          <li key={k.en} className="shrink-0">
            <Link
              href={chip ? `/products?category=${dept}&child=${chip.slug}` : `/products?category=${dept}`}
              className="inline-flex min-h-[36px] items-center rounded-full border border-store-divider bg-white px-3.5 text-[13px] font-medium text-store-navy hover:border-store-navy/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-navy"
            >
              {ar ? k.ar : k.en}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SectionHead({ section, ar, dark = false }: { section: MerchSection; ar: boolean; dark?: boolean }) {
  const subtitle = text(ar, section.subtitle_en, section.subtitle_ar);
  return (
    <div>
      <h2 className={`font-display text-2xl font-bold tracking-tight md:text-[28px] ${dark ? 'text-white' : 'text-store-navy'}`}>
        {text(ar, section.title_en, section.title_ar)}
      </h2>
      {subtitle ? <p className={`mt-1 text-sm md:text-[15px] ${dark ? 'text-white/75' : 'text-store-muted'}`}>{subtitle}</p> : null}
    </div>
  );
}

/** Coffee: editorial panel (owner image or the lead machine's photo) beside a compact product grid. */
export function CoffeeCorner({ section, products, curated }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (products.length < 2) return null;
  // Without an owner image, the lead machine's photo fronts the panel and is not repeated in the grid.
  const hero = section.image_url || imageOf(products[0]);
  const grid = section.image_url ? products.slice(0, 6) : products.slice(1, 7);
  const label = curated ? (ar ? 'مختار' : 'Selected') : undefined;
  return (
    <section className="store-section bg-white py-10 md:py-14" aria-labelledby="coffee-corner">
      <div className="container-main grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
        <div className="relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-2xl bg-store-navy p-6 md:p-8">
          <div id="coffee-corner"><SectionHead section={section} ar={ar} dark /></div>
          {hero ? (
            <div className="my-6 flex flex-1 items-center justify-center rounded-xl bg-white p-5">
              <SafeImage src={hero} alt="" loading="lazy" className="h-48 w-auto max-w-full object-contain md:h-64" />
            </div>
          ) : null}
          <Link href={section.cta_href} className="btn-accent self-start px-6">
            {ar ? 'تسوق القهوة' : 'Shop coffee'}
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 [&>*:nth-child(n+5)]:hidden md:[&>*:nth-child(n+5)]:block">
          {grid.map((p) => (
            <ProductCard key={p.id} product={p} compact imageLoading="lazy" editorialLabel={label} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Offers: only products whose selling price is below a genuine compare-at price; hidden otherwise. */
export function OffersRail({ section, products }: Props) {
  if (!products.length) return null;
  return (
    <ProductRail
      title={section.title_en}
      titleAr={section.title_ar}
      subtitle={section.subtitle_en}
      subtitleAr={section.subtitle_ar}
      products={products}
      tone="ivory"
      viewAllHref={section.cta_href}
    />
  );
}

/** Kitchen: subcategory chips and a grid (4 on phones, up to 8 on desktop). */
export function KitchenEssentials({ section, products, curated }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (products.length < 2) return null;
  const label = curated ? (ar ? 'مختار' : 'Selected') : undefined;
  return (
    <section className="store-section bg-ivory-50 py-10 md:py-14" aria-label={text(ar, section.title_en, section.title_ar)}>
      <div className="container-main">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <SectionHead section={section} ar={ar} />
          <Link href={section.cta_href} className="inline-flex items-center gap-1 text-sm font-semibold text-store-navy hover:text-homex-terracotta-ink">
            {ar ? 'كل أجهزة المطبخ' : 'All kitchen appliances'} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden />
          </Link>
        </div>
        <div className="mb-5"><Chips dept="kitchen-appliances" ar={ar} /></div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 [&>*:nth-child(n+5)]:hidden md:[&>*:nth-child(n+5)]:block">
          {products.slice(0, 8).map((p) => (
            <ProductCard key={p.id} product={p} imageLoading="lazy" editorialLabel={label} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Personal care: subcategory chips above a swipeable rail. */
export function PersonalCarePicks({ section, products, curated }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (products.length < 2) return null;
  return (
    <div className="bg-white">
      <ProductRail
        title={section.title_en}
        titleAr={section.title_ar}
        subtitle={section.subtitle_en}
        subtitleAr={section.subtitle_ar}
        products={products}
        viewAllHref={section.cta_href}
        sectionClassName="!pb-4"
        editorialLabel={curated ? (ar ? 'مختار' : 'Selected') : undefined}
      />
      <div className="container-main pb-10 md:pb-14"><Chips dept="personal-care" ar={ar} /></div>
    </div>
  );
}

/** November Picks: owner-curated coffee and kitchen products. Neutral seasonal label; genuine discounts show their own badge. */
export function NovemberPicks({ section, products, countdown = false, onCampaignEnd }: Props & { countdown?: boolean; onCampaignEnd?: () => void }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (products.length < 2) return null;
  const label = ar ? 'اختيار نوفمبر' : 'November Pick';
  const timer = countdown ? <NovemberCountdown onExpire={onCampaignEnd} /> : null;
  if (section.layout === 'rail') {
    return (
      <>
        {timer ? <div className="container-main pt-6">{timer}</div> : null}
        <ProductRail title={section.title_en} titleAr={section.title_ar} subtitle={section.subtitle_en} subtitleAr={section.subtitle_ar}
          products={products} viewAllHref={section.cta_href} editorialLabel={label} />
      </>
    );
  }
  return (
    <section className="store-section border-b border-store-divider pb-10 pt-8 md:pb-14 md:pt-10" aria-label={text(ar, section.title_en, section.title_ar)}>
      <div className="container-main">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <SectionHead section={section} ar={ar} />
          <Link href={section.cta_href} className="inline-flex items-center gap-1 text-sm font-semibold text-store-navy hover:text-homex-terracotta-ink">
            {ar ? 'عرض الكل' : 'View all'} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden />
          </Link>
        </div>
        {timer ? <div className="mb-5">{timer}</div> : null}
        {/* Phones and tablets: one swipeable row. Desktop: one even row of up to 6 (3 per row on smaller laptops). */}
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 lg:pb-0 xl:grid-cols-6">
          {products.slice(0, 6).map((p) => (
            <li key={p.id} className="w-[46vw] max-w-[220px] shrink-0 snap-start md:w-[30vw] lg:w-auto lg:max-w-none">
              <ProductCard product={p} compact imageLoading="lazy" editorialLabel={label} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Just added: compact horizontal tiles (image beside text), a lighter rhythm than the card grids above. */
export function JustAdded({ section, products }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  if (products.length < 2) return null;
  return (
    <section className="store-section bg-ivory-50 py-10 md:py-12" aria-label={text(ar, section.title_en, section.title_ar)}>
      <div className="container-main">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <SectionHead section={section} ar={ar} />
          <Link href={section.cta_href} className="inline-flex items-center gap-1 text-sm font-semibold text-store-navy hover:text-homex-terracotta-ink">
            {ar ? 'كل المنتجات' : 'All products'} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden />
          </Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => {
            const name = (ar ? p.nameAr : p.name) || p.name;
            return (
              <li key={p.id}>
                <Link href={`/products/${p.id}`} className="flex h-full items-center gap-3 rounded-xl border border-store-divider bg-white p-3 transition-colors hover:border-store-navy/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-store-navy">
                  <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-white">
                    <ProductImage src={imageOf(p)} alt={name} sizes="80px" className="object-contain" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-homex-terracotta-ink">{p.brand}</span>
                    <span className="mt-0.5 line-clamp-2 block text-sm font-semibold leading-snug text-store-navy">{name}</span>
                    <span className="mt-1 block text-sm font-bold text-store-ink">{formatPrice(p.price, language)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
