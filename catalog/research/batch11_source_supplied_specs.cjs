// Batch 11: close structured-spec gaps using only the exact facts in the client's source rows.
// These are explicitly source-supplied, not independently manufacturer-verified.
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([labelEn, labelAr, valueEn, valueAr]) => [`${labelEn}|${labelAr}`, `${valueEn}|${valueAr ?? valueEn}`]));
const briva = (sku, typeEn, typeAr, rows) => {
  R[sku] = {
    specs: S(['Type', 'النوع', typeEn, typeAr], ...rows),
    notes: 'Specifications below are limited to the client-supplied source name. No manufacturer or authorised-distributor specification sheet was located; do not infer further specifications, accessories, warranty, or regional variant.',
  };
};

R['KENWOOD-JE280'] = {
  specs: S(
    ['Type', 'النوع', 'Electric citrus juicer', 'عصارة حمضيات كهربائية'],
    ['Jug capacity', 'سعة الإبريق', '1 L', '1 لتر'],
    ['Cone rotation', 'دوران المخروط', 'Two-way', 'في الاتجاهين'],
    ['Parts', 'الأجزاء', 'Removable jug, reamer, filter and dust cover', 'إبريق ومخروط وفلتر وغطاء قابلين للفك'],
    ['Cleaning', 'التنظيف', 'Dishwasher-safe removable parts', 'الأجزاء القابلة للفك مناسبة لغسالة الأطباق'],
  ),
  notes: 'Exact model JE280/JE280A corroborated by Egyptian retailer listings. Sources conflict on wattage (40 W vs 60 W), so wattage is deliberately omitted.',
};

briva('BRIVA-BRIVAB500SMOOTHIEBLENDER15LITERCAPACITY', 'Smoothie blender', 'خلاط سموثي', [['Capacity', 'السعة', '1.5 L', '1.5 لتر']]);
briva('BRIVA-BRIVAPROC40COFFEEGRINDERWHITE', 'Coffee grinder', 'مطحنة قهوة', [['Colour', 'اللون', 'White', 'أبيض'], ['Model', 'الموديل', 'Pro C40', 'Pro C40']]);
briva('BRIVA-BRIVABHKM176POWERCHEFFOODPROCESSOR14LITERCAPACITY', 'Food processor', 'محضر طعام', [['Model', 'الموديل', 'BH-KM176 Power Chef', 'BH-KM176 Power Chef'], ['Capacity', 'السعة', '1.4 L', '1.4 لتر']]);
briva('BRIVA-BRIVAGRINDMASTERSTAINLESSSTEELCOFFEEGRINDER', 'Coffee grinder', 'مطحنة قهوة', [['Model', 'الموديل', 'Grind Master', 'Grind Master'], ['Body material', 'الخامة', 'Stainless steel', 'ستانلس ستيل']]);
briva('BRIVA-BRIVA1000WKITCHENPROFOODPROCESSOR35LITERCAPACITY', 'Food processor', 'محضر طعام', [['Power', 'القدرة', '1000 W', '1000 وات'], ['Capacity', 'السعة', '3.5 L', '3.5 لتر']]);
briva('BRIVA-BRIVAMASTER1800STAINLESSSTEELKNEADINGMACHINE7LITERCAPACITY', 'Kneading machine', 'عجانة', [['Model', 'الموديل', 'Master 1800', 'Master 1800'], ['Body material', 'الخامة', 'Stainless steel', 'ستانلس ستيل'], ['Capacity', 'السعة', '7 L', '7 لتر']]);
briva('BRIVA-BRIVA18502200WSTAINLESSSTEELDOUBLELAYERKETTLE17LITERCAPACITY', 'Electric kettle', 'غلاية كهربائية', [['Power', 'القدرة', '1850–2200 W', '1850–2200 وات'], ['Capacity', 'السعة', '1.7 L', '1.7 لتر'], ['Body', 'الهيكل', 'Double-layer stainless steel', 'ستانلس ستيل بطبقتين']]);
briva('BRIVA-BRIVAPROC40COFFEEGRINDERBLACK', 'Coffee grinder', 'مطحنة قهوة', [['Colour', 'اللون', 'Black', 'أسود'], ['Model', 'الموديل', 'Pro C40', 'Pro C40']]);
briva('BRIVA-BRIVABH244HB1200PROBLENDER', 'Blender', 'خلاط', [['Model', 'الموديل', 'BH244 HB1200 Pro', 'BH244 HB1200 Pro']]);
briva('BRIVA-BRIVACLASSICSINGLELOOPBOILERESPRESSOANDCOFFEEMACHINE125LITERCAPACITYBLACK', 'Espresso and coffee machine', 'ماكينة إسبريسو وقهوة', [['Boiler', 'الغلاية', 'Single-loop boiler', 'غلاية بدورة واحدة'], ['Capacity', 'السعة', '1.25 L', '1.25 لتر'], ['Colour', 'اللون', 'Black', 'أسود']]);
briva('BRIVA-BRIVAMOOCAPLUSESPRESSOANDCOFFEEMACHINE13LITERCAPACITY', 'Espresso and coffee machine', 'ماكينة إسبريسو وقهوة', [['Model', 'الموديل', 'Mooca Plus', 'Mooca Plus'], ['Capacity', 'السعة', '1.3 L', '1.3 لتر']]);
briva('BRIVA-BRIVA1800WDIGITALAIRFRYER8LITERCAPACITY', 'Digital air fryer', 'قلاية هوائية ديجيتال', [['Power', 'القدرة', '1800 W', '1800 وات'], ['Capacity', 'السعة', '8 L', '8 لتر']]);
briva('BRIVA-BRIVAPROXL1500KNEADINGMACHINE10LITERCAPACITY', 'Kneading machine', 'عجانة', [['Model', 'الموديل', 'Pro XL 1500', 'Pro XL 1500'], ['Capacity', 'السعة', '10 L', '10 لتر']]);
briva('BRIVA-BRIVABH237HB1200MULTICHEFBLENDER', 'Blender', 'خلاط', [['Model', 'الموديل', 'BH237 HB1200 Multi Chef', 'BH237 HB1200 Multi Chef']]);

module.exports = R;
