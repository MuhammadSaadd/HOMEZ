// Batch 1: Braun. Sources are Braun regional sites (ae/se/uk/sg/in/ca.braun.com, braunhousehold.com) unless noted.
// Specs include only values that agree across sources; regional differences are listed in `notes` (internal review).
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));

R['BRAUN-SE3000'] = {
  de: "A corded epilator from Braun's Silk-épil 3 range. Its 20 tweezers remove hair from the root, the massage roller cap helps reduce discomfort, and the Smart Light reveals fine hairs so fewer are missed. It runs on mains power (no battery) and is supplied with a cleaning brush and a smart plug.",
  da: 'ماكينة إزالة شعر بسلك من عيلة براون سيلك إبيل 3. فيها 20 ملقاط بتشيل الشعر من الجذور، وكاب المساج بيقلل الإحساس بالألم، والإضاءة الذكية بتكشف الشعيرات الرفيعة علشان مفيش حاجة تفوتك. بتشتغل بالكهرباء مباشرة (من غير بطارية) ومعاها فرشة تنظيف وفيشة ذكية.',
  feats: ['20 tweezers|20 ملقاط', 'Massage roller cap|كاب مساج', 'Smart Light|إضاءة ذكية', 'Corded, no battery|بسلك من غير بطارية'],
  specs: S(['Type', 'النوع', 'Corded epilator', 'ماكينة إزالة شعر بسلك'], ['Tweezers', 'عدد الملاقط', '20'], ['Weight', 'الوزن', '119 g', '119 جم'], ['Dimensions', 'الأبعاد', '104 x 71 x 37 mm', '104 × 71 × 37 مم'],
    ['Voltage', 'الجهد', '100–240 V, 50–60 Hz', '100–240 فولت، 50–60 هرتز'], ['Power source', 'مصدر الطاقة', 'Mains (no internal battery)', 'كهرباء مباشرة (بدون بطارية داخلية)'],
    ['Included', 'المرفقات', 'Epilator, cleaning brush, smart plug', 'الماكينة، فرشة تنظيف، فيشة ذكية']),
  refs: ['https://ae.braun.com/en-ae/female-hair-removal/epilators/silk-epil-3/silk-epil-3-3-000', 'https://www.braunshop.co.uk/p/epilators/silk-epil-3/silk-epil-3-3-000-epilator/17605403/'],
  notes: 'Speed settings (two) appear only on retailer pages, not stated. Plug type varies by region.' };

R['BRAUN-SE3032'] = {
  de: "A corded epilator from Braun's Silk-épil 3 range, supplied with a shaver head and a trimmer cap in addition to the cleaning brush and smart plug. The 20 tweezers remove hair from the root and the Smart Light helps reveal fine hairs.",
  da: 'ماكينة إزالة شعر بسلك من عيلة براون سيلك إبيل 3، ومعاها رأس شيفر وكاب تريمر بالإضافة لفرشة التنظيف والفيشة الذكية. الـ 20 ملقاط بيشيلوا الشعر من الجذور والإضاءة الذكية بتساعد تشوفي الشعيرات الرفيعة.',
  feats: ['20 tweezers|20 ملقاط', 'Includes shaver head and trimmer cap|معاها رأس شيفر وكاب تريمر', 'Smart Light|إضاءة ذكية', 'Corded use only|بسلك فقط'],
  specs: S(['Type', 'النوع', 'Corded epilator', 'ماكينة إزالة شعر بسلك'], ['Tweezers', 'عدد الملاقط', '20'], ['Weight', 'الوزن', '119 g', '119 جم'], ['Dimensions', 'الأبعاد', '104 x 71 x 37 mm', '104 × 71 × 37 مم'],
    ['Voltage', 'الجهد', '100–240 V, 50–60 Hz', '100–240 فولت، 50–60 هرتز'],
    ['Included', 'المرفقات', 'Epilator, shaver head, trimmer cap, cleaning brush, smart plug', 'الماكينة، رأس شيفر، كاب تريمر، فرشة تنظيف، فيشة ذكية']),
  refs: ['https://in.braun.com/en-in/female-hair-removal/epilators/silk-epil-3/silk-epil-3-3-032', 'https://ae.braun.com/en-ae/female-hair-removal/epilators/silk-epil-3/silk-epil-3-3-032'],
  notes: 'Colour (pink per one retailer) not stated. Included items taken from Braun India; confirm for the Egyptian pack.' };

R['BRAUN-SE7041'] = {
  de: "A cordless wet-and-dry epilator from Braun's Silk-épil 7 range with 40 MicroGrip tweezers that catch hairs as short as 0.5 mm. It has Gentle and Power modes, a Smart Light, and a head about 40% wider than earlier models for faster epilation, and can be used in the shower or bath.",
  da: 'ماكينة إزالة شعر لاسلكية من عيلة براون سيلك إبيل 7 بتشتغل جاف أو مع الميه، وفيها 40 ملقاط MicroGrip بتمسك الشعر القصير لحد 0.5 مم. فيها وضعين (هادي وقوي) وإضاءة ذكية ورأس أعرض بنسبة 40% علشان الإزالة تبقى أسرع، وتنفع تستخدميها في الدش أو البانيو.',
  feats: ['40 MicroGrip tweezers|40 ملقاط MicroGrip', 'Catches hairs from 0.5 mm|تمسك الشعر من 0.5 مم', 'Gentle and Power modes|وضع هادي ووضع قوي', 'Wet and dry|جاف أو مع الميه', 'Smart Light|إضاءة ذكية'],
  specs: S(['Type', 'النوع', 'Cordless wet & dry epilator', 'ماكينة إزالة شعر لاسلكية جاف/مبلل'], ['Tweezers', 'عدد الملاقط', '40 MicroGrip', '40 MicroGrip'], ['Battery run time', 'مدة التشغيل', 'Up to 40 min', 'حتى 40 دقيقة'],
    ['Minimum hair length', 'أقل طول للشعر', '0.5 mm', '0.5 مم'], ['Modes', 'الأوضاع', 'Gentle, Power', 'هادي، قوي'], ['Massage cap', 'كاب المساج', 'Included', 'مرفق']),
  refs: ['https://ae.braun.com/en-ae/female-hair-removal/epilators/silk-epil-7/silk-epil-7-7-041', 'https://ca.braun.com/en-ca/female-hair-removal/epilators/silk-epil-7'],
  notes: 'Box contents vary by country (shaver head, trimmer comb, skin contact cap etc.); not itemised.' };

R['BRAUN-MGK3410'] = {
  de: "A 6-in-1 cordless grooming kit from Braun's Series 3. It trims beard and hair from 1 to 21 mm with sliding and fixed combs, and a mini foil shaver handles the finishing. The Ni-MH battery gives up to 50 minutes of cordless use.",
  da: 'طقم تهذيب 6 في 1 لاسلكي من براون سيريس 3. بيقص الدقن والشعر من 1 لـ 21 مم بمشطين متحركين ومشاط ثابتة، وفيه شيفر صغير للتشطيب. بطارية Ni-MH بتديك لحد 50 دقيقة استخدام لاسلكي.',
  feats: ['6-in-1 kit|طقم 6 في 1', 'Cordless, up to 50 min|لاسلكي حتى 50 دقيقة', '1–21 mm cutting range|مدى قص 1–21 مم', 'Mini foil shaver|شيفر صغير'],
  specs: S(['Type', 'النوع', 'Cordless all-in-one trimmer kit', 'طقم تريمر شامل لاسلكي'], ['Number of uses', 'عدد الاستخدامات', '6-in-1', '6 في 1'], ['Battery', 'البطارية', 'Ni-MH', 'Ni-MH'], ['Run time', 'مدة التشغيل', 'Up to 50 min', 'حتى 50 دقيقة'],
    ['Cutting range', 'مدى القص', '1–21 mm', '1–21 مم'], ['Combs (per UK listing)', 'المشاط', 'Sliding beard 3–11 mm, sliding hair 13–21 mm, fixed 1 mm and 2 mm', 'مشط لحية متحرك 3–11 مم، مشط شعر متحرك 13–21 مم، ثابت 1 مم و2 مم'],
    ['Included (per UK listing)', 'المرفقات', 'Trimmer, mini foil shaver, combs, cleaning brush', 'التريمر، شيفر صغير، المشاط، فرشة تنظيف']),
  refs: ['https://ae.braun.com/en-ae/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-3-mgk3410', 'https://www.braunshop.co.uk/p/allinone-trimmers/allinone-trimmer-3/series-3-mgk-3410/14761826/'],
  notes: 'Charging time not verified. Braun UAE lists a different accessory set (case, stand, body trimmer, ear/nose trimmer); confirm the Egyptian pack contents.' };

R['BRAUN-MGK7331'] = {
  de: "A cordless all-in-one grooming kit from Braun's Series 7 with 13 length settings from 0.5 to 21 mm. The AutoSense motor adjusts its power to hair thickness, the Li-Ion battery gives around 100 minutes of runtime, and the trimmer is waterproof so it can be rinsed clean. Attachments cover beard, hair, ears, nose and body.",
  da: 'طقم تهذيب شامل لاسلكي من براون سيريس 7 بـ 13 درجة طول من 0.5 لـ 21 مم. موتور AutoSense بيظبط قوته حسب كثافة الشعر، وبطارية الليثيوم بتشتغل حوالي 100 دقيقة، والجهاز مقاوم للماء فتقدر تغسله. ملحقاته بتغطي الدقن والشعر والودن والمناخير والجسم.',
  feats: ['13 length settings (0.5–21 mm)|13 درجة طول (0.5–21 مم)', 'AutoSense motor|موتور AutoSense', 'Li-Ion, about 100 min|بطارية ليثيوم حوالي 100 دقيقة', 'Waterproof, washable|مقاوم للماء وقابل للغسيل'],
  specs: S(['Type', 'النوع', 'Cordless all-in-one trimmer kit', 'طقم تريمر شامل لاسلكي'], ['Series', 'السلسلة', 'Braun Series 7', 'براون سيريس 7'], ['Length settings', 'درجات الطول', '13 (0.5–21 mm)', '13 (0.5–21 مم)'], ['Battery', 'البطارية', 'Li-Ion', 'ليثيوم أيون'],
    ['Run time', 'مدة التشغيل', 'About 100 min', 'حوالي 100 دقيقة'], ['Water resistance', 'مقاومة الماء', 'Waterproof (rinse under water)', 'مقاوم للماء (يُغسل بالماء)']),
  refs: ['https://in.braun.com/en-in/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-7-mgk7331', 'https://ae.braun.com/en-ae/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-7-mgk7331'],
  notes: 'Runtime ranges 100-120 min across Braun regional pages; kit bundle (10-in-1 vs 11-in-1) and accessories vary by region, so neither is stated.' };

R['BRAUN-MQ5245'] = {
  de: "A MultiQuick 5 Vario hand blender with a stainless steel PowerBell Plus shaft, a thumb-operated dial for 21 variable speeds plus turbo, and the EasyClick system for quick attachment changes. SplashControl helps reduce splashing. It comes with a 1.25 L blending jug, a 350 ml chopper, a whisk, an ice-crush knife and a 600 ml beaker.",
  da: 'خلاط يدوي براون مالتي كويك 5 فاريو بعمود PowerBell Plus من الستانلس ستيل، وعجلة سرعة بالإبهام بـ 21 درجة سرعة متغيرة بالإضافة لزرار تيربو، ونظام EasyClick لتغيير الملحقات بضغطة. تقنية SplashControl بتقلل الرذاذ. ومعاه إبريق خلط 1.25 لتر وقطاعة 350 مل ومضرب وسكينة تكسير الثلج وكوب 600 مل.',
  feats: ['21 variable speeds + turbo|21 سرعة متغيرة + تيربو', 'Stainless steel PowerBell Plus shaft|عمود PowerBell Plus ستانلس ستيل', 'EasyClick attachments|ملحقات EasyClick', 'SplashControl|SplashControl'],
  specs: S(['Type', 'النوع', 'Hand blender', 'خلاط يدوي'], ['Speeds', 'السرعات', '21 variable + turbo', '21 متغيرة + تيربو'], ['Shaft / knife material', 'خامة العمود والسكينة', 'Stainless steel', 'ستانلس ستيل'], ['Cord length', 'طول السلك', '1.2 m', '1.2 م'],
    ['Included', 'المرفقات', '1.25 L jug (MQ 40), 350 ml chopper (MQ 20), whisk (MQ 10), ice-crush knife, 600 ml beaker', 'إبريق 1.25 لتر، قطاعة 350 مل، مضرب، سكينة تكسير ثلج، كوب 600 مل'], ['Dishwasher-safe parts', 'أجزاء تُغسل في غسالة الأطباق', 'Yes (see instructions)', 'نعم (راجع التعليمات)']),
  refs: ['https://www.braunhousehold.com/en/multiquick-5-vario-hand-blender-mq-5245-wh/p/4191-MQ5245WH'],
  notes: 'Braun lists 1000 W on the product page but 750 W on another table, so wattage is not stated. Listing is MQ 5245 WH; confirm the colour supplied.' };

R['BRAUN-MQ9187'] = {
  de: "A MultiQuick 9 hand blender kit from Braun built around the EasyClick Plus attachment system and an ACTIVEBlade PowerBell Plus stainless steel shaft. The kit adds accessories such as a beaker, a chopper and a set of food-processor discs, and its parts are dishwasher safe. The exact accessory set varies by market.",
  da: 'طقم خلاط يدوي براون مالتي كويك 9 مبني على نظام الملحقات EasyClick Plus وعمود ستانلس ستيل ACTIVEBlade PowerBell Plus. الطقم بيضيف ملحقات زي الكوب والقطاعة وأقراص محضّر الطعام، وأجزاؤه تتغسل في غسالة الأطباق. مجموعة الملحقات الفعلية ممكن تختلف حسب السوق.',
  feats: ['EasyClick Plus attachments|ملحقات EasyClick Plus', 'ACTIVEBlade PowerBell Plus shaft|عمود ACTIVEBlade PowerBell Plus', 'Kit with extra attachments|طقم بملحقات إضافية', 'Dishwasher-safe parts|أجزاء تُغسل في غسالة الأطباق'],
  specs: S(['Type', 'النوع', 'Hand blender and food-processor kit', 'خلاط يدوي وطقم محضّر طعام'], ['Series', 'السلسلة', 'MultiQuick 9', 'مالتي كويك 9'], ['Shaft / knife material', 'خامة العمود والسكينة', 'Stainless steel', 'ستانلس ستيل'], ['Cord length', 'طول السلك', '1.2 m', '1.2 م'],
    ['Dishwasher-safe parts', 'أجزاء تُغسل في غسالة الأطباق', 'Yes (see instructions)', 'نعم (راجع التعليمات)']),
  refs: ['https://www.braunhousehold.com/en-gb/p/multiquick-9-multiquick-9-hand-blender-mq-9187xli/HB901-MQ9187XLI.html?pid=0X22111544', 'https://www.braunhousehold.com/en-us/multiquick-9-hand-blender-mq9187xli/p/HB901-MQ9187XL'],
  notes: 'Braun pages disagree on wattage (700/1000/1200 W) and accessory set by region, so neither is stated; the previous "1200 W" claim was removed. Official model is MQ9187XLI (US: XL).' };

module.exports = R;
