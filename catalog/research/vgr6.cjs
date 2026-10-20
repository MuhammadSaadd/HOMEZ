// VGR batch 6: women's V-7xx (Egyptian retailer listings). See _vgr_lib.cjs.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-735', 'multi', {
  de: "A VGR 3-in-1 women's shaver set with a body shaver head, a facial hair removal head and a precision trimmer head. Retail listings give a built-in 500 mAh lithium battery for up to about 60 minutes of cordless use after roughly 2 hours of charging, two guide combs (3–6 mm and 9–12 mm), oil, a cleaning brush and a manual.",
  da: 'طقم شيفر نسائي 3 في 1 من في جي آر برأس شيفر للجسم ورأس لإزالة شعر الوجه ورأس تريمر دقيق. المتاجر بتذكر بطارية ليثيوم مدمجة 500 مللي أمبير لحد حوالي 60 دقيقة استخدام لاسلكي بعد شحن حوالي ساعتين، ومشطين مرشدين (3–6 مم و9–12 مم) وزيت وفرشة تنظيف ودليل استخدام.',
  feats: [['3-in-1 body, face and precision heads', '3 في 1: جسم ووجه وتريمر دقيق'], ['500 mAh, about 60 min', 'بطارية 500 مللي أمبير وحوالي 60 دقيقة'], ['2 guide combs', 'مشطين مرشدين'], ['Wet and dry', 'جاف ومبلل']],
  specs: [['Heads', 'الرؤوس', 'Body shaver, facial removal, precision trimmer', 'شيفر جسم، إزالة شعر وجه، تريمر دقيق'], ['Battery', 'البطارية', '500 mAh lithium (built-in)', '500 مللي أمبير ليثيوم (مدمجة)'], ['Run time', 'مدة التشغيل', 'Up to about 60 min', 'حتى حوالي 60 دقيقة'], ['Charging time', 'مدة الشحن', 'About 2 hours', 'حوالي ساعتين'], ['Guide combs', 'المشاط المرشدة', '3–6 mm and 9–12 mm', '3–6 مم و9–12 مم']],
  refs: [AM + 'VGR-V-735-Professional-Waterproof-Rechargeable/dp/B0H1MS1SBZ', 'https://www.noon.com/egypt-en/professional-lady-shaver-set-3-in-1-v-735-multicolor/N70157289V/p/', 'https://www.jumia.com.eg/vgr-vgr-professional-lady-shaver-set-3x1-womens-body-care-hair-removal-machinev-735-130725788.html'], note: 'IPX7 claim is marketing copy and not stated; a separate generic Amazon.eg "V-735" listing has different specs. Colours vary (pink, mint).' });
R['VGR-V735'].cat = ['Personal Care', 'Women Personal Care'];

v(R, 'V-700', 'epilator', {
  de: "A VGR cordless 4-in-1 women's epilator and shaver with an epilator head, a shaver head and a callus remover head, an LED light to show fine hairs, and two speed settings for thicker or thinner hair. The epilator head can be rinsed under water.",
  da: 'ماكينة نسائية لاسلكية 4 في 1 (إزالة شعر وشيفر) من في جي آر برأس إزالة شعر ورأس شيفر ورأس إزالة جلد ميت وإضاءة LED بتكشف الشعيرات الرفيعة وسرعتين للشعر الخشن أو الناعم. رأس الإزالة بيتغسل بالميه.',
  feats: [['4-in-1 epilator, shaver and callus remover', '4 في 1: إزالة شعر وشيفر وإزالة جلد ميت'], ['LED light', 'إضاءة LED'], ['2 speed settings', 'سرعتين'], ['Cordless', 'لاسلكية']],
  specs: [['Type', 'النوع', 'Cordless 4-in-1 epilator and shaver', 'إزالة شعر وشيفر 4 في 1 لاسلكية'], ['Speeds', 'السرعات', '2', '2'], ['Light', 'الإضاءة', 'LED', 'LED']],
  refs: [AM + 'VGR-Professional-Epilator-Shaver-remover/dp/B098TTYSXM', 'https://2b.com.eg/en/vgr-v-700-professional-4-1-epilator-and-shaver-with-callus-remover-head.html', 'https://www.noon.com/egypt-en/v-700-professional-lady-epilator-multicolour/N70081082V/p/'], note: 'Runtime (35 vs 50 min), charge time (8 h on one listing), battery (2x500 mAh on one listing) and wet-use advice conflict; not stated. Jumia sells it as "Silk Epil 4in1".' });

v(R, 'V-752', 'multi', {
  de: "A VGR 5-in-1 women's lady-care kit with five interchangeable heads: epilator, callus remover, body trimmer, nose trimmer and facial cleansing head. Retail listings mention two turbo speeds, an LED display, an IPX5 rating, and a 1200 mAh battery with about 180 minutes of runtime after roughly 2 hours of USB-C charging.",
  da: 'طقم عناية نسائي 5 في 1 من في جي آر بخمسة رؤوس قابلة للتبديل: إزالة شعر وإزالة جلد ميت وتريمر جسم وتريمر مناخير ورأس تنظيف وجه. المتاجر بتذكر سرعتين تيربو وشاشة LED ودرجة حماية IPX5 وبطارية 1200 مللي أمبير وحوالي 180 دقيقة تشغيل بعد شحن USB-C حوالي ساعتين.',
  feats: [['5-in-1 lady-care kit', 'طقم عناية نسائي 5 في 1'], ['5 interchangeable heads', '5 رؤوس قابلة للتبديل'], ['LED display', 'شاشة LED'], ['1200 mAh, about 180 min', 'بطارية 1200 مللي أمبير وحوالي 180 دقيقة']],
  specs: [['Heads', 'الرؤوس', 'Epilator, callus remover, body trimmer, nose trimmer, facial cleansing', 'إزالة شعر، إزالة جلد ميت، تريمر جسم، تريمر مناخير، تنظيف وجه'], ['Battery', 'البطارية', '1200 mAh', '1200 مللي أمبير'], ['Run time', 'مدة التشغيل', 'About 180 min', 'حوالي 180 دقيقة'], ['Charging', 'الشحن', 'USB-C, about 2 hours', 'USB-C، حوالي ساعتين']],
  refs: [AM + 'VGR-V-752-Professional-Epilator-Rechargeable/dp/B0DZCS81L8', 'https://www.jumia.com.eg/vgr-vgr-professional-lady-shaver-set-5x1-womens-waterproof-body-trimmer-v-752-130835651.html', 'https://www.jumia.com.eg/vgr-vgrv-752-professional-lady-care-set-5in-1-133966537.html'], note: 'Water rating (IPX5) and wet/dry use are marketing copy; not stated.' });
R['VGR-V752'].cat = ['Personal Care', 'Women Personal Care'];

for (const [k, n] of [['VGR-V761', 'Jumia only: 4-in-1 lady shaver set (350 mAh, 60 min, IPX5) but other Jumia pages call it an epilator. Needs a second source.'],
  ['VGR-V759', 'Jumia only: 5-in-1 women\'s epilator listing. Needs a second source.'],
  ['VGR-V750', 'Jumia only: 4-in-1 ladies shaver set, no specs. Needs a second source.'],
  ['VGR-V763', 'No retailer listing found for V-763. Confirm model code with client.'],
  ['VGR-V730', 'No retailer listing found for V-730 (V-735/V-736 exist). Confirm model code with client.']]) R[k] = { notes: n };

module.exports = R;
