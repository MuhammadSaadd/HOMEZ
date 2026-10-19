// Enrichment for products whose exact model/type is verified. Everything else stays a draft (see source_notes).
// Facts only where retailer/manufacturer listings agree; regional conflicts are left out and noted in `note`.
const PC = 'Personal Care', KA = 'Kitchen Appliances', CM = 'Coffee Machines';
const e = {};
const add = (sku, o) => (e[sku] = o);

add('BRAUN-SE3000', { en: 'Braun Silk-épil 3 Epilator SE3000', ar: 'ماكينة إزالة الشعر براون سيلك إبيل 3 SE3000', cat: [PC, 'Epilators'],
  de: "An epilator from Braun's Silk-épil 3 range with 20 tweezers and a massage roller designed to make epilation more comfortable. The Smart Light helps reveal fine hairs.",
  da: 'ماكينة إزالة شعر من عيلة براون سيلك إبيل 3، فيها 20 ملقاط ورول تدليك علشان الاستخدام يبقى أريح. والإضاءة الذكية بتساعدك تشوفي الشعيرات الرفيعة.',
  feats: ['20 tweezers', 'Massage roller', 'Smart Light'], ref: 'https://uae.sharafdg.com/product/braun-silk-epil-3-epilator-se3000/',
  note: 'Retailers disagree on power source (corded vs battery); not stated. Confirm colour and box contents.' });
add('BRAUN-SE3032', { en: 'Braun Silk-épil 3 Epilator SE3032', ar: 'ماكينة إزالة الشعر براون سيلك إبيل 3 SE3032', cat: [PC, 'Epilators'],
  de: "A compact epilator from Braun's Silk-épil 3 range with 20 tweezers and two speed settings, designed for long-lasting smoothness.",
  da: 'ماكينة إزالة شعر صغيرة وسهلة الحمل من عيلة براون سيلك إبيل 3، فيها 20 ملقاط وسرعتين علشان نعومة تدوم أكتر.',
  feats: ['20 tweezers', 'Two speed settings', 'Compact design'], ref: 'https://uae.sharafdg.com/product/braun-silk%c2%b7epil-3-epilator-se3032/',
  note: 'Listed as the pink edition by one retailer; included accessories vary by listing and are not stated.' });
add('BRAUN-SE7041', { en: 'Braun Silk-épil 7 Epilator SE7041', ar: 'ماكينة إزالة الشعر براون سيلك إبيل 7 SE7041', cat: [PC, 'Epilators'],
  de: "A cordless wet-and-dry epilator from Braun's Silk-épil 7 range with MicroGrip tweezers designed to catch hairs as short as 0.5 mm.",
  da: 'ماكينة إزالة شعر لاسلكية من عيلة براون سيلك إبيل 7 بتشتغل جاف أو مع الميه، وملاقط MicroGrip مصممة تمسك الشعر القصير لحد 0.5 مم.',
  feats: ['Cordless', 'Wet and dry use', 'MicroGrip tweezers', 'Catches hairs from 0.5 mm'], ref: 'https://www.dateks.lv/en/cenas/epilatori/1095353-braun-se7-041-braun-silk-pil-7-epilators',
  note: 'Included accessories vary by listing and are not stated.' });
add('BRAUN-MGK3410', { en: 'Braun All-in-One Trimmer 3 MGK3410', ar: 'ماكينة براون أول إن وان تريمر 3 MGK3410', cat: [PC, 'Grooming Kits'],
  de: 'A 6-in-1 cordless grooming kit for beard, hair and body styling, with a 1–21 mm cutting range and a mini foil shaver for finishing touches.',
  da: 'طقم تهذيب 6 في 1 لاسلكي للدقن والشعر والجسم، بمدى قص من 1 لـ 21 مم ومعاه شيفر صغير للتشطيب.',
  feats: ['6-in-1 kit', 'Cordless', '1–21 mm cutting range', 'Mini foil shaver'], ref: 'https://se.braun.com/en/male-grooming/stylers-and-trimmers/all-in-one-trimmers/all-in-one-trimmer-3-mgk3410',
  note: 'Comb attachments are described differently across sellers; not itemised.' });
add('BRAUN-MGK7331', { en: 'Braun All-in-One Style Kit Series 7 MGK7331', ar: 'طقم براون أول إن وان ستايل كيت 7 MGK7331', cat: [PC, 'Grooming Kits'],
  de: 'A 10-in-1 cordless style kit with 13 length settings from 0.5 to 21 mm and attachments for beard, hair, ears, nose and body. The AutoSense motor adjusts its power to hair thickness.',
  da: 'طقم تهذيب 10 في 1 لاسلكي بـ 13 درجة طول من 0.5 لـ 21 مم، وملحقات للدقن والشعر والودن والمناخير والجسم. موتور AutoSense بيظبط قوته حسب كثافة الشعر.',
  feats: ['10-in-1 kit', '13 length settings (0.5–21 mm)', 'AutoSense motor', 'Washable under water'], ref: 'https://www.lifepharmacy.com/product/brn-all-in-one-trimmer-10in1-styling-kit-mgk7331',
  note: 'Runtime figure (up to 100 min) is from a single retailer listing and is not stated.' });
add('BRAUN-MQ9187', { en: 'Braun MultiQuick 9 Hand Blender Kit MQ9187', ar: 'خلاط يدوي براون مالتي كويك 9 MQ9187', cat: [KA, 'Hand Blenders'],
  de: 'A 1200 W MultiQuick 9 hand blender and food processor kit supplied with extra attachments, including a beaker, whisk, chopper, masher and food processor.',
  da: 'خلاط يدوي براون مالتي كويك 9 بقوة 1200 وات، معاه ملحقات إضافية زي الكوب والمضرب والقطاعة والهراسة ومحضّر الطعام.',
  feats: ['1200 W', 'Hand blender and food processor kit', 'Includes whisk, chopper, masher'], ref: 'https://www.staples.com/product_24680902',
  note: 'Retail listings show the MQ9187XL variant; confirm the regional suffix and attachment list.' });
add('BRAUN-MQ5245', { en: 'Braun MultiQuick 5 Hand Blender MQ5245', ar: 'خلاط يدوي براون مالتي كويك 5 MQ5245', cat: [KA, 'Hand Blenders'],
  de: 'A MultiQuick 5 hand blender with a 1000 W motor and a thumb-operated speed dial with 21 speed settings.',
  da: 'خلاط يدوي براون مالتي كويك 5 بموتور 1000 وات وعجلة سرعة بتتحرك بالإبهام فيها 21 درجة سرعة.',
  feats: ['1000 W', '21 speed settings', 'Thumb speed dial'], ref: 'https://galaxus.at/en/s2/product/braun-mq-5245-wh-multiquick-5-eu-plug-hand-blender-14725441',
  note: 'Listing reviewed is an EU-plug WH version; confirm local variant and accessories.' });
add('BRAUN-MQ5200', { en: 'Braun MultiQuick 5 Vario Hand Blender MQ5200', ar: 'خلاط يدوي براون مالتي كويك 5 فاريو MQ5200', cat: [KA, 'Hand Blenders'],
  de: 'A MultiQuick 5 Vario hand blender from Braun.',
  da: 'خلاط يدوي من براون مالتي كويك 5 فاريو.',
  feats: [], ref: 'https://www.ebay.de/p/2129668435', note: 'Only the product family was confirmed; power, speeds and accessories not verified.' });
add('PHILIPS-QP210', { en: 'Philips OneBlade Replacement Blade QP210', ar: 'شفرة بديلة فيليبس ون بليد QP210', cat: [PC, 'Shavers'],
  de: 'A replacement blade for Philips OneBlade handles, used to trim, edge and shave. Each blade is designed to last up to 4 months at two full shaves per week.',
  da: 'شفرة بديلة لأجهزة فيليبس ون بليد للتشذيب والتحديد والحلاقة. الشفرة الواحدة مصممة تكفي لحد 4 شهور مع حلاقتين كاملتين في الأسبوع.',
  feats: ['Replacement blade for OneBlade handles', 'Trims, edges and shaves', 'Water-resistant'], ref: 'https://www.xmart.jo/en/products/philips-oneblade-replacement-blade-qp210-51',
  note: 'This is a blade only (not a trimmer handle). Confirm pack size and regional suffix (/50 or /51).' });
add('PHILIPS-HC3505', { en: 'Philips Hair Clipper Series 3000 HC3505', ar: 'ماكينة حلاقة شعر فيليبس سيريس 3000 HC3505', cat: [PC, 'Trimmers'],
  de: 'A Series 3000 hair clipper with self-sharpening DualCut blades and 13 length settings from 0.5 mm to 2.3 cm.',
  da: 'ماكينة قص شعر من فيليبس سيريس 3000 بشفرات DualCut بتسن نفسها و13 درجة طول من 0.5 مم لـ 2.3 سم.',
  feats: ['DualCut self-sharpening blades', '13 length settings (0.5 mm – 2.3 cm)'], ref: 'https://icecat.fr/amp/p/vendorName/mpn/desc-44544009.html',
  note: 'Listing reviewed is HC3505/15; confirm the regional suffix.' });
add('PHILIPS-BRE224', { en: 'Philips Satinelle Essential Epilator BRE224', ar: 'ماكينة إزالة الشعر فيليبس ساتينيل إسنشيال BRE224', cat: [PC, 'Epilators'],
  de: 'A compact corded epilator from the Satinelle Essential range with two speed settings and a washable head. It removes hairs as short as 0.5 mm from the root and is intended for dry use.',
  da: 'ماكينة إزالة شعر صغيرة بسلك من ساتينيل إسنشيال، فيها سرعتين ورأس قابل للغسيل. بتشيل الشعر من الجذور لحد 0.5 مم وبتتستخدم على الجاف.',
  feats: ['Corded', 'Two speed settings', 'Washable head', 'Dry use'], ref: 'https://galaxus.nl/en/s6/product/philips-satinelle-essential-bre22400-epilator-1-tweezers-epilator-20638157',
  note: 'Confirm regional suffix and included accessories.' });
add('PHILIPS-NA230', { en: 'Philips Airfryer 2000 Series NA230', ar: 'قلاية هوائية فيليبس سيريس 2000 NA230', cat: [KA, 'Air Fryers'],
  de: "An Airfryer from Philips' 2000 series with a digital touchscreen with preset programs and a cooking window to keep an eye on your food.",
  da: 'قلاية هوائية من فيليبس سيريس 2000 بشاشة لمس رقمية وبرامج جاهزة، وفيها شباك شفاف تتابع بيه الأكل.',
  feats: ['Digital touchscreen with preset programs', 'Cooking window'], ref: 'https://www.home-appliances.philips/gb/en/p/NA230_09',
  note: 'Capacity and wattage differ between regional listings (6.2 L/1700 W vs 4.2 L/1500 W), so they are not stated. Confirm suffix.' });
add('BABYLESS-6709DE', { en: 'BaByliss Smooth Pro Hair Dryer 6709DE', ar: 'سشوار بيبيليس سموث برو 6709DE', cat: [PC, 'Hair Dryers'], brand: 'BaByliss',
  de: 'A 2100 W hair dryer with two heat and two speed settings, a cold air button, a diffuser and an ultra-thin concentrator nozzle.',
  da: 'سشوار بقوة 2100 وات، فيه درجتين حرارة وسرعتين وزرار هوا بارد، ومعاه ديفيوزر وفوهة تركيز رفيعة.',
  feats: ['2100 W', '2 heat / 2 speed settings', 'Cold air button', 'Diffuser and concentrator nozzle'], ref: 'https://www.notino.co.uk/babyliss/smooth-pro-6709de-hair-dryer/',
  note: 'Warranty terms differ across sellers; not stated.' });
const dl = (code, series, suf, ar) => add('DELONGHI-' + code + suf, { en: `De'Longhi Dedica ${series} ${code}.${suf}`, ar: `ماكينة إسبريسو ديلونجي ديديكا ${ar} ${code}.${suf}`, cat: [CM, 'Espresso Machines'], brand: "De'Longhi",
  de: `A compact manual espresso machine from De'Longhi's Dedica ${series} range, model ${code}.${suf}.`,
  da: `ماكينة إسبريسو مانيوال صغيرة الحجم من ديلونجي ديديكا ${ar}، موديل ${code}.${suf}.`,
  feats: [], ref: 'https://tomscoffeecorner.com/delonghi-dedica-ec680-ec685-ec785-ec885-whats-the-difference/',
  note: `Model family confirmed; the colour for suffix ".${suf}" and exact specifications are not confirmed, so none are stated.` });
['M', 'GR', 'W', 'PK'].forEach((s) => dl('EC890', 'Duo', s, 'ديو'));
['BG', 'GY', 'M'].forEach((s) => dl('EC885', 'Arte', s, 'آرتي'));
['M', 'BK', 'R'].forEach((s) => dl('EC685', 'Style', s, 'ستايل'));
add('KENWOOD-FDP65880', { en: 'Kenwood MultiPro Express Food Processor FDP65.880', ar: 'محضّر طعام كينوود مالتي برو إكسبريس FDP65.880', cat: [KA, 'Food Processors'],
  de: 'A MultiPro Express food processor with a 1000 W motor, two speeds plus pulse, and a blender jug among its attachments.',
  da: 'محضّر طعام كينوود مالتي برو إكسبريس بموتور 1000 وات وسرعتين مع زرار نبض، ومعاه إبريق خلاط ضمن الملحقات.',
  feats: ['1000 W motor', '2 speeds plus pulse', 'Includes blender jug'], ref: 'https://www.carrefouruae.com/mafuae/en/food-processor/kenwood-food-processor-fdp65-880si/p/1790180',
  note: 'Bowl capacity differs between listings (3 L vs 2.1 L), so it is not stated. Retail code is FDP65.880SI (silver).' });
add('KENWOOD-FDP65750', { en: 'Kenwood MultiPro Express Food Processor FDP65.750', ar: 'محضّر طعام كينوود مالتي برو إكسبريس FDP65.750', cat: [KA, 'Food Processors'],
  de: 'A compact MultiPro Express food processor with a 1000 W motor, a 3 L bowl, two speeds plus pulse, and a 1.5 L blender among its attachments.',
  da: 'محضّر طعام صغير الحجم من كينوود مالتي برو إكسبريس بموتور 1000 وات وسعة 3 لتر وسرعتين مع زرار نبض، ومعاه خلاط 1.5 لتر ضمن الملحقات.',
  feats: ['1000 W motor', '3 L bowl', '2 speeds plus pulse', '1.5 L blender included'], ref: 'https://btech.com/en/p/kenwood-food-processor-fdp65750wh',
  note: 'Retail code is FDP65.750WH (white). Warranty terms differ by seller; not stated.' });
add('KENWOOD-JE280', { en: 'Kenwood Citrus Juicer JE280', ar: 'عصارة حمضيات كينوود JE280', cat: [KA, 'Juicers'],
  de: 'An electric citrus juicer with a 1 litre jug and a two-way rotating cone. The reamer, filter, dust cover and jug are dishwasher safe.',
  da: 'عصارة حمضيات كهربائية بإبريق سعة 1 لتر ومخروط بيلف في الاتجاهين. المخروط والفلتر والغطاء والإبريق ينفع يتغسلوا في غسالة الأطباق.',
  feats: ['1 L jug', 'Two-way rotating cone', 'Dishwasher-safe parts'], ref: 'https://www.elryan.com/en/kenwood-je280a-citrus-juicer-1l-40w-white-2029363.html',
  note: 'Most listings say 40 W (one says 60 W); wattage not stated. Retail code JE280A.' });
add('BLACKDECKER-AF700', { en: 'Black+Decker Digital Air Fryer AF700', ar: 'قلاية هوائية ديجيتال بلاك آند ديكر AF700', cat: [KA, 'Air Fryers'], brand: 'Black+Decker',
  de: 'A digital air fryer rated at 1700 W with a digital display and timer and temperature control from 80 to 200 °C.',
  da: 'قلاية هوائية ديجيتال بقوة 1700 وات، بشاشة رقمية ومؤقت وتحكم في الحرارة من 80 لـ 200 درجة مئوية.',
  feats: ['1700 W', 'Digital display with timer', 'Temperature control 80–200 °C'], ref: 'https://btech.com/en/p/black-decker-aerofry-digital-air-fryer-5-8-liter-1700-watt-black-af700',
  note: 'Egyptian listings show 4.3 L and 5.8 L versions; capacity not stated. Confirm which version is supplied.' });

// Briva: names are the client's own source text (no external verification); descriptions repeat only what the name states.
const briva = [
  ['BRIVA-BRIVAB500SMOOTHIEBLENDER15LITERCAPACITY', 'Briva B500 Smoothie Blender, 1.5 Liter Capacity', 'خلاط سموثي بريفا B500 – سعة 1.5 لتر', KA, 'Blenders', 'A smoothie blender with a 1.5 liter capacity.', 'خلاط سموثي بسعة 1.5 لتر.'],
  ['BRIVA-BRIVAPROC40COFFEEGRINDERWHITE', 'Briva Pro C40 Coffee Grinder, White', 'مطحنة قهوة بريفا برو C40 – أبيض', CM, 'Coffee Grinders', 'A coffee grinder in white.', 'مطحنة قهوة باللون الأبيض.'],
  ['BRIVA-BRIVABHKM176POWERCHEFFOODPROCESSOR14LITERCAPACITY', 'Briva BH-KM176 Power Chef Food Processor, 1.4 Liter Capacity', 'محضّر طعام بريفا باور شيف BH-KM176 – سعة 1.4 لتر', KA, 'Food Processors', 'A food processor with a 1.4 liter capacity.', 'محضّر طعام بسعة 1.4 لتر.'],
  ['BRIVA-BRIVAGRINDMASTERSTAINLESSSTEELCOFFEEGRINDER', 'Briva Grind Master Stainless Steel Coffee Grinder', 'مطحنة قهوة بريفا جراند ماستر ستانلس ستيل', CM, 'Coffee Grinders', 'A stainless steel coffee grinder.', 'مطحنة قهوة من الستانلس ستيل.'],
  ['BRIVA-BRIVA1000WKITCHENPROFOODPROCESSOR35LITERCAPACITY', 'Briva 1000W Kitchen Pro Food Processor, 3.5 Liter Capacity', 'محضّر طعام بريفا كيتشن برو 1000 وات – سعة 3.5 لتر', KA, 'Food Processors', 'A 1000 W food processor with a 3.5 liter capacity.', 'محضّر طعام بقوة 1000 وات وسعة 3.5 لتر.'],
  ['BRIVA-BRIVAMASTER1800STAINLESSSTEELKNEADINGMACHINE7LITERCAPACITY', 'Briva Master 1800 Stainless Steel Kneading Machine, 7 Liter Capacity', 'عجانة بريفا ماستر 1800 ستانلس ستيل – سعة 7 لتر', KA, 'Kitchen Machines', 'A stainless steel kneading machine with a 7 liter capacity.', 'عجانة من الستانلس ستيل بسعة 7 لتر.'],
  ['BRIVA-BRIVA18502200WSTAINLESSSTEELDOUBLELAYERKETTLE17LITERCAPACITY', 'Briva 1850–2200W Stainless Steel Double-Layer Kettle, 1.7 Liter Capacity', 'غلاية بريفا ستانلس ستيل بطبقتين 1850–2200 وات – سعة 1.7 لتر', KA, 'Kettles', 'A double-layer stainless steel kettle rated at 1850–2200 W with a 1.7 liter capacity.', 'غلاية ستانلس ستيل بطبقتين بقوة 1850–2200 وات وسعة 1.7 لتر.'],
  ['BRIVA-BRIVAPROC40COFFEEGRINDERBLACK', 'Briva Pro C40 Coffee Grinder, Black', 'مطحنة قهوة بريفا برو C40 – أسود', CM, 'Coffee Grinders', 'A coffee grinder in black.', 'مطحنة قهوة باللون الأسود.'],
  ['BRIVA-BRIVABARISTASMARTESPRESSOANDCOFFEEMACHINEWITH15BARSILVER', 'Briva Barista Smart Espresso and Coffee Machine with 15 Bar, Silver', 'ماكينة إسبريسو وقهوة بريفا باريستا سمارت 15 بار – فضي', CM, 'Espresso Machines', 'An espresso and coffee machine with 15 bar pressure, in silver.', 'ماكينة إسبريسو وقهوة بضغط 15 بار باللون الفضي.'],
  ['BRIVA-BRIVABH244HB1200PROBLENDER', 'Briva BH244 HB1200 Pro Blender', 'خلاط بريفا برو BH244 HB1200', KA, 'Blenders', 'A Pro blender, model BH244 HB1200.', 'خلاط برو موديل BH244 HB1200.'],
  ['BRIVA-BRIVABARISTADUALBOILER28LITERCAPACITYDARKGREY', 'Briva Barista Dual Boiler, 2.8 Liter Capacity, Dark Grey', 'ماكينة بريفا باريستا دوبل بويلر – سعة 2.8 لتر – رمادي غامق', CM, 'Espresso Machines', 'A dual boiler coffee machine with a 2.8 liter capacity, in dark grey.', 'ماكينة قهوة بغلايتين بسعة 2.8 لتر باللون الرمادي الغامق.'],
  ['BRIVA-BRIVACLASSICSINGLELOOPBOILERESPRESSOANDCOFFEEMACHINE125LITERCAPACITYBLACK', 'Briva Classic Single Loop Boiler Espresso and Coffee Machine, 1.25 Liter Capacity, Black', 'ماكينة إسبريسو وقهوة بريفا كلاسيك – سعة 1.25 لتر – أسود', CM, 'Espresso Machines', 'A single loop boiler espresso and coffee machine with a 1.25 liter capacity, in black.', 'ماكينة إسبريسو وقهوة بغلاية واحدة بسعة 1.25 لتر باللون الأسود.'],
  ['BRIVA-BRIVAMOOCAPLUSESPRESSOANDCOFFEEMACHINE13LITERCAPACITY', 'Briva Mooca Plus Espresso and Coffee Machine, 1.3 Liter Capacity', 'ماكينة إسبريسو وقهوة بريفا موكا بلس – سعة 1.3 لتر', CM, 'Espresso Machines', 'An espresso and coffee machine with a 1.3 liter capacity.', 'ماكينة إسبريسو وقهوة بسعة 1.3 لتر.'],
  ['BRIVA-BRIVA1800WDIGITALAIRFRYER8LITERCAPACITY', 'Briva 1800W Digital Air Fryer, 8 Liter Capacity', 'قلاية هوائية ديجيتال بريفا 1800 وات – سعة 8 لتر', KA, 'Air Fryers', 'A digital air fryer rated at 1800 W with an 8 liter capacity.', 'قلاية هوائية ديجيتال بقوة 1800 وات وسعة 8 لتر.'],
  ['BRIVA-BRIVAPROXL1500KNEADINGMACHINE10LITERCAPACITY', 'Briva Pro XL 1500 Kneading Machine, 10 Liter Capacity', 'عجانة بريفا برو XL 1500 – سعة 10 لتر', KA, 'Kitchen Machines', 'A kneading machine with a 10 liter capacity.', 'عجانة بسعة 10 لتر.'],
  ['BRIVA-BRIVABH237HB1200MULTICHEFBLENDER', 'Briva BH237 HB1200 Multi Chef Blender', 'خلاط بريفا مالتي شيف BH237 HB1200', KA, 'Blenders', 'A Multi Chef blender, model BH237 HB1200.', 'خلاط مالتي شيف موديل BH237 HB1200.'],
];
briva.forEach(([sku, en, ar, p, c, de, da]) => add(sku, { en, ar, cat: [p, c], brand: 'Briva', de, da, feats: [], ref: null,
  note: "Name and specifications are the client's own source text; no external verification yet." }));
module.exports = e;
