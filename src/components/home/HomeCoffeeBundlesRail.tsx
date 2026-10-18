'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Coffee, Tag } from 'lucide-react';
import { Product } from '@/types';
import SafeImage from '@/components/ui/SafeImage';
import { useLanguage } from '@/context/LanguageContext';
import { formatPrice } from '@/lib/format';
import { isCoffeeMachineProduct, isCoffeeBeansOrCapsulesProduct } from '@/lib/catalog/bundlePairs';
import { normalizeProduct } from '@/lib/storefront';
import { sanitizeProductForPublic } from '@/lib/productSanitize';

const MAX_BUNDLES = 4;

export type ManagedBundlePick = {
  machine: Product;
  addon: Product;
  bundleTitle?: string | null;
  bundlePriceEgp?: number | null;
};

function eligible(p: Product): boolean {
  if (!p.imageUrl?.trim()) return false;
  const price = p.priceEGP ?? p.price;
  return Number.isFinite(price) && price > 0;
}

function normBrand(b: string | undefined | null) {
  return (b ?? '').trim().toLowerCase();
}

export default function HomeCoffeeBundlesRail({ products }: { products: Product[] }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [managed, setManaged] = useState<ManagedBundlePick[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/storefront/bundles', { cache: 'no-store' })
      .then(async (res) => {
        const raw = await res.json().catch(() => ({})) as {
          ok?: boolean;
          bundles?: Array<{ bundle: Record<string, unknown>; machine?: unknown; addon?: unknown }>;
        };
        if (!raw?.ok || !Array.isArray(raw.bundles) || cancelled) return;
        const packs: ManagedBundlePick[] = [];
        for (const row of raw.bundles.slice(0, MAX_BUNDLES)) {
          if (!row.machine || !row.addon) continue;
          try {
            packs.push({
              machine: sanitizeProductForPublic(normalizeProduct(row.machine as Record<string, unknown>)),
              addon: sanitizeProductForPublic(normalizeProduct(row.addon as Record<string, unknown>)),
              bundleTitle: typeof row.bundle?.title === 'string' ? row.bundle.title : null,
              bundlePriceEgp:
                typeof row.bundle?.bundle_price_egp === 'number' ? row.bundle.bundle_price_egp : Number(row.bundle?.bundle_price_egp) || null,
            });
          } catch {
            continue;
          }
        }
        if (!cancelled) setManaged(packs);
      })
      .catch(() => {
        if (!cancelled) setManaged([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fallbackBundles = useMemo(() => {
    const machines = products
      .filter((p) => isCoffeeMachineProduct(p) && eligible(p))
      .sort((a, b) => a.id.localeCompare(b.id));
    const addons = products
      .filter((p) => isCoffeeBeansOrCapsulesProduct(p) && eligible(p))
      .sort((a, b) => a.id.localeCompare(b.id));
    if (!machines.length || !addons.length) return [];
    const seen = new Set<string>();
    const out: { machine: Product; addon: Product }[] = [];
    for (const machine of machines) {
      if (out.length >= MAX_BUNDLES) break;
      const brand = normBrand(machine.brand);
      const addonMatch =
        addons.find((a) => normBrand(a.brand) === brand && !seen.has(a.id)) ??
        addons.find((a) => !seen.has(a.id));
      if (!addonMatch) continue;
      seen.add(addonMatch.id);
      out.push({ machine, addon: addonMatch });
    }
    return out;
  }, [products]);

  const bundles: ManagedBundlePick[] = useMemo(() => {
    if (managed === null) return [];
    if (managed.length > 0) return managed;
    return fallbackBundles;
  }, [managed, fallbackBundles]);

  if (managed === null) return null;
  if (!bundles.length) return null;

  const showManaged = managed.length > 0;

  return (
    <section className="store-section store-y border-b border-store-divider bg-white" aria-labelledby="bundles-title">
      <div className="container-main">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="section-kicker flex items-center gap-1.5">
              <Coffee size={14} aria-hidden />
              {ar ? 'ركن القهوة' : 'Coffee corner'}
            </p>
            <h2 id="bundles-title" className="section-heading">
              {showManaged
                ? ar ? 'ماكينة مع إضافاتها' : 'Machine and essentials bundles'
                : ar ? 'منتجات تُستخدم معًا' : 'Pairs well together'}
            </h2>
            <p className="section-subheading">
              {showManaged
                ? ar
                  ? 'حزم جاهزة تجمع الماكينة مع ما تحتاجه لاستخدامها.'
                  : 'Ready-made sets that pair a machine with what you need to use it.'
                : ar
                  ? 'اقتراحات لماكينات قهوة مع منتجات متوافقة. يُحسب السعر من سعر كل منتج.'
                  : 'Suggested coffee machines with compatible add-ons. The price is the sum of both items.'}
            </p>
          </div>
          <Link
            href="/products?category=coffee-machines"
            className="btn-outline shrink-0 px-4"
          >
            {ar ? 'كل الماكينات' : 'All machines'}
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {bundles.map((entry, idx) => {
            const machine = entry.machine;
            const addon = entry.addon;
            const machinePrice = machine.priceEGP ?? machine.price;
            const addonPrice = addon.priceEGP ?? addon.price;
            let combined =
              typeof entry.bundlePriceEgp === 'number' && entry.bundlePriceEgp > 0
                ? entry.bundlePriceEgp
                : machinePrice + addonPrice;
            combined = combined || machinePrice + addonPrice;
            return (
              <div
                key={showManaged ? `${machine.id}-${addon.id}-${idx}` : `${machine.id}-${addon.id}`}
                className="group relative overflow-hidden rounded-xl border border-store-divider bg-white transition-colors hover:border-store-navy/30"
              >
                {showManaged ? (
                  <div className="flex items-center gap-1.5 bg-store-navy px-3 py-1.5">
                    <Tag size={12} className="text-homex-terracotta-soft" aria-hidden />
                    <span className="text-xs font-semibold text-white">{ar ? 'حزمة' : 'Bundle'}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-center gap-2 bg-store-ivory/95 px-4 py-5">
                  <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-store-divider/60 bg-white shadow-sm">
                    <SafeImage
                      src={machine.imageUrl ?? ''}
                      alt={machine.name}
                      className="h-full w-full object-contain p-1.5"
                      loading="lazy"
                    />
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#9C4936]/45 bg-[#9C4936]/10 text-[13px] font-bold text-[#9C4936]">
                    +
                  </span>
                  <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-store-divider/60 bg-white shadow-sm">
                    <SafeImage src={addon.imageUrl ?? ''} alt={addon.name} className="h-full w-full object-contain p-1.5" loading="lazy" />
                  </div>
                </div>

                <div className="border-t border-store-divider bg-white p-4">
                  {entry.bundleTitle?.trim() && (
                    <p className="mb-2 line-clamp-2 text-xs font-semibold text-store-muted">
                      {entry.bundleTitle.trim()}
                    </p>
                  )}
                  <p className="line-clamp-2 text-sm font-semibold text-store-navy">{machine.name}</p>
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-store-muted">+ {addon.name}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-store-muted">
                        {combined !== machinePrice + addonPrice ? (ar ? 'سعر الحزمة' : 'Bundle price') : (ar ? 'السعر الإجمالي' : 'Combined price')}
                      </p>
                      <p className="text-[18px] font-bold leading-tight text-store-navy">
                        {ar ? formatPrice(combined, 'ar') : formatPrice(combined)}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/products/${machine.id}`}
                    className="btn-primary mt-3 w-full justify-center"
                  >
                    {ar ? 'عرض الماكينة' : 'View machine'}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
