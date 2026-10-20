// VGR batch 7 (Egyptian retailer listings). See _vgr_lib.cjs.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-494', 'styler', {
  de: 'A VGR hot-air styling brush rated at 800 W (220–240 V) with a tangle-free brush, a ceramic coating, two temperature levels plus a cold-air mode, and a 1.8 m cord with a 360° swivel.',
  da: 'فرشة هوا ساخن للتصفيف من في جي آر بقوة 800 وات (220–240 فولت) بفرشة تمنع التشابك وطبقة سيراميك ودرجتين حرارة بالإضافة لوضع هوا بارد وسلك 1.8 متر دوّار 360 درجة.',
  feats: [['800 W hot-air brush', 'فرشة هوا ساخن 800 وات'], ['Ceramic coating', 'طبقة سيراميك'], ['2 temperature levels + cold air', 'درجتين حرارة + هوا بارد'], ['360° swivel cord', 'سلك دوّار 360°']],
  specs: [['Power', 'القدرة', '800 W', '800 وات'], ['Voltage', 'الجهد', '220–240 V, 50/60 Hz', '220–240 فولت، 50/60 هرتز'], ['Temperature modes', 'أوضاع الحرارة', '2 levels + cold air', 'درجتين + هوا بارد'], ['Cord', 'السلك', '1.8 m, 360° swivel', '1.8 م، دوّار 360°']],
  refs: ['https://www.noon.com/egypt-en/vgr-v-494-hot-air-comb-800w-multicolour/N70081091V/p/', AM + 'VGR-Volumizer-Curler-Straightener-Styling/dp/B0DSJ886WD', 'https://www.jumia.com.eg/ar/vgr-v-494-800-134159843.html'], note: 'Some listings under V-494 describe different products and Amazon.eg names another manufacturer; attachments not itemised. Colour varies.' });

v(R, 'V-756', 'multi', {
  de: "A VGR 7-in-1 women's lady-care set with interchangeable heads for epilation, shaving, facial hair trimming and facial cleansing, and a built-in IPX7-rated body. B.TECH lists a 600 mAh battery with about 90 minutes of runtime after a 1.5-hour charge, plus a cleaning brush and protectors.",
  da: 'طقم عناية نسائي 7 في 1 من في جي آر برؤوس قابلة للتبديل لإزالة الشعر والحلاقة وتهذيب شعر الوجه وتنظيف الوجه، وجسم بدرجة حماية IPX7. B.TECH بتذكر بطارية 600 مللي أمبير وحوالي 90 دقيقة تشغيل بعد شحن ساعة ونص، ومعاه فرشة تنظيف وأغطية حماية.',
  feats: [['7-in-1 lady-care set', 'طقم عناية نسائي 7 في 1'], ['Interchangeable heads', 'رؤوس قابلة للتبديل'], ['600 mAh, about 90 min', 'بطارية 600 مللي أمبير وحوالي 90 دقيقة']],
  specs: [['Battery', 'البطارية', '600 mAh', '600 مللي أمبير'], ['Run time', 'مدة التشغيل', 'About 90 min', 'حوالي 90 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Water resistance (listing)', 'مقاومة الماء', 'IPX7', 'IPX7']],
  refs: ['https://btech.com/en/p/f5e650ab-e1c5-49a9-abce-91ec344fe4ac', AM + 'VGR-Electric-Epilator-Waterproof-90-Minute/dp/B0GXFCDFZR', 'https://www.jumia.com.eg/vgr-vgr-vgr-v-756-professional-lady-care-set-7-in-1-waterproof-usb-rechargeable-face-body-grooming-kit-133560628.html'], note: 'Head count (6 vs 7) and exact head list differ by listing; colours vary (mint, yellow, green).' });
R['VGR-V756'].cat = ['Personal Care', 'Women Personal Care'];

for (const [k, n] of [
  ['VGR-V483', 'Single source: Amazon.eg 5-in-1 hot air styler (110,000 RPM BLDC motor, ions, 1000-1300 W). Needs a second source.'],
  ['VGR-V758', 'Jumia only: women\'s 2-in-1 hair removal machine, no specs. Needs a second source.'],
  ['VGR-V760', 'Jumia + Amazon.eg: cordless women\'s epilator (2 speeds, LED, washable head) but Jumia names Kemei as manufacturer. Needs confirmation.'],
  ['VGR-V480', 'No retailer listing found for V-480 (V-4xx are hot-air styler/dryer codes: V-484, V-487, V-488, V-489, V-493). Confirm model code.'],
  ['VGR-V485', 'No retailer listing found for V-485 (neighbours V-484, V-488 are hot-air brushes). Confirm model code.'],
  ['VGR-V476', 'No retailer listing found for V-476. Confirm model code.']]) R[k] = { notes: n };

module.exports = R;
