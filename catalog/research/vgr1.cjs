// VGR batch 1 (Egyptian retailer listings). See _vgr_lib.cjs for the evidence rule.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-210', 'multi', {
  de: 'A rechargeable VGR 3-in-1 grooming device that combines a shaver, a hair trimmer and a nose trimmer. Retail listings give about 60 minutes of use after an 8-hour charge, and the pack includes a guide comb, lubricating oil, a cleaning brush and a charging cable.',
  da: 'جهاز تهذيب 3 في 1 قابل لإعادة الشحن من في جي آر بيجمع بين شيفر وتريمر شعر وتريمر للمناخير. المتاجر بتذكر حوالي 60 دقيقة استخدام بعد شحن 8 ساعات، والعبوة فيها مشط مرشد وزيت تشحيم وفرشة تنظيف وكابل شحن.',
  feats: [['3-in-1: shaver, hair trimmer, nose trimmer', '3 في 1: شيفر وتريمر شعر وتريمر مناخير'], ['Rechargeable', 'قابل للشحن'], ['About 60 min per charge', 'حوالي 60 دقيقة في الشحنة']],
  specs: [['Charging time', 'مدة الشحن', '8 hours', '8 ساعات'], ['Run time', 'مدة التشغيل', 'About 60 min', 'حوالي 60 دقيقة'], ['Included', 'المرفقات', 'Guide comb, oil, cleaning brush, charging cable', 'مشط مرشد، زيت، فرشة تنظيف، كابل شحن']],
  refs: [AM + 'VGR-V-210-Function-Trimmer-Rechargeable/dp/B0B2DN99CQ', 'https://www.noon.com/egypt-en/v-210-multi-function-trimmer-and-shaver-multicolor/N53345065A/p/', 'https://2b.com.eg/en/vgr-multi-function-hair-clipper-and-styler-rechargeable-multi-color-v-210.html'], note: 'Colour varies (multicolour listing).' });

v(R, 'V-290', 'clipper', {
  de: 'A rechargeable VGR hair clipper with an LED display and a precision T-blade, charged over USB. Retail listings give a 600 mAh Li-ion battery with about 120 minutes of runtime, and the kit includes guide combs, a cleaning brush, oil and a charging cable.',
  da: 'ماكينة قص شعر قابلة للشحن من في جي آر بشاشة LED وشفرة T دقيقة وتتشحن بـ USB. المتاجر بتذكر بطارية ليثيوم 600 مللي أمبير بتشتغل حوالي 120 دقيقة، والطقم فيه مشاط مرشدة وفرشة تنظيف وزيت وكابل شحن.',
  feats: [['LED display', 'شاشة LED'], ['T-blade', 'شفرة T'], ['USB charging', 'شحن USB'], ['About 120 min runtime', 'حوالي 120 دقيقة تشغيل']],
  specs: [['Battery', 'البطارية', '600 mAh Li-ion', '600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 120 min', 'حوالي 120 دقيقة'], ['Guide combs', 'المشاط المرشدة', '1, 2 and 3 mm', '1 و2 و3 مم'], ['Charging', 'الشحن', 'USB', 'USB']],
  color: ['Gold', 'ذهبي'],
  refs: [AM + 'VGR-V-290-Professional-Clipper-Display/dp/B09C4Q61CS', 'https://www.noon.com/egypt-en/v-290-professional-electric-rechargeable-led-display-best-hair-trimmer-gold-silver/N52270877A/p/', 'https://btech.com/en/p/vgr-rechargeable-hair-clipper-gold-v-290-with-gift-bag-vg081hb0m1hranafamz-40013543'], note: 'Some listings sell a zero-blade trimmer or "shaver" under the same code; comb count (3 vs 4) varies.' });

v(R, 'V-212', 'clipper', {
  de: 'A rechargeable VGR men\'s hair clipper with stainless steel blades and USB charging. Retail listings mention three guide combs (1, 2 and 3 mm) and about 80 minutes of cordless use after an 8-hour charge.',
  da: 'ماكينة قص شعر رجالي قابلة للشحن من في جي آر بشفرات ستانلس ستيل وشحن USB. المتاجر بتذكر ثلاث مشاط مرشدة (1 و2 و3 مم) وحوالي 80 دقيقة استخدام لاسلكي بعد شحن 8 ساعات.',
  feats: [['Stainless steel blades', 'شفرات ستانلس ستيل'], ['USB charging', 'شحن USB'], ['3 guide combs', '3 مشاط مرشدة']],
  specs: [['Guide combs', 'المشاط المرشدة', '1, 2 and 3 mm', '1 و2 و3 مم'], ['Run time', 'مدة التشغيل', 'About 60–80 min', 'حوالي 60–80 دقيقة'], ['Charging time', 'مدة الشحن', 'About 8 hours', 'حوالي 8 ساعات']],
  refs: [AM + 'VGR-V-212-Professional-Clipper-Rechargeable/dp/B0B2DN85RB', 'https://2b.com.eg/en/vgr-professional-hair-clipper-rechargeable-for-men-v-212.html', 'https://btech.com/en/p/vgr-professional-rechargeable-hair-trimmer-with-attachments-dry-blue-silver-v-212'], note: 'Run time varies 60-80 min across listings.' });

v(R, 'V-995', 'trimmer', {
  de: 'A VGR hair and beard trimmer that works cordless or corded, with a zero-gap T-blade, a 7000 RPM motor and a 2000 mAh battery charged over USB-C. Retail listings give up to about 300 minutes of use after a 3-hour charge and four guide combs (1.5, 3, 4.5 and 6 mm).',
  da: 'ماكينة تريمر شعر ودقن من في جي آر بتشتغل لاسلكي أو بسلك، بشفرة T من غير فجوة وموتور 7000 لفة في الدقيقة وبطارية 2000 مللي أمبير بتتشحن بـ USB-C. المتاجر بتذكر حتى حوالي 300 دقيقة استخدام بعد شحن 3 ساعات وأربع مشاط مرشدة (1.5 و3 و4.5 و6 مم).',
  feats: [['Zero-gap T-blade', 'شفرة T بدون فجوة'], ['7000 RPM motor', 'موتور 7000 لفة'], ['2000 mAh battery, USB-C', 'بطارية 2000 مللي أمبير وUSB-C'], ['Cordless or corded', 'لاسلكي أو بسلك']],
  specs: [['Battery', 'البطارية', '2000 mAh Li-ion', '2000 مللي أمبير ليثيوم'], ['Motor speed', 'سرعة الموتور', '7000 RPM', '7000 لفة/دقيقة'], ['Run time', 'مدة التشغيل', 'Up to about 300 min', 'حتى حوالي 300 دقيقة'], ['Charging time', 'مدة الشحن', 'About 3 hours (USB-C)', 'حوالي 3 ساعات (USB-C)'], ['Guide combs', 'المشاط المرشدة', '1.5, 3, 4.5, 6 mm', '1.5 و3 و4.5 و6 مم']],
  refs: [AM + '%D9%81%D9%8A-%D8%AC%D9%8A-%D8%A7%D8%B1-%D8%A7%D8%AD%D8%AA%D8%B1%D8%A7%D9%81%D9%8A%D8%A9-V-995/dp/B0G9TWF4XW', 'https://www.noon.com/egypt-en/vgr-v-995-hair-clipper-with-4-trimmer-combs-works-up-to-300-minutes-or-5-hours-continuously-with-a-power-of-2000-mah/ZD1C56568C6A6F9EF19B2Z/p/'], note: 'Colour varies (black/gold) between listings.' });

v(R, 'V-971', 'clipper', {
  de: 'A VGR hair clipper kit with a digital display that shows operating and charging status. Retail listings give a 600 mAh Li-ion battery, about 120 minutes of use after a 1.5-hour USB charge, stainless steel blades and three guide combs (1, 2 and 3 mm), with a cap, oil, cleaning brush and manual included.',
  da: 'طقم ماكينة قص شعر من في جي آر بشاشة رقمية بتعرض حالة التشغيل والشحن. المتاجر بتذكر بطارية ليثيوم 600 مللي أمبير وحوالي 120 دقيقة استخدام بعد شحن USB ساعة ونص، وشفرات ستانلس ستيل وثلاث مشاط مرشدة (1 و2 و3 مم)، ومعاه غطاء وزيت وفرشة تنظيف ودليل استخدام.',
  feats: [['Digital display', 'شاشة رقمية'], ['600 mAh battery, about 120 min', 'بطارية 600 مللي أمبير وحوالي 120 دقيقة'], ['Stainless steel blades', 'شفرات ستانلس ستيل'], ['3 guide combs', '3 مشاط مرشدة']],
  specs: [['Battery', 'البطارية', '600 mAh Li-ion', '600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 120 min', 'حوالي 120 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours (USB)', 'حوالي ساعة ونص (USB)'], ['Guide combs', 'المشاط المرشدة', '1, 2, 3 mm', '1 و2 و3 مم'], ['Included', 'المرفقات', 'USB cable, combs, blade cap, oil, brush, manual', 'كابل USB، مشاط، غطاء شفرة، زيت، فرشة، دليل']],
  refs: [AM + 'VGR-Professional-Clipper-Digital-Rechargeable/dp/B0BWV2Q915', 'https://www.noon.com/egypt-en/v-971-professional-rechargeable-hair-trimmer-multicolour/N53409773A/p/', 'https://www.jumia.com.eg/vgr-vgr-v-971-professional-hair-clipper-kit-with-digital-display-114684287.html'], note: 'Warranty claims conflict (12 months vs none); not stated. Some pages call it an electric shaver.' });

v(R, 'V-360', 'shaver', {
  de: 'A VGR 2-in-1 dual-sided shaver and trimmer with an adjustable comb for lengths from 0.5 to 9 mm, a waterproof body (rated IPX5/IPX6 in different listings) and an LED battery display. It runs on a 500 mAh lithium battery with USB charging; listings give about 60–90 minutes of use after roughly 1.5 hours of charging.',
  da: 'ماكينة 2 في 1 من في جي آر (شيفر وتريمر بوجهين) بمشط قابل للضبط من 0.5 لـ 9 مم وجسم مقاوم للماء (IPX5 أو IPX6 حسب المتجر) وشاشة LED للبطارية. بتشتغل ببطارية ليثيوم 500 مللي أمبير وشحن USB، والمتاجر بتذكر 60–90 دقيقة استخدام بعد حوالي ساعة ونص شحن.',
  feats: [['Dual-sided shaver and trimmer', 'شيفر وتريمر بوجهين'], ['Adjustable comb 0.5–9 mm', 'مشط قابل للضبط 0.5–9 مم'], ['Waterproof (IPX5/IPX6)', 'مقاوم للماء (IPX5/IPX6)'], ['LED battery display', 'شاشة LED للبطارية']],
  specs: [['Battery', 'البطارية', '500 mAh Li-ion, USB charging', '500 مللي أمبير ليثيوم، شحن USB'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Run time', 'مدة التشغيل', 'About 60–90 min', 'حوالي 60–90 دقيقة'], ['Comb range', 'مدى المشط', '0.5–9 mm', '0.5–9 مم']],
  refs: [AM + 'VGR-V-360-Cordless-Adjustable-Waterproof/dp/B0DFYZN9V3', 'https://btech.com/en/p/vgr-rechargeable-trimmer-dry-black-v-360', 'https://www.noon.com/egypt-en/vgr-v-360-professional-hair-trimmer-multicolour/N70081088V/p/'], note: 'IPX rating (5 vs 6) and runtime (60 vs 90 min) differ between listings; shown as ranges.' });

v(R, 'V-361', 'shaver', {
  de: 'A VGR 2-in-1 shaver and trimmer ("Super Trim") with an adjustable trimmer comb from 0.1 to 9 mm, an IPX6 waterproof body and an LED battery display. It uses a 500 mAh battery that charges in about 1.5 hours over USB for roughly 60 minutes of use.',
  da: 'ماكينة 2 في 1 من في جي آر (سوبر تريم) شيفر وتريمر بمشط قابل للضبط من 0.1 لـ 9 مم وجسم مقاوم للماء IPX6 وشاشة LED للبطارية. بتستخدم بطارية 500 مللي أمبير بتتشحن في حوالي ساعة ونص بـ USB وبتشتغل حوالي 60 دقيقة.',
  feats: [['2-in-1 shaver and trimmer', 'شيفر وتريمر 2 في 1'], ['Adjustable comb 0.1–9 mm', 'مشط قابل للضبط 0.1–9 مم'], ['IPX6 waterproof', 'مقاوم للماء IPX6'], ['LED battery display', 'شاشة LED للبطارية']],
  specs: [['Battery', 'البطارية', '500 mAh, USB charging', '500 مللي أمبير، شحن USB'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Run time', 'مدة التشغيل', 'About 60 min', 'حوالي 60 دقيقة'], ['Water resistance', 'مقاومة الماء', 'IPX6', 'IPX6'], ['Comb range', 'مدى المشط', '0.1–9 mm', '0.1–9 مم']],
  refs: [AM + 'VGR-Trimmer-V-361-Charging-Waterproof/dp/B0GXL7DGW2', 'https://www.noon.com/saudi-en/vgr-professional-hair-trimmer-v-361/N70287046V/p/', 'https://2b.com.eg/en/vgr-v361-rechargeable-2-in-1-shaving-and-trimming-wet-dry-hair-shaver-ipx6-500-mah-black-green.html'], note: 'Looks similar to V-360 but is a separate model code in the client sheet (source row lists V-360 and V-361 separately).' });

v(R, 'V-071', 'trimmer', { sku: 'VGR-V71',
  de: 'A rechargeable VGR hair trimmer for dry use with stainless steel blades, three guide combs and USB charging. Retail listings give a 600 mAh lithium battery with up to about 120 minutes of use after a 1.5-hour charge.',
  da: 'ماكينة تريمر شعر قابلة للشحن من في جي آر للاستخدام الجاف بشفرات ستانلس ستيل وثلاث مشاط مرشدة وشحن USB. المتاجر بتذكر بطارية ليثيوم 600 مللي أمبير وحتى حوالي 120 دقيقة استخدام بعد شحن ساعة ونص.',
  feats: [['Stainless steel blades', 'شفرات ستانلس ستيل'], ['3 guide combs', '3 مشاط مرشدة'], ['USB charging', 'شحن USB'], ['Dry use', 'للاستخدام الجاف']],
  specs: [['Battery', 'البطارية', '600 mAh lithium', '600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to about 120 min', 'حتى حوالي 120 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Use', 'الاستخدام', 'Dry', 'جاف']],
  refs: [AM + 'VGR-V-071-Professional-Stainless-Charging/dp/B098W1NCL6', 'https://btech.com/en/p/vgr-rechargeable-hair-clipper-silver-v-071-with-gift-bag-vg081hb0bag3mnafamz-37345853', 'https://www.noon.com/egypt-en/v-071-electric-shave-machine-for-men-silver/N45016388A/p/'], note: 'Several V-071 variants (clipper, zero-blade trimmer, "shave machine") share the code; confirm the supplied version. Source sheet code is "V-71".' });

v(R, 'V-996', 'trimmer', {
  de: 'A VGR cordless/corded T-shaped trimmer with ceramic and titanium-coated blades, a 7000 RPM turbo motor and a 2000 mAh battery. Retail listings give up to about 300 minutes of use after a 3-hour charge, an LED battery display and four guide combs (1.5, 3, 4.5 and 6 mm).',
  da: 'ماكينة تريمر على شكل T من في جي آر بتشتغل لاسلكي أو بسلك بشفرات سيراميك وتيتانيوم وموتور تيربو 7000 لفة وبطارية 2000 مللي أمبير. المتاجر بتذكر حتى حوالي 300 دقيقة استخدام بعد شحن 3 ساعات وشاشة LED للبطارية وأربع مشاط مرشدة (1.5 و3 و4.5 و6 مم).',
  feats: [['Ceramic + titanium-coated blades', 'شفرات سيراميك وتيتانيوم'], ['7000 RPM turbo motor', 'موتور تيربو 7000 لفة'], ['2000 mAh, up to about 300 min', 'بطارية 2000 مللي أمبير حتى حوالي 300 دقيقة'], ['LED battery display', 'شاشة LED للبطارية']],
  specs: [['Battery', 'البطارية', '2000 mAh lithium', '2000 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to about 300 min', 'حتى حوالي 300 دقيقة'], ['Charging time', 'مدة الشحن', 'About 3 hours', 'حوالي 3 ساعات'], ['Guide combs', 'المشاط المرشدة', '1.5, 3, 4.5, 6 mm', '1.5 و3 و4.5 و6 مم']],
  refs: [AM + '%D9%81%D9%8A-%D8%AC%D9%8A-%D8%A7%D8%B1-%D8%A7%D9%84%D8%A7%D8%AD%D8%AA%D8%B1%D8%A7%D9%81%D9%8A%D8%A9-%D8%A8%D8%A7%D9%84%D8%AA%D9%8A%D8%AA%D8%A7%D9%86%D9%8A%D9%88%D9%85/dp/B0G4L5QM6R', 'https://www.noon.com/egypt-en/vgr-t-shaped-hair-clipper-v-996-with-led-display-and-4-attachments/N70265163V/p/', 'https://www.jumia.com.eg/vgr-professional-rechargeable-hair-trimmer-v-996-133822759.html'], note: 'Colours vary (gold/black/blue).' });

v(R, 'V-987', 'trimmer', {
  de: 'A VGR hair trimmer with a digital display, a 7000 RPM turbo motor, ceramic and stainless steel blades and a 2000 mAh battery. Retail listings include three guide combs and quote a long runtime (up to about 400 minutes), charged over USB.',
  da: 'ماكينة تريمر شعر من في جي آر بشاشة رقمية وموتور تيربو 7000 لفة وشفرات سيراميك وستانلس ستيل وبطارية 2000 مللي أمبير. المتاجر بتذكر ثلاث مشاط مرشدة ومدة تشغيل طويلة (حتى حوالي 400 دقيقة) وشحن USB.',
  feats: [['Digital display', 'شاشة رقمية'], ['7000 RPM turbo', 'تيربو 7000 لفة'], ['Ceramic + stainless steel blades', 'شفرات سيراميك وستانلس ستيل'], ['2000 mAh battery', 'بطارية 2000 مللي أمبير']],
  specs: [['Battery', 'البطارية', '2000 mAh', '2000 مللي أمبير'], ['Motor speed', 'سرعة الموتور', '7000 RPM (turbo)', '7000 لفة/دقيقة (تيربو)'], ['Guide combs', 'المشاط المرشدة', '3', '3'], ['Charging', 'الشحن', 'USB', 'USB']],
  refs: [AM + 'VGR-V-987-Professional-function-Stainless/dp/B0DCW9YXBH', 'https://www.noon.com/egypt-en/v-987-professional-hair-trimmer-red-edition-with-digital-display-powerful-performance-red/N70210481V/p/'], note: 'Jumia pages call it an "electric shaver" with generic copy while Noon/Amazon.eg describe a trimmer; trimmer used. Runtime claim (up to 400 min) not stated.' });

v(R, 'V-964', 'trimmer', {
  de: 'A VGR hair and beard trimmer with stainless steel blades, a 7000 RPM turbo motor, USB charging and three guide combs (1, 2 and 3 mm). It can be used cordless or corded and has an LED display.',
  da: 'ماكينة تريمر شعر ودقن من في جي آر بشفرات ستانلس ستيل وموتور تيربو 7000 لفة وشحن USB وثلاث مشاط مرشدة (1 و2 و3 مم). تشتغل لاسلكي أو بسلك وفيها شاشة LED.',
  feats: [['Stainless steel blades', 'شفرات ستانلس ستيل'], ['7000 RPM turbo motor', 'موتور تيربو 7000 لفة'], ['Cordless or corded', 'لاسلكي أو بسلك'], ['LED display', 'شاشة LED']],
  specs: [['Motor speed', 'سرعة الموتور', '7000 RPM (turbo)', '7000 لفة/دقيقة (تيربو)'], ['Guide combs', 'المشاط المرشدة', '1, 2, 3 mm', '1 و2 و3 مم'], ['Charging', 'الشحن', 'USB', 'USB']],
  refs: [AM + 'VGR-Professional-Trimmer-Stainless-Cordless/dp/B08BWW5MKQ', 'https://btech.com/en/p/vgr-professional-cordless-hair-clipper-dry-black-v-964', 'https://www.jumia.com.eg/vgr-v-964-hair-and-beard-trimmer-with-stainless-steel-blades-turbo-motor-7000-rpm-usb-charging-3-guide-combs-100-minutes-runtime-133944527.html'], note: 'Run time conflicts (90/100/200 min) so not stated; some pages count 4 combs.' });

v(R, 'V-197', 'clipper', {
  de: 'A VGR professional hair clipper that works cordless or corded, with ceramic and stainless steel blades, an LED indicator and a 2000 mAh battery. Retail listings give about 200 minutes of use after a 3-hour charge and a set of guide combs with cleaning brush, oil and USB cable.',
  da: 'ماكينة قص شعر احترافية من في جي آر بتشتغل لاسلكي أو بسلك بشفرات سيراميك وستانلس ستيل ومؤشر LED وبطارية 2000 مللي أمبير. المتاجر بتذكر حوالي 200 دقيقة استخدام بعد شحن 3 ساعات ومجموعة مشاط مرشدة مع فرشة تنظيف وزيت وكابل USB.',
  feats: [['Cordless or corded', 'لاسلكي أو بسلك'], ['Ceramic + stainless steel blades', 'شفرات سيراميك وستانلس ستيل'], ['2000 mAh, about 200 min', 'بطارية 2000 مللي أمبير وحوالي 200 دقيقة'], ['LED indicator', 'مؤشر LED']],
  specs: [['Battery', 'البطارية', '2000 mAh', '2000 مللي أمبير'], ['Run time', 'مدة التشغيل', 'About 200 min', 'حوالي 200 دقيقة'], ['Charging time', 'مدة الشحن', 'About 3 hours', 'حوالي 3 ساعات'], ['Charging', 'الشحن', 'USB', 'USB']],
  refs: [AM + 'VGR-Professional-Stainless-Indicator-Accessories/dp/B0FXXFLMG6', 'https://www.jumia.com.eg/vgr-vgr-professional-cordless-hair-trimmer-v-197-132354700.html'], note: 'Comb count (6 vs 10) differs by listing/bundle; not stated. Also sold in a set with V-995.' });

v(R, 'V-196', 'clipper', {
  de: 'A VGR professional hair clipper with a solid metal body, an adjustable taper lever, an LED battery display and a 2000 mAh lithium battery for about 200 minutes of cordless use, charged over USB.',
  da: 'ماكينة قص شعر احترافية من في جي آر بجسم معدن متين وذراع تدرج قابل للضبط وشاشة LED للبطارية وبطارية ليثيوم 2000 مللي أمبير لحوالي 200 دقيقة استخدام لاسلكي، وبتتشحن بـ USB.',
  feats: [['Metal body', 'جسم معدن'], ['Adjustable taper lever', 'ذراع تدرج قابل للضبط'], ['LED battery display', 'شاشة LED للبطارية'], ['2000 mAh, about 200 min', 'بطارية 2000 مللي أمبير وحوالي 200 دقيقة']],
  specs: [['Battery', 'البطارية', '2000 mAh lithium', '2000 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 200 min', 'حوالي 200 دقيقة'], ['Charging', 'الشحن', 'USB', 'USB']],
  refs: ['https://www.jumia.com.eg/vgr-vgr-v-196-professional-adjustable-hair-clipper-rechargeable-hair-clipper-led-hair-clipper-for-men.-133566611.html', 'https://www.noon.com/saudi-en/vgr-v-196-professional-hair-clipper-for-men-led-display-durable-metal-body-usb-charging-cordless-with-2000mah-battery-gold-black-gold/N70313349V/p/'], note: 'Amazon.eg sells it only in a V-196 + V-996 set. Comb count (6 vs 10) and runtime (200 vs 300 min) differ; not stated.' });

module.exports = R;
