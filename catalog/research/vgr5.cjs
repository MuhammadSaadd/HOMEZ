// VGR batch 5: V-634 kit and the V-7xx women's epilators (Egyptian retailer listings). See _vgr_lib.cjs.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-634', 'multi', {
  de: 'A VGR 4-in-1 men\'s grooming kit with four interchangeable heads (body, hair, nose and shaver), a built-in LED spotlight on the trimmer head, a digital display and a washable body. Retail listings give up to about 90 minutes of cordless use after roughly 1.5 hours of USB charging, stainless steel blades, and a charging stand, cleaning brush and oil in the box.',
  da: 'طقم تهذيب رجالي 4 في 1 من في جي آر بأربعة رؤوس قابلة للتبديل (جسم وشعر ومناخير وشيفر) وإضاءة LED مدمجة في رأس التريمر وشاشة رقمية وجسم قابل للغسيل. المتاجر بتذكر حتى حوالي 90 دقيقة استخدام لاسلكي بعد حوالي ساعة ونص شحن USB وشفرات ستانلس ستيل، وفي العبوة قاعدة شحن وفرشة تنظيف وزيت.',
  feats: [['4-in-1 kit with interchangeable heads', 'طقم 4 في 1 برؤوس قابلة للتبديل'], ['LED spotlight on the trimmer head', 'إضاءة LED في رأس التريمر'], ['Washable body', 'جسم قابل للغسيل'], ['About 90 min cordless', 'حوالي 90 دقيقة لاسلكي']],
  specs: [['Heads', 'الرؤوس', 'Body, hair, nose, shaver', 'جسم، شعر، مناخير، شيفر'], ['Run time', 'مدة التشغيل', 'Up to about 90 min', 'حتى حوالي 90 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours (USB)', 'حوالي ساعة ونص (USB)'], ['Blades', 'الشفرات', 'Stainless steel', 'ستانلس ستيل'], ['Included', 'المرفقات', 'Charging stand, USB cable, cleaning brush, oil, manual', 'قاعدة شحن، كابل USB، فرشة تنظيف، زيت، دليل']],
  refs: [AM + 'VGR-Rechargeable-Grooming-Waterproof-Interchangeable/dp/B0GWVTW4TF', 'https://www.jumia.com.eg/vgr-v-634-4-in-1-full-body-grooming-kit-rechargeable-mens-body-trimmer-shaver.-134203118.html', 'https://www.noon.com/egypt-en/the-vgr-v-634-is-a-high-performance-professional-4-in-1-grooming-kit-it-is-specifically-marketed-for-its-ipx7-waterproof-rating-shower-safe-and-a-unique-built-in-led-spotlight-on-the-trimmer-head-to-help-with-visibility-in-sensitive-or-low-light-area/N70368797V/p/'], note: 'Guide-comb count differs (3 vs 9) and water rating (IPX7 on Noon) is marketing copy, so neither is stated. Colours vary (green, grey, chrome silver).' });

v(R, 'V-706', 'epilator', {
  de: "A cordless women's epilator from VGR with 18 tweezers for legs, underarms, face and bikini area. Retail listings give a 700 mAh lithium battery with up to about 70 minutes of runtime after roughly 2 hours of charging, two speed settings and a cleaning brush.",
  da: 'ماكينة إزالة شعر نسائية لاسلكية من في جي آر بـ 18 ملقاط للرجلين وتحت الإبط والوجه والبكيني. المتاجر بتذكر بطارية ليثيوم 700 مللي أمبير وحتى حوالي 70 دقيقة تشغيل بعد شحن حوالي ساعتين وسرعتين وفرشة تنظيف.',
  feats: [['18 tweezers', '18 ملقاط'], ['Cordless', 'لاسلكية'], ['About 70 min runtime', 'حوالي 70 دقيقة تشغيل'], ['2 speed settings', 'سرعتين']],
  specs: [['Tweezers', 'الملاقط', '18', '18'], ['Battery', 'البطارية', '700 mAh lithium', '700 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to about 70 min', 'حتى حوالي 70 دقيقة'], ['Charging time', 'مدة الشحن', 'About 2 hours', 'حوالي ساعتين'], ['Included', 'المرفقات', 'Cleaning brush', 'فرشة تنظيف']],
  refs: [AM + 'V-706-Cordless-Professional-Epilator-Underarms/dp/B0CLH2C3FP', 'https://www.noon.com/egypt-en/v-706-professional-lady-epilator-multicolour/N70081081V/p/', 'https://www.jumia.com.eg/vgr-professional-lady-epilator-v-706-133928378.html'], note: 'Colours vary (white/green, pink, mint).' });

v(R, 'V-722', 'epilator', {
  de: "A VGR cordless 2-in-1 women's epilator and shaver for wet and dry use, with a washable epilation head and a separate shaving head. Retail listings mention a lithium-ion battery and a 32-tweezer system; runtime figures vary between sellers.",
  da: 'ماكينة 2 في 1 نسائية لاسلكية (إزالة شعر وشيفر) من في جي آر للاستخدام الجاف والمبلل، برأس إزالة شعر قابل للغسيل ورأس شيفر منفصل. المتاجر بتذكر بطارية ليثيوم أيون ونظام 32 ملقاط، ومدة التشغيل بتختلف من متجر للتاني.',
  feats: [['2-in-1 epilator and shaver', '2 في 1 إزالة شعر وشيفر'], ['Wet and dry use', 'جاف ومبلل'], ['Washable epilation head', 'رأس قابل للغسيل'], ['Cordless', 'لاسلكية']],
  specs: [['Type', 'النوع', 'Cordless 2-in-1 epilator and shaver', 'إزالة شعر وشيفر 2 في 1 لاسلكية'], ['Battery', 'البطارية', 'Lithium-ion', 'ليثيوم أيون'], ['Use', 'الاستخدام', 'Wet and dry', 'جاف ومبلل']],
  refs: ['https://btech.com/en/p/e7269e86-2fa9-4513-865d-403ac2e0284b', AM + 'VGR-V-722-Professional-Cordless-Epilator/dp/B0B4H9J27M', 'https://www.noon.com/egypt-en/v-722-professional-lady-epilator-multicolour/N70081083V/p/'], note: 'Runtime (35/50/20 min) and tweezer count (32) conflict or come from one listing; not stated. Colours vary.' });

v(R, 'V-762', 'epilator', {
  de: "A VGR rechargeable cordless 3-in-1 women's device with an epilator head, a shaver head and a callus remover head. Retail listings give an 800 mAh lithium battery with up to about 60 minutes of use after roughly 1.5 hours of USB-C charging, an LED display, a travel lock and a built-in light.",
  da: 'جهاز نسائي 3 في 1 لاسلكي قابل للشحن من في جي آر برأس إزالة شعر ورأس شيفر ورأس إزالة جلد ميت. المتاجر بتذكر بطارية ليثيوم 800 مللي أمبير وحتى حوالي 60 دقيقة استخدام بعد شحن USB-C حوالي ساعة ونص وشاشة LED وقفل للسفر وإضاءة مدمجة.',
  feats: [['3-in-1: epilator, shaver, callus remover', '3 في 1: إزالة شعر وشيفر وإزالة جلد ميت'], ['800 mAh, about 60 min', 'بطارية 800 مللي أمبير وحوالي 60 دقيقة'], ['LED display and built-in light', 'شاشة LED وإضاءة مدمجة'], ['USB-C charging', 'شحن USB-C']],
  specs: [['Heads', 'الرؤوس', 'Epilator, shaver, callus remover', 'إزالة شعر، شيفر، إزالة جلد ميت'], ['Battery', 'البطارية', '800 mAh lithium', '800 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to about 60 min', 'حتى حوالي 60 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours (USB-C)', 'حوالي ساعة ونص (USB-C)']],
  refs: [AM + 'VGR-V-762-Professional-Rechargeable-Waterproof/dp/B0G9ST4H38', 'https://www.jumia.com.eg/vgr-v-762-professional-3-in-1-lady-epilator-for-women-133996847.html', AM + 'VGR-Professional-Womens-Removal-Device/dp/B0G4MFWP85'], note: 'IPX7 rating is marketing copy and weight/colour differ between listings; not stated.' });

v(R, 'V-702', 'epilator', {
  de: "A VGR women's epilator for dry use with an epilator head, a shaver head and a small epilator head, plus a cleaning brush, protection cap and charging cable. B.TECH lists about 40 minutes of working time.",
  da: 'ماكينة إزالة شعر نسائية من في جي آر للاستخدام الجاف برأس إزالة شعر ورأس شيفر ورأس إزالة صغير، ومعاها فرشة تنظيف وغطاء حماية وكابل شحن. B.TECH بتذكر حوالي 40 دقيقة تشغيل.',
  feats: [['Dry use', 'استخدام جاف'], ['Epilator, shaver and small epilator heads', 'رأس إزالة شعر ورأس شيفر ورأس إزالة صغير'], ['Cleaning brush and protection cap', 'فرشة تنظيف وغطاء حماية']],
  specs: [['Use', 'الاستخدام', 'Dry', 'جاف'], ['Heads', 'الرؤوس', 'Epilator, shaver, small epilator', 'إزالة شعر، شيفر، إزالة صغير'], ['Working time (B.TECH)', 'مدة التشغيل', 'About 40 min', 'حوالي 40 دقيقة']],
  refs: ['https://btech.com/en/p/3c3aa16c-46f2-448c-8638-3d680cb276d9', 'https://2b.com.eg/en/home-page/vgr-epilator-for-women-dry-usage-model-v-702.html', 'https://www.noon.com/egypt-en/v-702-professional-epilator-multicolour/N70081080V/p/'], note: 'Jumia files V-702 under beard trimmers; charging time (8 h) is from one listing. Colour white/red.' });

R['VGR-V732'] = { notes: 'Jumia/Noon: "Silk Epil" 3-in-1 hair removal machine (battery or mains, LCD, wet/dry) but details thin; confirm before publishing.' };
R['VGR-V739'] = { notes: 'Women\'s epilator per Noon UAE only (60 min run, 1.5 h charge); Amazon.eg page nearly empty. Needs a second source.' };
R['VGR-V753'] = { notes: 'Women\'s 2-in-1 shaver/epilator per Jumia and one Amazon.eg listing; no battery/runtime data. Needs a second source.' };

module.exports = R;
