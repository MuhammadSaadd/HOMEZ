// VGR batch 3 (Egyptian retailer listings). See _vgr_lib.cjs for the evidence rule.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-117', 'multi', {
  de: 'A VGR professional grooming kit sold as a 14-in-1 set with interchangeable heads, guide combs, a cleaning brush, lubricating oil, a USB charging cable and a stand base. Retail listings give an 800 mAh Li-ion battery with about 100 minutes of use after a 1.5-hour charge, stainless steel blades and IPX6 water resistance.',
  da: 'طقم تهذيب احترافي من في جي آر بيتباع كطقم 14 في 1 بإكسسوارات رؤوس قابلة للتبديل ومشاط مرشدة وفرشة تنظيف وزيت تشحيم وكابل شحن USB وقاعدة. المتاجر بتذكر بطارية ليثيوم 800 مللي أمبير وحوالي 100 دقيقة استخدام بعد شحن ساعة ونص وشفرات ستانلس ستيل ومقاومة للماء IPX6.',
  feats: [['14-in-1 grooming kit', 'طقم تهذيب 14 في 1'], ['Interchangeable heads and combs', 'رؤوس ومشاط قابلة للتبديل'], ['IPX6 water resistance', 'مقاومة للماء IPX6'], ['Stainless steel blades', 'شفرات ستانلس ستيل']],
  specs: [['Battery', 'البطارية', '800 mAh Li-ion', '800 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 100 min', 'حوالي 100 دقيقة'], ['Charging time', 'مدة الشحن', 'About 1.5 hours', 'حوالي ساعة ونص'], ['Included', 'المرفقات', 'Heads, guide combs, cleaning brush, oil, USB cable, stand base', 'رؤوس، مشاط مرشدة، فرشة تنظيف، زيت، كابل USB، قاعدة']],
  refs: ['https://www.noon.com/egypt-en/v-117-professional-grooming-kit-14-1/N70255558V/p/', 'https://www.noon.com/egypt-en/117-14-in-1-all-in-one-grooming-kit-cordless-shaver-and-trimmer-ipx6-waterproof-stainless-steel-blades-usb-c-charging/N70270387V/p/'], note: 'Both sources are Noon; Amazon.eg lists differently-specified products under V-117 (dry-only clipper/trimmer, rotary head). Confirm which version the client supplies.' });

v(R, 'V-633', 'multi', {
  de: 'A VGR professional 3-in-1 men\'s grooming set with a dual-sided body and beard trimmer, a precision foil shaver and a nose and ear trimmer. Retail listings describe an IPX6 waterproof body, a digital display, a turbo mode, five guide combs and a 600 mAh lithium battery.',
  da: 'طقم تهذيب رجالي احترافي 3 في 1 من في جي آر فيه تريمر للجسم والدقن بوجهين وشيفر فويل دقيق وتريمر للمناخير والودن. المتاجر بتوصفه بجسم مقاوم للماء IPX6 وشاشة رقمية ووضع تيربو وخمس مشاط مرشدة وبطارية ليثيوم 600 مللي أمبير.',
  feats: [['3-in-1 grooming set', 'طقم تهذيب 3 في 1'], ['IPX6 waterproof', 'مقاوم للماء IPX6'], ['Digital display', 'شاشة رقمية'], ['5 guide combs', '5 مشاط مرشدة']],
  specs: [['Battery', 'البطارية', '600 mAh lithium', '600 مللي أمبير ليثيوم'], ['Water resistance', 'مقاومة الماء', 'IPX6', 'IPX6'], ['Guide combs', 'المشاط المرشدة', '5', '5'], ['Heads', 'الرؤوس', 'Body/beard trimmer, foil shaver, nose/ear trimmer', 'تريمر جسم/دقن، شيفر فويل، تريمر مناخير/ودن']],
  refs: ['https://www.noon.com/egypt-en/vgr-v-633-professional-3-in-1-men-s-grooming-set-body-trimmer-afa-argentina-official-edition-ipx6-waterproof-led-display/N70382506V/p/'], note: 'Only a Noon Egypt "AFA Argentina Official Edition" listing matches in detail; Jumia sells a body/intimate-area shaver under V-633 (run time 90 min). Single-source: confirm before relying.' , publish: false });

v(R, 'V-070', 'trimmer', {
  de: 'A rechargeable VGR hair trimmer that can run plugged in or cordless. Retail listings give a 600 mAh lithium battery that charges in about 2 hours for around 120 minutes of use, a 2-speed motor, and five guide combs (1–5 mm) with a cleaning brush, oil, USB cable, travel bag and manual.',
  da: 'ماكينة تريمر شعر قابلة للشحن من في جي آر تشتغل بالكهرباء مباشرة أو لاسلكي. المتاجر بتذكر بطارية ليثيوم 600 مللي أمبير بتتشحن في حوالي ساعتين وبتشتغل حوالي 120 دقيقة، وموتور بسرعتين، وخمس مشاط مرشدة (1–5 مم) مع فرشة تنظيف وزيت وكابل USB وشنطة سفر ودليل استخدام.',
  feats: [['Cordless or plugged in', 'لاسلكي أو بالكهرباء'], ['600 mAh, about 120 min', 'بطارية 600 مللي أمبير وحوالي 120 دقيقة'], ['2-speed motor', 'موتور بسرعتين'], ['5 guide combs (1–5 mm)', '5 مشاط مرشدة (1–5 مم)']],
  specs: [['Battery', 'البطارية', '600 mAh lithium', '600 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'About 120 min', 'حوالي 120 دقيقة'], ['Charging time', 'مدة الشحن', 'About 2 hours', 'حوالي ساعتين'], ['Guide combs', 'المشاط المرشدة', '5 (1–5 mm)', '5 (1–5 مم)'], ['Included', 'المرفقات', 'Cleaning brush, oil, USB cable, travel bag, manual', 'فرشة تنظيف، زيت، كابل USB، شنطة سفر، دليل']],
  refs: ['https://2b.com.eg/en/vgr-professional-rechargeable-hair-trimmer-v-070.html', 'https://www.noon.com/egypt-en/v-070-hair-clipper-set-black/N49246606A/p/', 'https://www.jumia.com.eg/vgr-vgr-professional-cordless-hair-trimmer-black-v-070-128230639.html'], note: 'Country of manufacture differs by listing (Egypt vs China); not stated.' });

v(R, 'V-108', 'multi', {
  de: 'A VGR professional 10-in-1 grooming kit with an LED display, designed for face, head, nose, ear and body grooming. Retail listings give about 120 minutes of runtime, stainless steel blades and corded or cordless use.',
  da: 'طقم تهذيب احترافي 10 في 1 من في جي آر بشاشة LED مصمم للوجه والشعر والمناخير والودن والجسم. المتاجر بتذكر حوالي 120 دقيقة تشغيل وشفرات ستانلس ستيل واستخدام لاسلكي أو بسلك.',
  feats: [['10-in-1 grooming kit', 'طقم تهذيب 10 في 1'], ['LED display', 'شاشة LED'], ['About 120 min runtime', 'حوالي 120 دقيقة تشغيل'], ['Cordless or corded', 'لاسلكي أو بسلك']],
  specs: [['Run time', 'مدة التشغيل', 'About 120 min', 'حوالي 120 دقيقة'], ['Blades', 'الشفرات', 'Stainless steel', 'ستانلس ستيل'], ['Use', 'الاستخدام', 'Face, head, nose, ear and body', 'الوجه والشعر والمناخير والودن والجسم']],
  refs: [AM + 'VGR-V-108-Professional-Grooming-Suitable/dp/B0CLB2JWN3', 'https://btech.com/en/p/vgr-10-1-rechargeable-hair-trimmer-dry-blue-v-108', 'https://shop.halan.com/en/VGR-V108-Professional-10-in-1-Grooming-Kit-with-LED-Display-All-in-one-Trimmer-for-Men-Suitable-for-Face-head-NoseEar-amp-Body-Grooming-120-min-Runtime-Black-Blue/6922f93722cf481ec2142afc/p/2B'], note: 'Warranty differs (1 year vs 30 days); a separate Amazon.eg 5-in-1 corded listing also uses V-108. Black/blue colour.' });

v(R, 'V-228', 'trimmer', {
  de: 'A VGR cordless/corded hair clipper and trimmer with a 1500 mAh lithium battery that charges in about 2 hours for up to 180 minutes of use. It has an LED display for working and charging status and comes with three guide combs, a protection cap and a USB charging cable.',
  da: 'ماكينة قص وتريمر شعر من في جي آر بتشتغل لاسلكي أو بسلك بطارية ليثيوم 1500 مللي أمبير بتتشحن في حوالي ساعتين وبتشتغل لحد 180 دقيقة. فيها شاشة LED بتعرض حالة التشغيل والشحن ومعاها ثلاث مشاط مرشدة وغطاء حماية وكابل شحن USB.',
  feats: [['1500 mAh, up to 180 min', 'بطارية 1500 مللي أمبير وحتى 180 دقيقة'], ['Cordless or corded', 'لاسلكي أو بسلك'], ['LED display', 'شاشة LED'], ['3 guide combs', '3 مشاط مرشدة']],
  specs: [['Battery', 'البطارية', '1500 mAh lithium', '1500 مللي أمبير ليثيوم'], ['Run time', 'مدة التشغيل', 'Up to 180 min', 'حتى 180 دقيقة'], ['Charging time', 'مدة الشحن', 'About 2 hours', 'حوالي ساعتين'], ['Included', 'المرفقات', '3 guide combs, protection cap, USB cable', '3 مشاط مرشدة، غطاء حماية، كابل USB']],
  refs: [AM + 'VGR-Outliner-Electric-Cordless-Rechargeable/dp/B091Q79HH8', 'https://btech.com/en/vgr-electric-hair-trimmer-clipper-gold-v-228.html', 'https://www.jumia.com.eg/vgr-vgr-v-228-professional-hair-trimmer-corded-and-cordless-use-31822370.html'], note: 'Display described as LED or LCD across listings; colours vary (gold).' });

// Not published: evidence conflicting or single-source.
R['VGR-V017'] = { notes: 'Egyptian listings disagree on type (hair trimmer, electric shaver, 3-in-1 beard/body trimmer) and battery (500 mAh/90-100 min). Do not publish until the supplied product is confirmed. Source row spells V-017.' };
R['VGR-V644'] = { notes: 'Egyptian listings disagree: electric shaver (Jumia), 3-piece clipper/trimmer kit (Amazon.eg), 3-in-1 combo (Jumia/Noon KSA), metal beard trimmer (Noon). Confirm the supplied product.' };
R['VGR-V250'] = { notes: 'Single source: Amazon.eg cordless trimmer (1200 mAh, up to 300 min, 4 guide combs 3-12 mm, stainless blades, USB). Needs a second source or client confirmation before publishing.' };
R['VGR-V348'] = { notes: 'No Egyptian retailer listing found for V-348 (nearby shaver codes V-341/V-344/V-353 exist). Confirm model code with client.' };
R['VGR-V212PRO'] = { notes: 'No listing found for "V-212 PRO"; Egyptian retailers sell V-212 only. Confirm whether this is V-212.' };

module.exports = R;
