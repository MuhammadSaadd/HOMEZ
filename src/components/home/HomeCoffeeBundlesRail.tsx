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
    <section className="store-section mx-auto max-w-[1280px] border-b border-store-divider bg-gradient-to-b from-[#0d1f33] to-[#0b1728] px-4 py-10 md:px-6 md:py-11">
      <div className="container-main transition-colors">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="section-kicker flex items-center gap-1.5 text-[#A67C52]">
              <Coffee size={11} aria-hidden />
              {ar ? 'حزم حصرية' : 'Exclusive bundles'}
            </p>
            <h2 className="font-display text-xl font-semibold tracking-tight text-white md:text-2xl">
              {ar ? 'ماكينة + إضافات مختارة' : 'Machine + hand-picked essentials'}
            </h2>
            <p className="mt-1 text-[13px] text-white/65">
              {showManaged
                ? ar
                  ? 'حِزم مخزونة من لوحة التحكم'
                  : 'Curated bundles from admin'
                : ar
                  ? 'اقتراحات تلقائية عند عدم وجود حزم مفعّلة'
                  : 'Auto suggestions when no active bundles'}
            </p>
          </div>
          <Link
            href="/products?category=coffee-machines"
            className="shrink-0 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-[11px] font-semibold text-white/90 backdrop-blur-sm transition hover:border-[#A67C52]/50 hover:bg-white/15"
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
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover"
              >
                <div className="flex items-center gap-1.5 bg-[#c0392b] px-3 py-1.5">
                  <Tag size={10} className="text-white/90" aria-hidden />
                  <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-white">
                    {ar ? 'عرض حصري على الحزمة' : 'Exclusive bundle offer'}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-2 bg-store-ivory/95 px-4 py-5">
                  <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-store-divider/60 bg-white shadow-sm">
                    <SafeImage
                      src={machine.imageUrl ?? ''}
                      alt={machine.name}
                      className="h-full w-full object-contain p-1.5"
                      loading="lazy"
                    />
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#8B5E3C]/45 bg-[#8B5E3C]/10 text-[13px] font-bold text-[#8B5E3C]">
                    +
                  </span>
                  <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-store-divider/60 bg-white shadow-sm">
                    <SafeImage src={addon.imageUrl ?? ''} alt={addon.name} className="h-full w-full object-contain p-1.5" loading="lazy" />
                  </div>
                </div>

                <div className="border-t border-store-divider bg-white p-4">
                  {entry.bundleTitle?.trim() && (
                    <p className="mb-2 line-clamp-2 text-[11px] font-bold uppercase tracking-wide text-store-muted">
                      {entry.bundleTitle.trim()}
                    </p>
                  )}
                  <p className="line-clamp-1 text-[12px] font-bold text-store-navy">{machine.name}</p>
                  <p className="line-clamp-1 text-[11px] text-store-muted">{addon.name}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-medium text-store-muted">
                        {ar ? 'السعر' : combined !== machinePrice + addonPrice ? 'Bundle price' : 'Combined price'}
                      </p>
                      <p className="text-[18px] font-bold leading-tight text-store-navy">
                        {ar ? formatPrice(combined, 'ar') : formatPrice(combined)}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/products/${machine.id}`}
                    className="btn-primary mt-3 w-full justify-center py-2 text-[12px]"
                  >
                    {ar ? 'تسوق الحزمة' : 'Shop this bundle'}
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
