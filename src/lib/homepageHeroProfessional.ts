/**
 * Brand-default homepage hero slides (navy / ivory / wood). Imagery comes from catalog pool in HeroBanner.
 * CMS carousel is optional; when passed from HomePageClient these replace stale CMS copy.
 */
export type ProfessionalHeroSlide = {
  id: string;
  title: string;
  subtitle: string;
  desktopImage: string;
  mobileImage: string;
  buttonLabel: string;
  buttonUrl: string;
  badge: string;
  isActive: boolean;
  /** Overrides middle CTA (default: coffee machines) */
  midLink?: { href: string; labelEn: string; labelAr: string };
};

export function buildProfessionalHeroSlides(ar: boolean): ProfessionalHeroSlide[] {
  return [
    {
      id: 'pro-hero-main',
      title: ar ? 'مستلزمات المنزل بثقة واختيار واضح' : 'Home essentials, chosen with confidence',
      subtitle: ar
        ? 'ماكينات قهوة، أجهزة منزلية، منتجات عناية، وقطع غيار — أسعار بالجنيه مع دعم قبل الشراء.'
        : 'Coffee machines, appliances, care products, and spare parts — clear EGP pricing with support before you buy.',
      desktopImage: '',
      mobileImage: '',
      buttonLabel: ar ? 'تسوق المنتجات' : 'Shop products',
      buttonUrl: '/products',
      badge: ar ? 'IM ZONE' : 'IM ZONE',
      isActive: true,
      midLink: {
        href: '/products?category=coffee-machines',
        labelEn: 'Browse coffee machines',
        labelAr: 'تصفّح ماكينات القهوة',
      },
    },
    {
      id: 'pro-hero-appliances',
      title: ar ? 'أجهزة منزلية للاستخدام اليومي' : 'Small appliances for everyday home use',
      subtitle: ar
        ? 'تنظيف، كيّ، تحضير، وأدوات مطبخ عملية — اختر حسب احتياجك وتواصل معنا عند الحاجة.'
        : 'Cleaning, ironing, food prep, and practical kitchen tools — pick what fits, and reach out when you need guidance.',
      desktopImage: '',
      mobileImage: '',
      buttonLabel: ar ? 'تصفّح الأجهزة الصغيرة' : 'Browse small appliances',
      buttonUrl: '/products?category=small-appliances',
      badge: ar ? 'أجهزة منزلية' : 'Home appliances',
      isActive: true,
      midLink: {
        href: '/products?category=kitchen-appliances',
        labelEn: 'Kitchen appliances',
        labelAr: 'أجهزة المطبخ',
      },
    },
    {
      id: 'pro-hero-spare-parts',
      title: ar ? 'قطع غيار ودعم قبل الشراء' : 'Spare parts & support before you buy',
      subtitle: ar
        ? 'راجع التوافق مع موديل جهازك — راسلنا بصورة واضحة إذا كنت غير متأكد قبل الطلب.'
        : 'Check compatibility for your model — send a clear photo to support if you are unsure before ordering.',
      desktopImage: '',
      mobileImage: '',
      buttonLabel: ar ? 'تصفّح قطع الغيار' : 'Browse spare parts',
      buttonUrl: '/products?category=spare-parts',
      badge: ar ? 'قطع الغيار' : 'Spare parts',
      isActive: true,
      midLink: {
        href: '/products?q=spare%20parts',
        labelEn: 'Search spare parts',
        labelAr: 'بحث قطع الغيار',
      },
    },
  ];
}
