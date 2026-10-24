// Adds only facts shown on the retailer listings recorded in catalog/price-research-2026-10-24.csv (2B Egypt / Amazon.eg titles).
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const S = (k, ke, v, va) => [`${k}|${ke}`, `${v}|${va}`];
const items = {
  'BRIVA-BRIVAPROC40COFFEEGRINDERBLACK': { colour: ['Black', 'أسود', 'in black', 'باللون الأسود'], grinder: true },
  'BRIVA-BRIVAPROC40COFFEEGRINDERWHITE': { colour: ['White', 'أبيض', 'in white', 'باللون الأبيض'], grinder: true },
  'BRIVA-BRIVABHKM176POWERCHEFFOODPROCESSOR14LITERCAPACITY': {
    en: 'A Briva Power Chef food processor (BH-KM176) with a 1.4 litre bowl, 1000 W motor and two speeds.',
    ar: 'محضر طعام بريفا باور شيف (BH-KM176) بوعاء سعة 1.4 لتر وموتور 1000 وات وسرعتين.',
    kf: [['1.4 L bowl', 'وعاء 1.4 لتر'], ['1000 W motor', 'موتور 1000 وات'], ['2 speeds', 'سرعتان']],
    specs: [S('Power', 'القدرة', '1000 W', '1000 وات'), S('Speeds', 'السرعات', '2', '2')],
  },
  'BRIVA-BRIVAMASTER1800STAINLESSSTEELKNEADINGMACHINE7LITERCAPACITY': {
    en: 'A Briva Master 1800 kneading machine with a 7 litre stainless steel bowl and 1800 W motor.',
    ar: 'عجانة بريفا ماستر 1800 بوعاء ستانلس ستيل سعة 7 لتر وموتور 1800 وات.',
    kf: [['7 L stainless steel bowl', 'وعاء ستانلس ستيل 7 لتر'], ['1800 W motor', 'موتور 1800 وات']],
    specs: [S('Power', 'القدرة', '1800 W', '1800 وات')],
  },
  'BRIVA-BRIVAMOOCAPLUSESPRESSOANDCOFFEEMACHINE13LITERCAPACITY': {
    en: 'The Briva Mooca Plus coffee machine with a 1.3 litre water capacity, 1350 W power and a stainless steel finish.',
    ar: 'ماكينة قهوة بريفا موكا بلس بسعة مياه 1.3 لتر وقدرة 1350 وات وتشطيب ستانلس ستيل.',
    kf: [['1.3 L capacity', 'سعة 1.3 لتر'], ['1350 W', '1350 وات'], ['Stainless steel finish', 'تشطيب ستانلس ستيل']],
    specs: [S('Power', 'القدرة', '1350 W', '1350 وات'), S('Finish', 'التشطيب', 'Stainless steel', 'ستانلس ستيل')],
  },
  'BRIVA-BRIVABH237HB1200MULTICHEFBLENDER': {
    en: 'A Briva Multi Chef hand blender (BH237, HB1200 series) rated at 1200 W with two speeds and a stainless steel finish.',
    ar: 'خلاط يد بريفا مالتي شيف (BH237 – سلسلة HB1200) بقدرة 1200 وات وسرعتين وتشطيب ستانلس ستيل.',
    kf: [['1200 W', '1200 وات'], ['2 speeds', 'سرعتان'], ['Stainless steel', 'ستانلس ستيل']],
    specs: [S('Power', 'القدرة', '1200 W', '1200 وات'), S('Speeds', 'السرعات', '2', '2'), S('Type', 'النوع', 'Hand blender', 'خلاط يد')],
  },
  'BRIVA-BRIVABH244HB1200PROBLENDER': {
    en: 'A Briva Pro Multi Chef hand blender (BH244, HB1200 series) rated at 1200 W with two speeds and a stainless steel finish.',
    ar: 'خلاط يد بريفا برو مالتي شيف (BH244 – سلسلة HB1200) بقدرة 1200 وات وسرعتين وتشطيب ستانلس ستيل.',
    kf: [['1200 W', '1200 وات'], ['2 speeds', 'سرعتان'], ['Stainless steel', 'ستانلس ستيل']],
    specs: [S('Power', 'القدرة', '1200 W', '1200 وات'), S('Speeds', 'السرعات', '2', '2'), S('Type', 'النوع', 'Hand blender', 'خلاط يد')],
  },
};
(async () => {
  for (const [sku, it] of Object.entries(items)) {
    const { data: p } = await db.from('products').select('id,specs,specifications').eq('sku', sku).single();
    const specs = { ...(p.specs || {}) };
    let en = it.en, ar = it.ar, kf = it.kf, add = it.specs || [];
    if (it.grinder) {
      const [ce, ca, pe, pa] = it.colour;
      en = `A Briva Pro C40 coffee grinder ${pe} with a 150 W motor and a 75 g bean capacity.`;
      ar = `مطحنة قهوة بريفا برو C40 ${pa} بموتور 150 وات وسعة 75 جرام.`;
      kf = [['150 W motor', 'موتور 150 وات'], ['75 g capacity', 'سعة 75 جرام']];
      add = [S('Power', 'القدرة', '150 W', '150 وات'), S('Capacity', 'السعة', '75 g', '75 جرام')];
    }
    for (const [k, v] of add) specs[k] = v;
    const { error } = await db.from('products').update({ description_en: en, description_ar: ar, short_description_en: en, short_description_ar: ar, key_features: kf.map(([e]) => e), specs, specifications: specs }).eq('id', p.id);
    console.log(sku.slice(0, 40), error ? error.message : 'ok');
  }
})();
