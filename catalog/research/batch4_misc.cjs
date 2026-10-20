// Batch 4: Kenwood extras (retail listings, Amazon.eg/Noon/B.TECH), Black+Decker AF700, Braun MQ5200, Briva (2B/B.TECH listings).
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));
const KA = 'Kitchen Appliances';

R['KENWOOD-HFP80'] = { publish: true, cat: [KA, 'Air Fryers'], name_en: 'Kenwood Digital Air Fryer 7 L 1800 W HFP80', name_ar: 'قلاية هوائية ديجيتال كينوود 7 لتر 1800 وات HFP80',
  de: 'A Kenwood digital air fryer with a 7 litre capacity and an 1800 W heating system that circulates hot air rapidly. It has preset cooking programs, a 60-minute timer and temperature control, and comes with a recipe book.',
  da: 'قلاية هوائية ديجيتال من كينوود بسعة 7 لتر وقوة 1800 وات بتدوّر الهوا الساخن بسرعة. فيها برامج طبخ جاهزة ومؤقت 60 دقيقة وتحكم في الحرارة، وبييجي معاها كتاب وصفات.',
  feats: ['7 L capacity|سعة 7 لتر', '1800 W|1800 وات', 'Preset programs|برامج جاهزة', '60-minute timer|مؤقت 60 دقيقة'],
  specs: S(['Type', 'النوع', 'Digital air fryer', 'قلاية هوائية ديجيتال'], ['Capacity', 'السعة', '7 L', '7 لتر'], ['Power', 'القدرة', '1800 W', '1800 وات'], ['Timer', 'المؤقت', '60 min', '60 دقيقة'], ['Included', 'المرفقات', 'Recipe book', 'كتاب وصفات']),
  refs: ['https://www.amazon.eg/-/en/Kenwood-Digital-Fryer-1800W-HFP80-000BK/dp/B0FSLRRYG3'],
  notes: 'Retail code HFP80.000BK (black). Source is retailer listings (no Kenwood page found); number of programs (12 per one listing) and warranty not stated.' };
R['KENWOOD-HFM80'] = { publish: true, cat: [KA, 'Air Fryers'], name_en: 'Kenwood Digital Air Fryer 7 L 1800 W HFM80', name_ar: 'قلاية هوائية ديجيتال كينوود 7 لتر 1800 وات HFM80',
  de: 'A Kenwood digital air fryer with a 7 litre capacity and 1800 W of power, using rapid hot-air circulation. It comes with a recipe book.',
  da: 'قلاية هوائية ديجيتال من كينوود بسعة 7 لتر وقوة 1800 وات بتدوّر الهوا الساخن بسرعة، وبييجي معاها كتاب وصفات.',
  feats: ['7 L capacity|سعة 7 لتر', '1800 W|1800 وات', 'Rapid hot-air circulation|دوران هوا ساخن سريع'],
  specs: S(['Type', 'النوع', 'Digital air fryer', 'قلاية هوائية ديجيتال'], ['Capacity', 'السعة', '7 L', '7 لتر'], ['Power', 'القدرة', '1800 W', '1800 وات'], ['Included', 'المرفقات', 'Recipe book', 'كتاب وصفات']),
  refs: ['https://www.amazon.eg/-/en/Kenwood-Digital-Fryer-1800W-HFP80-000BK/dp/B0FSLRRYG3'],
  notes: 'Retail code HFM80.000SS (silver) from retailer listings only; confirm programs and accessories.' };
R['KENWOOD-SMM01'] = { publish: true, cat: [KA, 'Sandwich Makers'], name_en: 'Kenwood 3-in-1 Sandwich Maker SMM01', name_ar: 'ساندوتش ميكر 3 في 1 كينوود SMM01',
  de: 'A 750 W Kenwood 3-in-1 sandwich maker supplied with three interchangeable removable plates: sandwich maker, grill/griddle and waffle iron.',
  da: 'ساندوتش ميكر 3 في 1 من كينوود بقوة 750 وات، ومعاه ثلاث أطباق بتتغير وتتفك: ساندوتش وجريل وبسكويت وافل.',
  feats: ['3-in-1|3 في 1', '750 W|750 وات', 'Removable plates|أطباق قابلة للفك'],
  specs: S(['Type', 'النوع', '3-in-1 sandwich maker', 'ساندوتش ميكر 3 في 1'], ['Power', 'القدرة', '750 W', '750 وات'], ['Plates', 'الأطباق', 'Sandwich, grill/griddle, waffle', 'ساندوتش، جريل، وافل']),
  refs: ['https://www.amazon.eg/-/en/Kenwood-Sandwich-Maker-Steel-SMM01-AOBK/dp/B08XRRVVVX'],
  notes: 'Retail code SMM01.AOBK (steel/black) from Amazon.eg only.' };
R['KENWOOD-SMM02'] = { publish: true, cat: [KA, 'Sandwich Makers'], name_en: 'Kenwood 3-in-1 Sandwich Maker SMM02', name_ar: 'ساندوتش ميكر 3 في 1 كينوود SMM02',
  de: 'A 750 W Kenwood 3-in-1 sandwich maker with non-stick coated plates that can open flat to work as a griddle.',
  da: 'ساندوتش ميكر 3 في 1 من كينوود بقوة 750 وات، أطباقه بطبقة غير لاصقة وتقدر تتفتح بشكل مسطح علشان تشتغل كجريدل.',
  feats: ['3-in-1|3 في 1', '750 W|750 وات', 'Non-stick plates|أطباق غير لاصقة', 'Opens flat as a griddle|بتتفتح مسطحة كجريدل'],
  specs: S(['Type', 'النوع', '3-in-1 sandwich maker', 'ساندوتش ميكر 3 في 1'], ['Power', 'القدرة', '750 W', '750 وات'], ['Plates', 'الأطباق', 'Non-stick coated', 'بطبقة غير لاصقة']),
  refs: ['https://www.noon.com/egypt-en/3-in-1-sandwich-maker-750-w-smm02-000si-silver-black/N43288940A/p/'],
  notes: 'Retail code SMM02.000SI (silver/black) from Noon/Amazon.eg listings only.' };
R['KENWOOD-BLM45'] = { publish: true, cat: [KA, 'Blenders'], name_en: 'Kenwood Power Blender BLM45', name_ar: 'خلاط كينوود باور BLM45',
  de: 'A 1000 W Kenwood countertop blender with two speeds plus pulse, an ice-crush function and stainless steel blades. Cord storage and non-slip feet are included. Jar type and accessories depend on the exact BLM45 variant supplied.',
  da: 'خلاط كينوود بقوة 1000 وات بسرعتين مع زرار نبض ووظيفة لتكسير الثلج وسكاكين ستانلس ستيل. فيه مكان لتخزين السلك وأرجل مانعة للانزلاق. نوع الإبريق والملحقات بتختلف حسب نسخة BLM45 المتوفرة.',
  feats: ['1000 W|1000 وات', '2 speeds plus pulse|سرعتين مع نبض', 'Ice-crush function|تكسير ثلج', 'Stainless steel blades|سكاكين ستانلس ستيل'],
  specs: S(['Type', 'النوع', 'Countertop blender', 'خلاط مكتبي'], ['Power', 'القدرة', '1000 W', '1000 وات'], ['Speeds', 'السرعات', '2 + pulse', '2 + نبض'], ['Blades', 'السكاكين', 'Stainless steel', 'ستانلس ستيل']),
  refs: ['https://btech.com/en/p/kenwood-blender-blm45-240ss', 'https://btech.com/en/p/kenwood-glass-countertop-blender-with-2-mills-1000w-2-liters-black-blm45-720ss'],
  notes: 'Variant not identified: BLM45.240SS and BLM45.720SS both sold in Egypt with different jar/mill sets and jar size (1.5 L vs 2 L nominal). Jar size and accessories deliberately not stated; confirm exact suffix with client.' };

R['BLACKDECKER-AF700'] = {
  de: 'A Black+Decker digital air fryer rated at 1700 W with an LED touch-control display, a 60-minute timer, 7 preset cooking modes and adjustable temperature from 80 to 200 °C.',
  da: 'قلاية هوائية ديجيتال من بلاك آند ديكر بقوة 1700 وات، بشاشة LED وتحكم باللمس ومؤقت 60 دقيقة و7 أوضاع طبخ جاهزة وحرارة قابلة للضبط من 80 لـ 200 درجة مئوية.',
  feats: ['1700 W|1700 وات', 'LED touch control|تحكم لمس بشاشة LED', '7 presets|7 أوضاع جاهزة', '60-minute timer|مؤقت 60 دقيقة', 'Temperature 80–200 °C|حرارة 80–200 °م'],
  specs: S(['Type', 'النوع', 'Digital air fryer', 'قلاية هوائية ديجيتال'], ['Power', 'القدرة', '1700 W', '1700 وات'], ['Temperature range', 'مدى الحرارة', '80–200 °C', '80–200 °م'], ['Timer', 'المؤقت', '60 min', '60 دقيقة'], ['Presets', 'الأوضاع الجاهزة', '7', '7'], ['Voltage (Egypt listing)', 'الجهد', '220 V, 50 Hz', '220 فولت، 50 هرتز']),
  refs: ['https://btech.com/en/p/black-and-decker-digital-airfryer-4-3l-1700w-af700', 'https://www.amazon.eg/-/en/Black-Decker-Digital-Fryer-AF700/dp/B0F9VS4CBN'],
  notes: 'Egyptian listings show AF700 in both 4.3 L and 5.8 L baskets (and AF700-B5); capacity not stated until the supplied version is confirmed.' };

R['BRAUN-MQ5200'] = {
  de: 'A MultiQuick 5 Vario hand blender with a stainless steel PowerBell shaft, a thumb-operated speed wheel with 21 speeds plus a turbo button, and the EasyClick system for changing attachments. It includes a 600 ml mixing and measuring beaker.',
  da: 'خلاط يدوي براون مالتي كويك 5 فاريو بعمود PowerBell من الستانلس ستيل، وعجلة سرعة بالإبهام بـ 21 سرعة مع زرار تيربو، ونظام EasyClick لتغيير الملحقات. ومعاه كوب خلط وقياس 600 مل.',
  feats: ['21 speeds + turbo|21 سرعة + تيربو', 'Stainless steel PowerBell shaft|عمود PowerBell ستانلس ستيل', 'EasyClick attachments|ملحقات EasyClick', '600 ml beaker|كوب 600 مل'],
  specs: S(['Type', 'النوع', 'Hand blender', 'خلاط يدوي'], ['Speeds', 'السرعات', '21 variable + turbo', '21 متغيرة + تيربو'], ['Shaft / knife material', 'خامة العمود والسكينة', 'Stainless steel', 'ستانلس ستيل'], ['Cord length', 'طول السلك', '1.2 m', '1.2 م'], ['Included', 'المرفقات', '600 ml beaker', 'كوب 600 مل']),
  refs: ['https://www.braunhousehold.com/en/p/multiquick-5-multiquick-5-vario-hand-blender-mq-5200-wh/4191-MQ5200WH.html?pid=0X22111342'],
  notes: 'Braun English spec table says 750 W, German/Portuguese say 1000 W, so wattage not stated. Other bundle accessories not confirmed. Listing is MQ 5200 WH.' };

R['BRIVA-BRIVABARISTASMARTESPRESSOANDCOFFEEMACHINEWITH15BARSILVER'] = {
  de: 'A Briva Barista Smart espresso and coffee machine in silver with a 15 bar pump, a 2.3 litre removable water tank, PID temperature control and a steam wand. Retail listings give a power rating of 1450 W.',
  da: 'ماكينة إسبريسو وقهوة بريفا باريستا سمارت فضي بمضخة 15 بار وخزان مياه 2.3 لتر قابل للفك وتحكم في الحرارة PID وذراع بخار. التجار بيذكروا قوة 1450 وات.',
  feats: ['15 bar pump|مضخة 15 بار', '2.3 L removable tank|خزان 2.3 لتر قابل للفك', 'PID temperature control|تحكم حرارة PID', 'Steam wand|ذراع بخار'],
  specs: S(['Type', 'النوع', 'Espresso and coffee machine', 'ماكينة إسبريسو وقهوة'], ['Pump pressure', 'ضغط المضخة', '15 bar', '15 بار'], ['Water tank', 'خزان المياه', '2.3 L, removable', '2.3 لتر، قابل للفك'], ['Power (retailer)', 'القدرة', '1450 W', '1450 وات'], ['Temperature control', 'التحكم في الحرارة', 'PID', 'PID']),
  refs: ['https://2b.com.eg/en/briva-espresso-machine-barista-smart-silver-87816.html'],
  notes: 'From the 2B Egypt listing (model 87816); no Briva manufacturer page found.' };
R['BRIVA-BRIVABARISTADUALBOILER28LITERCAPACITYDARKGREY'] = {
  de: 'A Briva Barista dual boiler espresso machine with a 2.8 litre capacity and a 15 bar pump. Its dual boilers let it brew espresso and steam at the same time. Retailer listings give a power range of 2550–3050 W.',
  da: 'ماكينة إسبريسو بريفا باريستا بغلايتين بسعة 2.8 لتر ومضخة 15 بار. الغلايتين بيسمحوا تعمل إسبريسو وبخار في نفس الوقت. التجار بيذكروا قوة بين 2550 و3050 وات.',
  feats: ['Dual boiler|غلايتين', '15 bar pump|مضخة 15 بار', 'Espresso and steam at the same time|إسبريسو وبخار في نفس الوقت'],
  specs: S(['Type', 'النوع', 'Dual boiler espresso machine', 'ماكينة إسبريسو بغلايتين'], ['Capacity', 'السعة', '2.8 L', '2.8 لتر'], ['Pump pressure', 'ضغط المضخة', '15 bar', '15 بار'], ['Power (retailer)', 'القدرة', '2550–3050 W', '2550–3050 وات']),
  refs: ['https://btech.com/en/p/briva-barista-dual-boiler-espresso-machine-2-8l-3050w'],
  notes: 'From the B.TECH listing; colour (dark grey) and built-in grinder claims (unverified private seller) not stated.' };

module.exports = R;
