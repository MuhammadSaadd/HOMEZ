// VGR batch 4 (Egyptian retailer listings). See _vgr_lib.cjs for the evidence rule.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-110', 'multi', {
  de: 'A VGR multi-attachment grooming kit with interchangeable heads for hair, beard, ears, nose and body, an LED display and cord or cordless use. Retail listings give a 1200 mAh lithium battery with about 150–180 minutes of runtime and roughly 1.5 hours of charging, plus a travel lock.',
  da: 'طقم تهذيب متعدد الملحقات من في جي آر برؤوس قابلة للتبديل للشعر والدقن والودن والمناخير والجسم وشاشة LED واستخدام لاسلكي أو بسلك. المتاجر بتذكر بطارية ليثيوم 1200 مللي أمبير وحوالي 150–180 دقيقة تشغيل وشحن حوالي ساعة ونص، مع قفل للسفر.',
  feats: [['Interchangeable grooming heads', 'رؤوس تهذيب قابلة للتبديل'], ['LED display', 'شاشة LED'], ['1200 mAh battery', 'بطارية 1200 مللي أمبير'], ['Cordless or corded', 'لاسلكي أو بسلك']],
  specs: [['Battery', 'البطارية', '1200 mAh lithium', '1200 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 150–180 min', 'حوالي 150–180 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Display', 'الشاشة', 'LED', 'LED']],
  refs: [AM + 'VGR-Grooming-V-110-Cordless-Charging/dp/B0GX9ZNSJD', 'https://2b.com.eg/en/vgr-v-110-professional-8-in-1-rechargeable-wet-and-dry-grooming-kit-gold.html', 'https://www.noon.com/egypt-en/vgr-v-110-5-in-1-grooming-kit-series-high-efficiency-turbo-mode-silver/N70375350V/p/'], note: 'Listings call it 8-in-1 (Amazon.eg, 2B) or 5-in-1 (Noon), runtime 150 vs 180 min, and waterproofing is inconsistent, so tool count and water resistance are not stated.' });

v(R, 'V-316', 'multi', {
  de: 'A VGR 5-in-1 grooming kit built around a rotary shaver head, with a hair clipper, a nose and ear trimmer, a face cleansing brush and four trimming guards. Retail listings describe an LED display, USB charging, an IPX5 rating for wet or dry use and about 50 minutes of shaving after a 2-hour charge.',
  da: 'طقم تهذيب 5 في 1 من في جي آر قايم على رأس شيفر دوّار، ومعاه ماكينة قص شعر وتريمر للمناخير والودن وفرشة تنظيف للوجه وأربع واقيات قص. المتاجر بتوصفه بشاشة LED وشحن USB ودرجة حماية IPX5 للاستخدام الجاف أو المبلل وحوالي 50 دقيقة حلاقة بعد شحن ساعتين.',
  feats: [['5-in-1 kit', 'طقم 5 في 1'], ['Rotary shaver head', 'رأس شيفر دوّار'], ['LED display', 'شاشة LED'], ['IPX5, wet or dry', 'IPX5 جاف أو مبلل']],
  specs: [['Included', 'المرفقات', 'Hair clipper, shaver head, nose hair trimmer, cleansing brush, 4 trimming guards, USB cable, manual', 'ماكينة قص، رأس شيفر، تريمر مناخير، فرشة تنظيف، 4 واقيات قص، كابل USB، دليل'], ['Charging', 'الشحن', 'USB, about 2 hours', 'USB، حوالي ساعتين'], ['Run time', 'مدة التشغيل', 'About 50 min', 'حوالي 50 دقيقة'], ['Water resistance', 'مقاومة الماء', 'IPX5', 'IPX5']],
  refs: [AM + 'VGR-V-316-Electric-Rechargeable-IPX5-Waterproof/dp/B08WHTQYQ8', 'https://www.noon.com/egypt-ar/v-316-shaver-head-for-men-wet-dry/N70101286V/p/', 'https://www.jumia.com.eg/ar/vgr-v-316-mens-head-shaver-for-bald-men-5-in-1-led-electric-ipx5-waterproof-28703571.html'], note: 'Run time conflicts (50 vs 90 min); lower figure used. One Amazon.eg listing sells only the shaver head.' });

v(R, 'V-375', 'shaver', {
  de: 'A VGR rechargeable foil shaver with a stainless steel blade and a pop-up trimmer for sideburns, moustache and beard detailing. Retail listings give USB charging and about 60 minutes of use per charge.',
  da: 'ماكينة حلاقة فويل قابلة للشحن من في جي آر بشفرة ستانلس ستيل وتريمر منبثق لتحديد السوالف والشنب والدقن. المتاجر بتذكر شحن USB وحوالي 60 دقيقة استخدام في الشحنة.',
  feats: [['Foil shaver', 'شيفر فويل'], ['Pop-up trimmer', 'تريمر منبثق'], ['Stainless steel blade', 'شفرة ستانلس ستيل'], ['USB charging', 'شحن USB']],
  specs: [['Charging', 'الشحن', 'USB', 'USB'], ['Run time', 'مدة التشغيل', 'About 60 min', 'حوالي 60 دقيقة'], ['Blade', 'الشفرة', 'Stainless steel', 'ستانلس ستيل']],
  refs: [AM + 'VGR-V-375-Professional-Ultra-Thin-Electric/dp/B0DFYY1MPN', 'https://btech.com/en/p/vgr-professional-cordless-foil-shaver-wet-dry-black-v-375', 'https://www.noon.com/egypt-en/v-375-rechargeable-foil-shsver-multicolour/N70101067V/p/'], note: 'Charging time (8 h on one listing) and water rating (IPX4 on B.TECH; wet/dry on others) differ, so not stated.' });

v(R, 'V-095', 'multi', {
  de: 'A VGR 6-in-1 grooming kit with six interchangeable heads: hair clipper, precision trimmer, design trimmer, nose and ear trimmer, body trimmer and foil shaver. Retail listings give a 1200 mAh battery with up to about 180 minutes of cordless use and USB charging in about 1.5 hours, with a set of guide combs, a cleaning brush and oil.',
  da: 'طقم تهذيب 6 في 1 من في جي آر بست رؤوس قابلة للتبديل: ماكينة قص شعر وتريمر دقيق وتريمر تصميم وتريمر للمناخير والودن وتريمر للجسم وشيفر فويل. المتاجر بتذكر بطارية 1200 مللي أمبير وحتى حوالي 180 دقيقة استخدام لاسلكي وشحن USB في حوالي ساعة ونص، ومعاه مجموعة مشاط مرشدة وفرشة تنظيف وزيت.',
  feats: [['6-in-1 kit', 'طقم 6 في 1'], ['6 interchangeable heads', '6 رؤوس قابلة للتبديل'], ['1200 mAh, up to about 180 min', 'بطارية 1200 مللي أمبير وحتى حوالي 180 دقيقة'], ['USB charging', 'شحن USB']],
  specs: [['Heads', 'الرؤوس', 'Hair clipper, precision trimmer, design trimmer, nose/ear trimmer, body trimmer, foil shaver', 'قص شعر، تريمر دقيق، تريمر تصميم، تريمر مناخير/ودن، تريمر جسم، شيفر فويل'], ['Battery', 'البطارية', '1200 mAh', '1200 مللي أمبير'], ['Run time', 'مدة التشغيل', 'Up to about 180 min', 'حتى حوالي 180 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours (USB)', 'حوالي ساعة ونص (USB)']],
  refs: ['https://www.noon.com/egypt-en/v-095-professional-grooming-kit-6in1-multicolour/N70084605V/p/', 'https://btech.com/en/p/4dec3db8-d5f1-46a0-9b6c-32753302f087', 'https://2b.com.eg/en/vgr-v095-unisex-dry-clipper-trimmer-6-1-wet-dry-grooming-kit-multiple-blades-for-hair-cutting-beard-detailing-nose-hair-removal-gold.html'], note: 'Water resistance (IPX6 vs "do not expose to water") and warranty conflict across listings, so not stated. Comb count (12) is from one listing.' });

R['VGR-V393'] = { notes: 'Egyptian listings conflict: washable double-blade shaver set (Amazon.eg, Jumia) vs professional hair clipper (Noon, Jumia); a "VEGR V-393" body shaver also exists. Confirm the supplied product.' };
R['VGR-V123'] = { notes: 'Egyptian listings conflict: corded clipper with DC motor and 4 combs (Amazon.eg, Noon) vs rechargeable shaver/trimmer (Jumia, Amazon.eg). Confirm the supplied product.' };
R['VGR-V211'] = { notes: 'Egyptian listings conflict: rechargeable zero-gap clipper (Noon, Amazon.eg, 2B) vs electric shaver/trimmer (Jumia). Confirm the supplied product.' };
R['VGR-V069'] = { notes: 'No Egyptian retailer listing found for V-069 (nearby: V-059, V-079, V-076). Confirm model code with client.' };

module.exports = R;
