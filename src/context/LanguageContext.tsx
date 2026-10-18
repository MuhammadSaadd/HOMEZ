'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Language = 'en' | 'ar';

const dictionary = {
  en: {
    home: 'Home',
    categories: 'Categories',
    products: 'Products',
    offers: 'Offers',
    contact: 'Contact',
    cart: 'Cart',
    checkout: 'Checkout',
    searchPlaceholder: 'Search products, brands, or categories...',
    support: 'Support',
    admin: 'Admin',
    shopNow: 'Shop now',
    viewOffers: 'View offers',
    shopByCategory: 'Shop by category',
    bestSellers: 'Best sellers',
    offersTitle: 'Offers and discounts',
    featuredProducts: 'Featured products',
    newArrivals: 'New arrivals',
    recommended: 'Recommended for you',
    quickCategories: 'Quick categories',
    addToCart: 'Add to cart',
    outOfStock: 'Out of stock',
    inStock: 'In stock',
    lowStock: 'Low stock',
    viewDetails: 'View details',
    cashOnDelivery: 'Cash on delivery',
    orderSummary: 'Order summary',
    contactInfo: 'Contact information',
    deliveryAddress: 'Delivery address',
    paymentMethod: 'Payment method',
    placeOrder: 'Place order',
    codRecommended: 'Recommended',
    codText: 'Pay cash when your order arrives. We call first to confirm.',
    continueShopping: 'Continue shopping',
    addToCartDone: 'Added',
    toastAddedTitle: 'Added to cart',
    toastViewCart: 'View cart',
    toastCheckout: 'Checkout',
  },
  ar: {
    home: 'الرئيسية',
    categories: 'الأقسام',
    products: 'المنتجات',
    offers: 'العروض',
    contact: 'تواصل معنا',
    cart: 'السلة',
    checkout: 'إتمام الطلب',
    searchPlaceholder: 'ابحث عن منتج أو ماركة أو قسم...',
    support: 'الدعم',
    admin: 'الإدارة',
    shopNow: 'تسوق الآن',
    viewOffers: 'شاهد العروض',
    shopByCategory: 'تسوق حسب القسم',
    bestSellers: 'الأكثر مبيعاً',
    offersTitle: 'العروض والخصومات',
    featuredProducts: 'منتجات مختارة',
    newArrivals: 'وصل حديثاً',
    recommended: 'موصى بك',
    quickCategories: 'أقسام سريعة',
    addToCart: 'أضف إلى السلة',
    outOfStock: 'غير متوفر',
    inStock: 'متوفر',
    lowStock: 'كمية محدودة',
    viewDetails: 'عرض التفاصيل',
    cashOnDelivery: 'الدفع عند الاستلام',
    orderSummary: 'ملخص الطلب',
    contactInfo: 'بيانات التواصل',
    deliveryAddress: 'عنوان التوصيل',
    paymentMethod: 'طريقة الدفع',
    placeOrder: 'تأكيد الطلب',
    codRecommended: 'موصى به',
    codText: 'ادفع نقداً عند وصول الطلب. نتصل للتأكيد أولاً.',
    continueShopping: 'متابعة التسوق',
    addToCartDone: 'تمت الإضافة',
    toastAddedTitle: 'تمت الإضافة إلى السلة',
    toastViewCart: 'عرض السلة',
    toastCheckout: 'إتمام الطلب',
  },
} as const;

interface LanguageContextValue {
  language: Language;
  dir: 'ltr' | 'rtl';
  setLanguage: (language: Language) => void;
  t: (key: keyof typeof dictionary.en) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    const stored = localStorage.getItem('language');
    if (stored === 'ar' || stored === 'en') setLanguageState(stored);
  }, []);

  const dir = language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = dir;
    root.dataset.locale = language;
  }, [language, dir]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      dir,
      setLanguage: (next) => {
        setLanguageState(next);
        localStorage.setItem('language', next);
      },
      t: (key) => dictionary[language][key] ?? dictionary.en[key],
    }),
    [dir, language],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
