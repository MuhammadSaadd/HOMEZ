// Batch 5: deeper specs for the 12 pilot products (Braun, Philips official pages/spec sheets; BaByliss retailer listings).
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));

R['BRAUN-SES9341'] = {
  de: "A cordless wet-and-dry epilator from Braun's Silk-épil 9 Flex range. Its 360° Flex head follows body contours, up to 40 tweezers remove hair from the root (even hairs around 0.5 mm), and the Smart Light reveals fine hairs. Braun lists up to 50 minutes of cordless use, and it can be used in the shower.",
  da: 'ماكينة إزالة شعر لاسلكية جاف/مبلل من عيلة براون سيلك إبيل 9 فليكس. رأس Flex بيلف 360 درجة ويتابع منحنيات الجسم، وحتى 40 ملقاط بتشيل الشعر من الجذور (حتى الشعر بطول 0.5 مم تقريبًا)، والإضاءة الذكية بتكشف الشعيرات الرفيعة. براون بتذكر لحد 50 دقيقة تشغيل لاسلكي، وتنفع في الدش.',
  feats: ['360° Flex head|رأس Flex يلف 360°', 'Up to 40 tweezers|حتى 40 ملقاط', 'Smart Light|إضاءة ذكية', 'Wet and dry, cordless|جاف ومبلل ولاسلكي', 'Up to 50 min battery|بطارية حتى 50 دقيقة'],
  specs: S(['Type', 'النوع', 'Cordless wet & dry epilator', 'ماكينة إزالة شعر لاسلكية جاف/مبلل'], ['Range', 'الطراز', 'Braun Silk-épil 9 Flex', 'براون سيلك إبيل 9 فليكس'], ['Head', 'الرأس', '360° flexible', 'مرن 360°'], ['Tweezers', 'الملاقط', 'Up to 40', 'حتى 40'],
    ['Battery run time', 'مدة البطارية', 'Up to 50 min', 'حتى 50 دقيقة'], ['Smart Light', 'الإضاءة الذكية', 'Yes', 'نعم']),
  refs: ['https://uk.braun.com/en-gb/female-hair-removal/epilators/silk-epil-9-flex', 'https://ca.braun.com/en-ca/female-hair-removal/epilators/silk-epil-9-flex'],
  notes: 'Braun pages for the 9 Flex family; the exact 9-341 bundle (accessories) was not found, so accessories are not itemised. Pilot match of SES9341 to the 9 Flex family kept.' };

R['BRAUN-FS1000'] = {
  de: "A compact Braun Face Mini hair remover with a rotary head that follows the contours of the face, a built-in Smartlight to reveal fine hairs, and stainless steel blades. It runs on one AA battery (included) and is supplied with a cleaning brush.",
  da: 'جهاز براون فيس ميني صغير لإزالة شعر الوجه برأس دوّار بيتابع منحنيات الوجه، وإضاءة Smartlight مدمجة بتكشف الشعيرات الرفيعة، وشفرات ستانلس ستيل. بيشتغل ببطارية AA واحدة (مرفقة) ومعاه فرشة تنظيف.',
  feats: ['Rotary head|رأس دوّار', 'Built-in Smartlight|إضاءة Smartlight مدمجة', 'Stainless steel blades|شفرات ستانلس ستيل', '1 AA battery included|بطارية AA مرفقة'],
  specs: S(['Type', 'النوع', 'Facial hair remover (battery)', 'جهاز إزالة شعر الوجه (بطارية)'], ['Power source', 'مصدر الطاقة', '1 × AA battery (included)', 'بطارية AA واحدة (مرفقة)'], ['Blade material', 'خامة الشفرة', 'Stainless steel', 'ستانلس ستيل'], ['Weight', 'الوزن', '97 g', '97 جم'], ['Dimensions', 'الأبعاد', '10 x 4 x 19 cm', '10 × 4 × 19 سم'], ['Included', 'المرفقات', 'Cleaning brush, AA battery', 'فرشة تنظيف، بطارية AA']),
  refs: ['https://uk.braun.com/en-gb/female-hair-removal/stylers-shavers-for-women/face-mini-hair-remover/mini-hair-remover-fs1000'],
  notes: 'A white cap appears in the Braunshop box list only; wet use mentioned by one retailer only. Neither stated.' };

R['BRAUN-MGK7490'] = {
  de: "A cordless Series 7 style kit from Braun with up to 13 length settings from 0.5 to 21 mm, an AutoSense motor that adapts power to hair density, and lifetime-sharp ProBlade blades. The Li-Ion battery gives about 100 minutes of runtime, the trimmer is waterproof, and the kit comes with an organizer case and charging stand.",
  da: 'طقم تهذيب لاسلكي من براون سيريس 7 بحتى 13 درجة طول من 0.5 لـ 21 مم، وموتور AutoSense بيظبط القوة حسب كثافة الشعر، وشفرات ProBlade حادة طول العمر. بطارية الليثيوم بتشتغل حوالي 100 دقيقة، والجهاز مقاوم للماء، والطقم معاه شنطة تنظيم وقاعدة شحن.',
  feats: ['Up to 13 lengths (0.5–21 mm)|حتى 13 طول (0.5–21 مم)', 'AutoSense motor|موتور AutoSense', 'Li-Ion, about 100 min|ليثيوم حوالي 100 دقيقة', 'Waterproof|مقاوم للماء', 'Organizer case and charging stand|شنطة تنظيم وقاعدة شحن'],
  specs: S(['Type', 'النوع', 'Cordless all-in-one style kit', 'طقم تهذيب شامل لاسلكي'], ['Series', 'السلسلة', 'Braun Series 7', 'براون سيريس 7'], ['Length settings', 'درجات الطول', 'Up to 13 (0.5–21 mm)', 'حتى 13 (0.5–21 مم)'], ['Battery', 'البطارية', 'Li-Ion', 'ليثيوم أيون'], ['Run time', 'مدة التشغيل', 'About 100 min', 'حوالي 100 دقيقة'],
    ['Water resistance', 'مقاومة الماء', '100% waterproof', 'مقاوم للماء بالكامل'], ['Included', 'المرفقات', 'Organizer case, charging stand, combs and attachments (vary by region)', 'شنطة تنظيم، قاعدة شحن، مشاط وملحقات (تختلف حسب السوق)']),
  refs: ['https://ae.braun.com/en-ae/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-7-mgk7490', 'https://au.braun.com/en-au/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-7-mgk7490'],
  notes: 'Braun pages disagree on runtime (100 vs 120 min) and on tool count; "17-in-1" and accessory list vary by region, so not stated.' };

R['BRAUN-AIO3540'] = {
  de: "A cordless all-in-one trimmer from Braun's Series 3 with 14 length settings from 0.5 to 21 mm, adjusted with a precision wheel. It runs up to 50 minutes per charge, the blade and combs can be rinsed under water, and the kit includes a pouch, sensitive-skin comb, 1 mm and 2 mm stubble combs, detail comb, sliding beard and hair combs, a cleaning brush and a smart plug.",
  da: 'تريمر شامل لاسلكي من براون سيريس 3 بـ 14 درجة طول من 0.5 لـ 21 مم بتتظبط بعجلة دقيقة. بيشتغل لحد 50 دقيقة في الشحنة، والشفرة والمشاط بتتغسل بالميه، والطقم فيه شنطة ومشط للبشرة الحساسة ومشطين تقصير 1 و2 مم ومشط تفاصيل ومشط لحية ومشط شعر متحركين وفرشة تنظيف وفيشة ذكية.',
  feats: ['14 length settings (0.5–21 mm)|14 درجة طول (0.5–21 مم)', 'Up to 50 min cordless|حتى 50 دقيقة لاسلكي', 'Washable blade and combs|شفرة ومشاط قابلة للغسيل', 'Precision wheel|عجلة ضبط دقيقة'],
  specs: S(['Type', 'النوع', 'Cordless all-in-one trimmer', 'تريمر شامل لاسلكي'], ['Series', 'السلسلة', 'Braun Series 3', 'براون سيريس 3'], ['Length settings', 'درجات الطول', '14 (0.5–21 mm)', '14 (0.5–21 مم)'], ['Run time', 'مدة التشغيل', 'Up to 50 min', 'حتى 50 دقيقة'],
    ['Included', 'المرفقات', 'Pouch, sensitive comb, 1 mm and 2 mm combs, detail comb, sliding beard (3–11 mm) and hair (13–21 mm) combs, cleaning brush, smart plug', 'شنطة، مشط حساس، مشطين 1 و2 مم، مشط تفاصيل، مشط لحية (3–11 مم) ومشط شعر (13–21 مم)، فرشة تنظيف، فيشة ذكية']),
  refs: ['https://uk.braun.com/en-gb/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-series-3-aio3540', 'https://www.braunshop.co.uk/p/allinone-trimmers/allinone-trimmer-3/aio3540/16194508/'],
  notes: 'Charging time not confirmed for this model. Contents per Braun UK; confirm Egyptian pack.' };

R['PHILIPS-BHD170'] = {
  de: "A 2200 W Philips DryCare Advanced hair dryer with ThermoProtect, which dries at a constant caring temperature, and Ionic Care for frizz-free shine. It has six speed and heat settings, a Cool Shot button, a DC motor, and comes with an asymmetric volume diffuser and a 14 mm slim styling nozzle.",
  da: 'سشوار فيليبس دراي كير أدفانسد بقوة 2200 وات بتقنية ThermoProtect اللي بتجفف على حرارة ثابتة بتحافظ على الشعر، وIonic Care لشعر لامع من غير هيشان. فيه 6 درجات سرعة وحرارة وزرار Cool Shot وموتور DC، ومعاه ديفيوزر فوليوم وفوهة تصفيف رفيعة 14 مم.',
  feats: ['2200 W|2200 وات', 'ThermoProtect|ThermoProtect', 'Ionic Care|Ionic Care', '6 speed/heat settings|6 درجات سرعة وحرارة', 'Cool Shot|Cool Shot'],
  specs: S(['Type', 'النوع', 'Hair dryer', 'سشوار'], ['Power', 'القدرة', '2200 W', '2200 وات'], ['Voltage', 'الجهد', '220–240 V, 50–60 Hz', '220–240 فولت، 50–60 هرتز'], ['Settings', 'الدرجات', '6 speed/heat', '6 سرعة/حرارة'], ['Motor', 'الموتور', 'DC', 'DC'],
    ['Attachments', 'الملحقات', 'Asymmetric volume diffuser, 14 mm slim styling nozzle', 'ديفيوزر فوليوم، فوهة تصفيف 14 مم'], ['Cord length', 'طول السلك', '1.8 m', '1.8 م'], ['Weight', 'الوزن', 'About 0.6 kg', 'حوالي 0.6 كجم']),
  refs: ['https://www.philips.com.eg/c-p/BHD170_40/drycare-advanced-hairdryer'],
  notes: 'Philips Egypt lists BHD170/40; spec sheets also show BHD170/00 and HP8232/00 with the same feature set. Colour (white) per Philips sheet; not stated.' };

R['PHILIPS-BHS375'] = {
  de: 'A Philips StraightCare Essential straightener with ThermoProtect and keratin-infused ceramic plates (28 x 100 mm). It has two temperature settings (180 °C and 220 °C), is ready to use in about 60 seconds, and has a 1.8 m swivel cord, a plate lock and a storage hook. It works on 110–240 V.',
  da: 'مكواة شعر فيليبس ستريت كير إسنشيال بتقنية ThermoProtect وبلاطات سيراميك بالكيراتين (28 × 100 مم). فيها درجتين حرارة (180 و220 درجة مئوية)، وجاهزة للاستخدام في حوالي 60 ثانية، وسلك دوّار 1.8 متر وقفل للبلاطات وخطاف تعليق. بتشتغل على 110–240 فولت.',
  feats: ['ThermoProtect|ThermoProtect', 'Keratin-infused ceramic plates|بلاطات سيراميك بالكيراتين', '180 / 220 °C|180 / 220 °م', 'Ready in about 60 s|جاهزة في حوالي 60 ثانية'],
  specs: S(['Type', 'النوع', 'Hair straightener', 'مكواة شعر'], ['Plates', 'البلاطات', 'Keratin-infused ceramic, 28 x 100 mm', 'سيراميك بالكيراتين، 28 × 100 مم'], ['Temperature settings', 'درجات الحرارة', '180 °C / 220 °C', '180 / 220 °م'], ['Heat-up time', 'وقت التسخين', 'About 60 s', 'حوالي 60 ثانية'],
    ['Voltage', 'الجهد', '110–240 V', '110–240 فولت'], ['Cord', 'السلك', '1.8 m, swivel', '1.8 م، دوّار']),
  refs: ['https://www.philips.com.eg/c-p/BHS375_00/straightcare-essential-thermoprotect-straightener'],
  notes: 'Warranty (2 years) per Philips is regional; not stated.' };

R['PHILIPS-BG5020'] = {
  de: 'A showerproof Philips Bodygroom Series 5000 for body and groin with a skin-friendly foil shaver and pre-trimmers. The lithium-ion battery gives 60 minutes of cordless use after a 1-hour charge, and it comes with three click-on combs (3, 5 and 7 mm) and a back-handle attachment. It needs no oil.',
  da: 'بودي جروم فيليبس سيريس 5000 مقاوم للماء للجسم والمناطق الحساسة بشيفر فويل لطيف على البشرة ومقصات مسبقة. بطارية الليثيوم بتشتغل 60 دقيقة بعد شحن ساعة، ومعاه ثلاث مشاط بتتركب بالضغط (3 و5 و7 مم) وإضافة لليد الخلفية. مش محتاج زيت.',
  feats: ['Showerproof|مقاوم للماء', '60 min runtime, 1 h charge|60 دقيقة تشغيل وشحن ساعة', '3 combs (3, 5, 7 mm)|3 مشاط (3 و5 و7 مم)', 'Foil shaver with pre-trimmers|شيفر فويل ومقصات مسبقة'],
  specs: S(['Type', 'النوع', 'Body groomer', 'ماكينة تهذيب الجسم'], ['Battery', 'البطارية', 'Lithium-ion', 'ليثيوم أيون'], ['Run time', 'مدة التشغيل', '60 min', '60 دقيقة'], ['Charging', 'الشحن', '1 hour full charge', 'شحن كامل في ساعة'], ['Combs', 'المشاط', '3 click-on combs: 3, 5, 7 mm', '3 مشاط: 3 و5 و7 مم'],
    ['Water resistance', 'مقاومة الماء', 'Showerproof (wet and dry)', 'مقاوم للماء (جاف ومبلل)'], ['Included', 'المرفقات', 'Back-handle attachment', 'إضافة لليد الخلفية']),
  refs: ['https://www.philips.com.eg/c-p/BG5020_15/bodygroom-series-5000-showerproof-body-groomer', 'https://www.philips.co.uk/c-p/BG5020_15/bodygroom-series-5000-showerproof-groin-and-body-trimmer'],
  notes: 'Listing is BG5020/15 (Philips Egypt); /13 variant has a different accessory set. Confirm suffix.' };

R['PHILIPS-MG5920'] = {
  de: 'A Philips Series 5000 All-in-One Trimmer for face, head and body with self-sharpening stainless steel blades and BeardSense, which adjusts power to denser or longer beards. It has 11 length settings from 0.5 to 16 mm, up to 120 minutes of cordless runtime, USB charging and is 100% showerproof. The 10 tools include a nose and ear trimmer and a precision trimmer, with a soft pouch and cleaning brush.',
  da: 'تريمر شامل من فيليبس سيريس 5000 للوجه والشعر والجسم بشفرات ستانلس ستيل بتسن نفسها وتقنية BeardSense اللي بتظبط القوة للدقن الكثيفة أو الطويلة. فيه 11 درجة طول من 0.5 لـ 16 مم، وحتى 120 دقيقة تشغيل لاسلكي، وشحن USB، ومقاوم للماء بالكامل. الـ 10 أدوات فيها تريمر للمناخير والودن وتريمر دقيق، ومعاها شنطة ناعمة وفرشة تنظيف.',
  feats: ['10-in-1 kit|طقم 10 في 1', '11 lengths (0.5–16 mm)|11 طول (0.5–16 مم)', 'Up to 120 min cordless|حتى 120 دقيقة لاسلكي', 'BeardSense|BeardSense', 'USB charging, showerproof|شحن USB ومقاوم للماء'],
  specs: S(['Type', 'النوع', 'All-in-one trimmer (face, head, body)', 'تريمر شامل (وجه، شعر، جسم)'], ['Tools', 'الأدوات', '10-in-1', '10 في 1'], ['Length settings', 'درجات الطول', '11 (0.5–16 mm, 1 mm steps)', '11 (0.5–16 مم، بخطوة 1 مم)'], ['Battery', 'البطارية', 'Lithium-ion', 'ليثيوم أيون'],
    ['Run time', 'مدة التشغيل', 'Up to 120 min', 'حتى 120 دقيقة'], ['Charging', 'الشحن', 'USB-A (adapter not included), 60 min', 'USB-A (بدون محول)، 60 دقيقة'], ['Blades', 'الشفرات', 'Self-sharpening stainless steel', 'ستانلس ستيل ذاتية الشحذ'], ['Water resistance', 'مقاومة الماء', '100% showerproof', 'مقاوم للماء بالكامل']),
  refs: ['https://www.philips.co.uk/c-p/MG5920_15/all-in-one-trimmer-series-5000', 'https://www.documents.philips.com/assets/20240325/d4defdf3984444bd84b8b13e0119eb06.pdf'],
  notes: 'Listing is MG5920/15; weight/dimensions differ between Philips sheets and are not stated.' };

R['PHILIPS-MG5720'] = {
  de: 'A Philips Multigroom Series 5000 grooming kit with DualCut self-sharpening blades that cut in two directions. It is 100% waterproof, needs no oil, and runs on a Ni-MH battery for up to 80 minutes of cordless use. The kit includes a storage pouch and a cleaning brush; the exact number of tools depends on the variant.',
  da: 'طقم تهذيب فيليبس مالتي جروم سيريس 5000 بشفرات DualCut بتسن نفسها وبتقص في اتجاهين. مقاوم للماء بالكامل ومش محتاج زيت، وبيشتغل ببطارية Ni-MH لحد 80 دقيقة لاسلكي. الطقم معاه شنطة تخزين وفرشة تنظيف، وعدد الأدوات بيختلف حسب النسخة.',
  feats: ['DualCut self-sharpening blades|شفرات DualCut ذاتية الشحذ', '100% waterproof|مقاوم للماء بالكامل', 'Up to 80 min cordless|حتى 80 دقيقة لاسلكي', 'No oil needed|مش محتاج زيت'],
  specs: S(['Type', 'النوع', 'Multigroom kit', 'طقم تهذيب متعدد'], ['Series', 'السلسلة', 'Philips Multigroom Series 5000', 'فيليبس مالتي جروم سيريس 5000'], ['Cutting system', 'نظام القص', 'DualCut', 'DualCut'], ['Battery', 'البطارية', 'Ni-MH', 'Ni-MH'], ['Run time', 'مدة التشغيل', 'Up to 80 min', 'حتى 80 دقيقة'],
    ['Water resistance', 'مقاومة الماء', '100% waterproof', 'مقاوم للماء بالكامل'], ['Included', 'المرفقات', 'Storage pouch, cleaning brush (tools vary by variant)', 'شنطة تخزين، فرشة تنظيف (الأدوات تختلف حسب النسخة)']),
  refs: ['https://www.philips.co.uk/c-p/MG5720_90/multigroom-series-5000-10-in-1-face-hair-and-body', 'https://www.documents.philips.com/assets/20240703/03daa56ab8d143278a5db1a200bbdea7.pdf'],
  notes: 'MG5720 exists as /13, /15 (9-in-1) and /90 (10-in-1 with OneBlade); tool count and accessories not stated until the supplied suffix is confirmed.' };

R['PHILIPS-BRE710'] = {
  de: 'A cordless wet-and-dry epilator from Philips Series 8000 with 32 ceramic tweezers, two speed settings, an extra-wide head and Opti-light to spot fine hairs. The lithium-ion battery runs for up to 40 minutes and a quick charge takes about 2 hours. Accessories include a shaving head, trimming comb, delicate-area cap, optimal-contact cap, cleaning brush and pouch; the set varies by variant.',
  da: 'ماكينة إزالة شعر لاسلكية جاف/مبلل من فيليبس سيريس 8000 بـ 32 ملقاط سيراميك وسرعتين ورأس عريض جدًا وإضاءة Opti-light لكشف الشعيرات الرفيعة. بطارية الليثيوم بتشتغل لحد 40 دقيقة والشحن السريع حوالي ساعتين. الملحقات بتشمل رأس حلاقة ومشط تريمر وكاب للمناطق الحساسة وكاب تلامس وفرشة تنظيف وشنطة، والمجموعة بتختلف حسب النسخة.',
  feats: ['32 ceramic tweezers|32 ملقاط سيراميك', '2 speed settings|سرعتين', 'Wet and dry, cordless|جاف ومبلل ولاسلكي', 'Opti-light|Opti-light', 'Up to 40 min|حتى 40 دقيقة'],
  specs: S(['Type', 'النوع', 'Cordless wet & dry epilator', 'ماكينة إزالة شعر لاسلكية جاف/مبلل'], ['Tweezers', 'الملاقط', '32 ceramic', '32 سيراميك'], ['Speeds', 'السرعات', '2', '2'], ['Battery', 'البطارية', 'Lithium-ion, up to 40 min', 'ليثيوم أيون، حتى 40 دقيقة'], ['Charging', 'الشحن', 'Quick charge about 2 h', 'شحن سريع حوالي ساعتين'],
    ['Head', 'الرأس', 'Extra wide, ceramic discs', 'عريض جدًا، أقراص سيراميك'], ['Included (varies by suffix)', 'المرفقات', 'Shaving head, trimming comb, delicate-area cap, optimal-contact cap, cleaning brush, pouch', 'رأس حلاقة، مشط تريمر، كاب للمناطق الحساسة، كاب تلامس، فرشة تنظيف، شنطة']),
  refs: ['https://www.philips.co.uk/c-p/BRE710_00/epilator-series-8000-wet-and-dry-epilator', 'https://www.philips.co.uk/c-p/BRE710_01/epilator-series-8000-wet-and-dry-epilator'],
  notes: 'BRE710/00 and /01 (with 5 accessories) differ in the accessory set; confirm suffix.' };

R['BABYLESS-6704E'] = {
  de: 'A BaByliss Power Pro 2000 (6704E) professional hair dryer rated at 2000 W with a powerful AC motor made in Italy, two speed settings, a lockable cold-shot button and a super-slim 6 mm concentrator nozzle. It has a 2.8 m salon-length cord and a hanging loop.',
  da: 'سشوار بيبيليس باور برو 2000 (6704E) احترافي بقوة 2000 وات وموتور AC قوي صناعة إيطاليا، بسرعتين وزرار هوا بارد قابل للتثبيت وفوهة تركيز رفيعة جدًا 6 مم. سلكه 2.8 متر بطول الصالونات وفيه حلقة تعليق.',
  feats: ['2000 W AC motor|موتور AC 2000 وات', '2 speed settings|سرعتين', 'Lockable cold shot|هوا بارد قابل للتثبيت', '6 mm concentrator nozzle|فوهة تركيز 6 مم', '2.8 m cord|سلك 2.8 م'],
  specs: S(['Type', 'النوع', 'Professional hair dryer', 'سشوار احترافي'], ['Model name', 'الاسم', 'Power Pro 2000', 'باور برو 2000'], ['Power', 'القدرة', '2000 W', '2000 وات'], ['Motor', 'الموتور', 'AC', 'AC'], ['Speeds', 'السرعات', '2', '2'], ['Cord length', 'طول السلك', 'About 2.8 m', 'حوالي 2.8 م'], ['Nozzle', 'الفوهة', '6 mm concentrator', 'فوهة تركيز 6 مم'], ['Ionic', 'أيونات', 'No', 'لا']),
  refs: ['https://btech.com/en/p/babyliss-6704e-power-pro-2000-hair-dryer-2000-watt-black-gold', 'https://www.notino.co.uk/babyliss/power-pro-2000-6704e-hair-dryer/'],
  notes: 'Number of heat settings (2 vs 3) and warranty (5 yr vs 30 days) disagree across sellers; not stated. Retailer sources only.' };

R['BABYLESS-ST395E'] = {
  de: 'A BaByliss iPro 230 Steam (ST395E) wet-and-dry straightener with ceramic-titanium plates (38 mm wide), five temperature settings from 170 °C to 230 °C and a built-in steam function. It has ionic technology, an LED display, auto shut-off, a detachable comb, a heat-resistant mat and a 360° swivel cord.',
  da: 'مكواة شعر بيبيليس آي برو 230 ستيم (ST395E) جاف/مبلل ببلاطات سيراميك تيتانيوم عرض 38 مم و5 درجات حرارة من 170 لـ 230 درجة مئوية ووظيفة بخار مدمجة. فيها تقنية الأيونات وشاشة LED وفصل أوتوماتيك ومشط قابل للفك وسجادة مقاومة للحرارة وسلك دوّار 360 درجة.',
  feats: ['Steam function|وظيفة بخار', '5 temperatures (170–230 °C)|5 درجات حرارة (170–230 °م)', 'Ceramic-titanium plates|بلاطات سيراميك تيتانيوم', 'Ionic, LED display, auto shut-off|أيونات وشاشة LED وفصل أوتوماتيك'],
  specs: S(['Type', 'النوع', 'Steam hair straightener (wet & dry)', 'مكواة شعر بخار (جاف/مبلل)'], ['Model name', 'الاسم', 'iPro 230 Steam', 'آي برو 230 ستيم'], ['Temperature settings', 'درجات الحرارة', '5 (170, 185, 200, 215, 230 °C)', '5 (170 و185 و200 و215 و230 °م)'], ['Plates', 'البلاطات', 'Ceramic-titanium, 38 mm wide', 'سيراميك تيتانيوم، عرض 38 مم'],
    ['Features', 'المزايا', 'Steam, ionic, LED display, auto shut-off, swivel cord', 'بخار، أيونات، شاشة LED، فصل أوتوماتيك، سلك دوّار']),
  refs: ['https://btech.com/en/p/babyliss-st395e-hair-straightener-ipro-230-steam-wet-and-dry-titanium-ceramic-230-celsius', 'https://www.carrefouregypt.com/mafegy/en/hair-straightner/babyliss-straightner-st395/p/449235'],
  notes: 'Cord length (1.8/1.9 m), weight and warranty disagree across sellers; not stated. Retailer sources only. Coolblue marks ST395E as discontinued in some markets.' };

module.exports = R;
