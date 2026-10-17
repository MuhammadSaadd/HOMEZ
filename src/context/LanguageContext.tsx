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
    heroEyebrow: 'Weekend appliance offers',
    heroTitle: 'Best deals on coffee machines and small appliances',
    heroSubtitle:
      'Shop coffee machines, grinders, air fryers, kettles, and kitchen essentials with clear EGP prices, cash on delivery, and warranty support.',
    shopNow: 'Shop now',
    viewOffers: 'View offers',
    shopByCategory: 'Shop by category',
    categoriesSubtitle: 'Find the right department quickly',
    bestSellers: 'Best sellers',
    bestSellersSubtitle: 'Popular products customers order again',
    offersTitle: 'Offers and discounts',
    offersSubtitle: 'Selected deals with clear savings in EGP',
    featuredProducts: 'Featured products',
    featuredSubtitle: 'Reliable picks for Egyptian homes',
    newArrivals: 'New arrivals',
    limitedOffers: 'Limited offers',
    recommended: 'Recommended for you',
    quickCategories: 'Quick categories',
    dealCoffee: 'Coffee machine deals',
    dealTv: 'TVs and screens',
    dealSmall: 'Small appliances',
    dealCare: 'Personal care',
    whyChooseUs: 'Why choose IM ZONE',
    addToCart: 'Add to cart',
    outOfStock: 'Out of stock',
    inStock: 'In stock',
    lowStock: 'Low stock',
    viewDetails: 'View details',
    cashOnDelivery: 'Cash on delivery',
    warranty: 'Official warranty',
    fastDelivery: 'Fast delivery',
    securePayment: 'Order confirmation',
    orderSummary: 'Order summary',
    contactInfo: 'Contact information',
    deliveryAddress: 'Delivery address',
    paymentMethod: 'Payment method',
    placeOrder: 'Place order',
    codRecommended: 'Recommended',
    codText: 'Pay cash when your order arrives. We call first to confirm.',
    continueShopping: 'Continue shopping',
    footerText:
      'IM ZONE supplies home appliances and electronics across Egypt with clear prices, cash on delivery, and warranty-backed products.',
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
    heroEyebrow: 'عروض أجهزة نهاية الأسبوع',
    heroTitle: 'أفضل عروض ماكينات القهوة والأجهزة المنزلية الصغيرة',
    heroSubtitle:
      'اشتري ماكينات قهوة ومطاحن وقلايات هوائية وغلايات ومستلزمات مطبخ بأسعار جنيه واضحة، مع الدفع عند الاستلام ودعم الضمان.',
    shopNow: 'تسوق الآن',
    viewOffers: 'شاهد العروض',
    shopByCategory: 'تسوق حسب القسم',
    categoriesSubtitle: 'التزم بالقسم المناسب بسرعة',
    bestSellers: 'الأكثر مبيعاً',
    bestSellersSubtitle: 'منتجات يعيد الزبائن طلبها',
    offersTitle: 'العروض والخصومات',
    offersSubtitle: 'صفقات مختارة بتوفير واضح بالجنيه',
    featuredProducts: 'منتجات مختارة',
    featuredSubtitle: 'خيارات موثوقة للبيت المصري',
    newArrivals: 'وصل حديثاً',
    limitedOffers: 'عروض محدودة',
    recommended: 'موصى بك',
    quickCategories: 'أقسام سريعة',
    dealCoffee: 'عروض ماكينات القهوة',
    dealTv: 'التلفزيونات والشاشات',
    dealSmall: 'الأجهزة الصغيرة',
    dealCare: 'العناية الشخصية',
    whyChooseUs: 'لماذا تختار IM ZONE',
    addToCart: 'أضف إلى السلة',
    outOfStock: 'غير متوفر',
    inStock: 'متوفر',
    lowStock: 'كمية محدودة',
    viewDetails: 'عرض التفاصيل',
    cashOnDelivery: 'الدفع عند الاستلام',
    warranty: 'ضمان رسمي',
    fastDelivery: 'توصيل سريع',
    securePayment: 'تأكيد الطلب',
    orderSummary: 'ملخص الطلب',
    contactInfo: 'بيانات التواصل',
    deliveryAddress: 'عنوان التوصيل',
    paymentMethod: 'طريقة الدفع',
    placeOrder: 'تأكيد الطلب',
    codRecommended: 'موصى به',
    codText: 'ادفع نقداً عند وصول الطلب. نتصل للتأكيد أولاً.',
    continueShopping: 'متابعة التسوق',
    footerText:
      'IM ZONE يوفر أجهزة منزلية وإلكترونيات في مصر بأسعار واضحة، والدفع عند الاستلام، ومنتجات بضمان.',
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
