// VGR batch 2 (Egyptian retailer listings). See _vgr_lib.cjs for the evidence rule.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-001', 'clipper', {
  de: 'A VGR professional salon-style hair clipper with a DLC-coated ceramic blade, a motor adjustable from 7000 to 9000 RPM and an LED display. Retail listings give a 4600 mAh battery with about 300 minutes of runtime, and a pack that includes guide combs, a power adapter and a USB charging cable.',
  da: 'ماكينة قص شعر احترافية بمستوى الصالونات من في جي آر بشفرة سيراميك بطبقة DLC وموتور بتتظبط سرعته من 7000 لـ 9000 لفة وشاشة LED. المتاجر بتذكر بطارية 4600 مللي أمبير وحوالي 300 دقيقة تشغيل، والعبوة فيها مشاط مرشدة ومحول كهرباء وكابل شحن USB.',
  feats: [['DLC-coated ceramic blade', 'شفرة سيراميك بطبقة DLC'], ['7000–9000 RPM motor', 'موتور 7000–9000 لفة'], ['LED display', 'شاشة LED'], ['About 300 min runtime', 'حوالي 300 دقيقة تشغيل']],
  specs: [['Battery', 'البطارية', '4600 mAh', '4600 مللي أمبير'], ['Motor speed', 'سرعة الموتور', '7000–9000 RPM', '7000–9000 لفة/دقيقة'], ['Run time', 'مدة التشغيل', 'About 300 min', 'حوالي 300 دقيقة'], ['Blade', 'الشفرة', 'DLC-coated ceramic', 'سيراميك بطبقة DLC']],
  refs: [AM + 'VGR-V-001-Professional-High-Power-Diamond-Coated/dp/B0D3F98J2T', 'https://btech.com/en/p/a6c979f7-e8c1-4dc1-9332-c2e8ef2a123a', 'https://2b.com.eg/en/vgr-v-001-professional-hair-trimmer-9000-rpm-rechargeable-led-display.html'], note: 'Sold in many colours and as "V-001 PRO"; warranty differs by seller; comb count (10) from Amazon.eg only. Also won a Red Dot award (VGR-001).' });

v(R, 'V-003', 'clipper', {
  de: 'A VGR professional hair clipper with a metal housing, ceramic and powder-metallurgy blades and a 9000 RPM motor with turbo mode. Retail listings give a 2500 mAh lithium battery for up to 250 minutes of use, an LED digital display, an adjustable taper lever and six guide combs (1.5 to 12 mm). It can be used cordless or corded.',
  da: 'ماكينة قص شعر احترافية من في جي آر بجسم معدن وشفرات سيراميك ومعدن مسحوق وموتور 9000 لفة بوضع تيربو. المتاجر بتذكر بطارية ليثيوم 2500 مللي أمبير لحد 250 دقيقة استخدام وشاشة رقمية LED وذراع تدرج قابل للضبط وستة مشاط مرشدة (من 1.5 لـ 12 مم). بتشتغل لاسلكي أو بسلك.',
  feats: [['Metal housing', 'جسم معدن'], ['9000 RPM with turbo', '9000 لفة مع تيربو'], ['2500 mAh, up to 250 min', 'بطارية 2500 مللي أمبير وحتى 250 دقيقة'], ['6 guide combs', '6 مشاط مرشدة'], ['Cordless or corded', 'لاسلكي أو بسلك']],
  specs: [['Battery', 'البطارية', '2500 mAh lithium', '2500 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to 250 min', 'حتى 250 دقيقة'], ['Motor speed', 'سرعة الموتور', 'Up to 9000 RPM', 'حتى 9000 لفة/دقيقة'], ['Guide combs', 'المشاط المرشدة', '1.5, 3, 4.5, 6, 9, 12 mm', '1.5 و3 و4.5 و6 و9 و12 مم'], ['Blades', 'الشفرات', 'Ceramic and powder metallurgy', 'سيراميك ومعدن مسحوق']],
  refs: [AM + 'V-003-Professional-Clipper-Metallurgic-Warranty/dp/B0D37WKNG1', 'https://btech.com/en/vgr-hair-clipper-dry-black-gold-v-003.html', 'https://www.noon.com/egypt-en/vgr-men-s-hair-trimmer-model-v-003-professional-rechargeable-electric-shaver-with-stainless-steel-blades-powerful-motor-corded-and-cordless-use-perfect-for-beard-and-hair-grooming/N70259075V/p/'], note: 'Some listings under V-003 describe different (foil-head / LCD) products; the main metal clipper version is described. Colours vary (green, black/gold).' });

v(R, 'V-005', 'clipper', {
  de: 'A VGR premium hair clipper with a metal housing, powder-metallurgy blades, a 5500–7000 RPM motor and an LED display showing charge and speed. Retail listings give a 2600 mAh lithium battery with about 250 minutes of runtime, USB charging, four taper-lever settings and eight guide combs.',
  da: 'ماكينة قص شعر مميزة من في جي آر بجسم معدن وشفرات معدن مسحوق وموتور 5500–7000 لفة وشاشة LED بتعرض الشحن والسرعة. المتاجر بتذكر بطارية ليثيوم 2600 مللي أمبير وحوالي 250 دقيقة تشغيل وشحن USB وأربع درجات لذراع التدرج وثمانية مشاط مرشدة.',
  feats: [['Metal housing', 'جسم معدن'], ['Powder-metallurgy blade', 'شفرة معدن مسحوق'], ['LED display', 'شاشة LED'], ['2600 mAh, about 250 min', 'بطارية 2600 مللي أمبير وحوالي 250 دقيقة'], ['8 guide combs', '8 مشاط مرشدة']],
  specs: [['Battery', 'البطارية', '2600 mAh lithium', '2600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 250 min', 'حوالي 250 دقيقة'], ['Motor speed', 'سرعة الموتور', '5500–7000 RPM', '5500–7000 لفة/دقيقة'], ['Guide combs', 'المشاط المرشدة', '8', '8'], ['Charging', 'الشحن', 'USB', 'USB']],
  refs: [AM + 'VGR-metallurgic-5500-7000-adjustable-V-005/dp/B0CPM429DG', 'https://www.noon.com/egypt-en/v-005-premium-metal-housing-hair-clipper-led-display-powder-metallurgic-blade-5500-7000-rpm-4-speed-motor-auto-testing-button-usb-charging-4-adjustable-taper-lever-8-guide-combs-runtime-250-min-v-005/N70101298V/p/', 'https://www.jumia.com.eg/vgr-vgr-v-005-professional-hair-clipper-rechargeable-2600mah-5500-7000-rpm-precision-blades-8-combs-usb-charging-131934393.html'], note: 'A separate "V-005 electric shaver" listing exists on Jumia/Noon KSA; the clipper version (3 sources) is described.' });

v(R, 'V-377', 'shaver', {
  de: 'A VGR professional double-foil electric shaver for men with a full metal body, a high-speed motor with 21 adjustable speed levels (7000–9000 RPM) and an LED display showing real-time speed and remaining time. Retail listings describe it as rechargeable and for wet or dry use.',
  da: 'ماكينة حلاقة كهربائية احترافية بشبكتين (دبل فويل) من في جي آر بجسم معدن بالكامل وموتور سريع بـ 21 مستوى سرعة (7000–9000 لفة) وشاشة LED بتعرض السرعة والوقت المتبقي. المتاجر بتوصفها قابلة للشحن وتنفع للاستخدام الجاف أو المبلل.',
  feats: [['Double foil shaver', 'شيفر بشبكتين'], ['21 speed levels (7000–9000 RPM)', '21 مستوى سرعة (7000–9000 لفة)'], ['Metal body', 'جسم معدن'], ['LED display', 'شاشة LED']],
  specs: [['Motor speed', 'سرعة الموتور', '7000–9000 RPM, 21 levels', '7000–9000 لفة/دقيقة، 21 مستوى'], ['Body', 'الجسم', 'Metal', 'معدن'], ['Use', 'الاستخدام', 'Rechargeable, wet/dry (per Amazon.eg)', 'قابل للشحن، جاف/مبلل (حسب أمازون)']],
  refs: [AM + 'VGR-V-377-Professional-Rechargeable-High-Speed/dp/B0GXPZD8N7', AM + 'Professional-Double-Electric-Rechargeable-V-377/dp/B0FHFTYH1T', 'https://www.noon.com/egypt-en/v-377-professional-shaver-for-men-black/N70157171V/p/'], note: 'Battery size (1400 mAh) and runtime (100 vs 140 min) differ between listings, so not stated. Jumia calls it a "smoothing shaver". Also sold in a combo with V-977.' });

v(R, 'V-285', 'clipper', {
  de: 'A VGR "Fresh Fade" cordless hair clipper with self-sharpening stainless steel blades, a 9000 RPM motor and an LED display. Retail listings give a 2000 mAh battery with about 150 minutes of runtime and six magnetic guide combs from 1.5 to 13 mm. It weighs about 286 g.',
  da: 'ماكينة قص شعر لاسلكية "فريش فيد" من في جي آر بشفرات ستانلس ستيل ذاتية الشحذ وموتور 9000 لفة وشاشة LED. المتاجر بتذكر بطارية 2000 مللي أمبير وحوالي 150 دقيقة تشغيل وستة مشاط مغناطيسية من 1.5 لـ 13 مم، ووزنها حوالي 286 جم.',
  feats: [['Self-sharpening stainless steel blades', 'شفرات ستانلس ستيل ذاتية الشحذ'], ['9000 RPM', '9000 لفة'], ['6 magnetic guide combs', '6 مشاط مغناطيسية'], ['LED display', 'شاشة LED']],
  specs: [['Battery', 'البطارية', '2000 mAh lithium', '2000 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 150 min', 'حوالي 150 دقيقة'], ['Guide combs', 'المشاط المرشدة', '6 (1.5–13 mm)', '6 (1.5–13 مم)'], ['Weight', 'الوزن', 'About 286 g', 'حوالي 286 جم']],
  refs: [AM + 'VGR-Clippers-Professional-Lightweight-Versatile/dp/B0F2MS12WR', 'https://www.jumia.com.eg/vgr-vgr-professional-cordless-hair-trimmer-v-285-132354695.html'], note: 'Cutting-range wording differs (0.8–2 mm vs five settings); colours vary. Source sheet code V-285.' });

v(R, 'V-344', 'shaver', {
  de: 'A compact VGR mini electric shaver with removable magnetic dual rotary heads, an IPX6 waterproof body and USB charging. Retail listings give a 400 mAh battery that charges in about 1 hour for up to 60 minutes of shaving, with a cleaning brush, protective cap and travel case included.',
  da: 'ماكينة حلاقة كهربائية ميني صغيرة من في جي آر برأسين دوارين مغناطيسيين قابلين للفك وجسم مقاوم للماء IPX6 وشحن USB. المتاجر بتذكر بطارية 400 مللي أمبير بتتشحن في حوالي ساعة وبتشتغل حتى 60 دقيقة حلاقة، ومعاها فرشة تنظيف وغطاء حماية وشنطة سفر.',
  feats: [['Magnetic dual rotary heads', 'رأسين دوارين مغناطيسيين'], ['IPX6 waterproof', 'مقاوم للماء IPX6'], ['USB charging', 'شحن USB'], ['Compact travel size', 'حجم صغير للسفر']],
  specs: [['Battery', 'البطارية', '400 mAh', '400 مللي أمبير'], ['Charging time', 'مدة الشحن', 'About 1 hour (USB)', 'حوالي ساعة (USB)'], ['Run time', 'مدة التشغيل', 'Up to 60 min', 'حتى 60 دقيقة'], ['Motor speed', 'سرعة الموتور', '8000 RPM', '8000 لفة/دقيقة'], ['Water resistance', 'مقاومة الماء', 'IPX6', 'IPX6'], ['Included', 'المرفقات', 'Cleaning brush, protective cap, travel case, USB cable', 'فرشة تنظيف، غطاء حماية، شنطة سفر، كابل USB']],
  refs: [AM + 'VGR-Electric-Magnetic-Rotation-Waterproof/dp/B0FM3NWS53'], note: 'Evidence is two Amazon.eg listings of the same product (green); colour not stated.' });

v(R, 'V-175', 'multi', {
  de: 'A VGR cordless/corded grooming kit sold as a 5-in-1 set with five guide combs. Retail listings give a 600 mAh Li-ion battery that runs for about 150 minutes after a 2-hour charge.',
  da: 'طقم تهذيب من في جي آر بيشتغل لاسلكي أو بسلك ويتباع كطقم 5 في 1 ومعاه خمس مشاط مرشدة. المتاجر بتذكر بطارية ليثيوم 600 مللي أمبير بتشتغل حوالي 150 دقيقة بعد شحن ساعتين.',
  feats: [['5-in-1 grooming kit', 'طقم تهذيب 5 في 1'], ['5 guide combs', '5 مشاط مرشدة'], ['About 150 min runtime', 'حوالي 150 دقيقة تشغيل'], ['Cordless or corded', 'لاسلكي أو بسلك']],
  specs: [['Battery', 'البطارية', '600 mAh Li-ion', '600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 150 min', 'حوالي 150 دقيقة'], ['Charging time', 'مدة الشحن', 'About 2 hours', 'حوالي ساعتين'], ['Guide combs', 'المشاط المرشدة', '5', '5']],
  refs: ['https://2b.com.eg/en/vgr-v-175-professional-5-in-1-rechargeable-grooming-kit-black.html', AM + 'Professional-Cordless-Grooming-Runtime-Standard/dp/B08NDLPVXG'], note: 'A separate "5-in-1 dry shave electric shaving machine" and an LCD-display trimmer also use the V-175 code; the 2B/Amazon.eg grooming kit is described.' });

module.exports = R;
