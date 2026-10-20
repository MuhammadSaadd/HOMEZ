// Batch 3: De'Longhi Dedica (delonghi.com regional pages), Kenwood MultiPro Express (kenwoodworld.com), BaByliss 6709DE.
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve ?? ''}|${va ?? ve}`]));
// Colour per suffix only where a De'Longhi/retailer page confirms it.
const COL = { M: ['Metal', 'ميتال'], GR: ['Green', 'أخضر'], PK: ['Pink', 'وردي'], BK: ['Black', 'أسود'], R: ['Red', 'أحمر'], GY: ['Grey', 'رمادي'], BG: ['Beige', 'بيج'] };

const line = {
  EC890: { en: 'Dedica Duo', ar: 'ديديكا ديو', refs: ['https://www.delonghi.com/en-gb/p/dedica-duo-dedica-duo-manual-coffee-maker-ec890.m/EC890.M.html?pid=0132106351'],
    de: (c) => `A compact manual espresso machine from De'Longhi's Dedica Duo range${c ? ` in ${c[0].toLowerCase()}` : ''}. It uses a 15 bar pump and a Thermoblock heating system, is only about 15 cm wide, and has touch controls with an icon and LED display.`,
    da: (c) => `ماكينة إسبريسو مانيوال صغيرة الحجم من ديلونجي ديديكا ديو${c ? ` باللون ${c[1]}` : ''}. بتشتغل بمضخة 15 بار ونظام تسخين Thermoblock، وعرضها حوالي 15 سم بس، وفيها تحكم باللمس بشاشة أيقونات وLED.`,
    feats: ['15 bar pump|مضخة 15 بار', 'Thermoblock heating|تسخين Thermoblock', 'About 15 cm wide|عرض حوالي 15 سم', 'Touch controls|تحكم باللمس'],
    specs: (s) => S(['Type', 'النوع', 'Manual espresso machine (pump)', 'ماكينة إسبريسو مانيوال (مضخة)'], ['Range', 'الطراز', "De'Longhi Dedica Duo", 'ديلونجي ديديكا ديو'], ['Pump pressure', 'ضغط المضخة', '15 bar', '15 بار'], ['Heating system', 'نظام التسخين', 'Thermoblock', 'Thermoblock'],
      ['Water tank', 'خزان المياه', 'About 1.1 L', 'حوالي 1.1 لتر'], ['Weight', 'الوزن', 'About 4.7 kg', 'حوالي 4.7 كجم'], ['Voltage (220–240 V models)', 'الجهد', '220–240 V', '220–240 فولت']) },
  EC885: { en: 'Dedica Arte', ar: 'ديديكا آرتي', refs: ['https://www.delonghi.com/en-au/ec885-m-dedica-arte-manual-coffee-machine/p/EC885.M'],
    de: (c) => `A manual espresso machine from De'Longhi's Dedica Arte range${c ? ` in ${c[0].toLowerCase()}` : ''}, with a 15 bar pump and Thermoblock heating. It has a steam wand for milk, a removable 1.1 L water tank with level indicator, and comes with a tamper. Maximum cup height is 120 mm.`,
    da: (c) => `ماكينة إسبريسو مانيوال من ديلونجي ديديكا آرتي${c ? ` باللون ${c[1]}` : ''}، بمضخة 15 بار وتسخين Thermoblock. فيها ذراع بخار للّبن وخزان مياه 1.1 لتر قابل للفك بمؤشر مستوى، ومعاها تامبر. أقصى ارتفاع للكوب 120 مم.`,
    feats: ['15 bar pump|مضخة 15 بار', 'Thermoblock heating|تسخين Thermoblock', 'Steam wand for milk|ذراع بخار للّبن', 'Includes tamper|معاها تامبر'],
    specs: (s) => S(['Type', 'النوع', 'Manual espresso machine (pump)', 'ماكينة إسبريسو مانيوال (مضخة)'], ['Range', 'الطراز', "De'Longhi Dedica Arte", 'ديلونجي ديديكا آرتي'], ['Pump pressure', 'ضغط المضخة', '15 bar', '15 بار'], ['Heating system', 'نظام التسخين', 'Thermoblock', 'Thermoblock'],
      ['Power (220–240 V models)', 'القدرة', '1300 W', '1300 وات'], ['Water tank', 'خزان المياه', '1.1 L, removable', '1.1 لتر، قابل للفك'], ['Dimensions', 'الأبعاد', '149 x 330 x 305 mm', '149 × 330 × 305 مم'], ['Weight', 'الوزن', 'About 4.4 kg', 'حوالي 4.4 كجم'], ['Max cup height', 'أقصى ارتفاع للكوب', '120 mm', '120 مم']) },
  EC685: { en: 'Dedica Style', ar: 'ديديكا ستايل', refs: ['https://www.delonghi.com/en/p/dedica-manual-espresso-makers-dedica-style-manual-coffee-maker-ec685.m/EC685.M.html?pid=0132106138'],
    de: (c) => `A slim manual espresso machine from De'Longhi's Dedica Style range${c ? ` in ${c[0].toLowerCase()}` : ''}, with a 15 bar pump and Thermoblock heating. It has a removable 1.1 L water tank with level indicator, a removable drip tray and an adjustable cappuccino system for steaming milk. Maximum cup height is 120 mm.`,
    da: (c) => `ماكينة إسبريسو مانيوال نحيفة من ديلونجي ديديكا ستايل${c ? ` باللون ${c[1]}` : ''}، بمضخة 15 بار وتسخين Thermoblock. فيها خزان مياه 1.1 لتر قابل للفك بمؤشر مستوى، وصينية تنقيط بتتفك، ونظام كابتشينو قابل للضبط لبخّ اللبن. أقصى ارتفاع للكوب 120 مم.`,
    feats: ['15 bar pump|مضخة 15 بار', 'Thermoblock heating|تسخين Thermoblock', 'Adjustable cappuccino system|نظام كابتشينو قابل للضبط', 'Slim design|تصميم نحيف'],
    specs: (s) => S(['Type', 'النوع', 'Manual espresso machine (pump)', 'ماكينة إسبريسو مانيوال (مضخة)'], ['Range', 'الطراز', "De'Longhi Dedica Style", 'ديلونجي ديديكا ستايل'], ['Pump pressure', 'ضغط المضخة', '15 bar', '15 بار'], ['Heating system', 'نظام التسخين', 'Thermoblock', 'Thermoblock'],
      ['Power (most 220–240 V models)', 'القدرة', '1300 W', '1300 وات'], ['Water tank', 'خزان المياه', '1.1 L, removable', '1.1 لتر، قابل للفك'], ['Dimensions', 'الأبعاد', '149 x 330 x 305 mm', '149 × 330 × 305 مم'], ['Weight', 'الوزن', 'About 4.2 kg', 'حوالي 4.2 كجم'], ['Max cup height', 'أقصى ارتفاع للكوب', '120 mm', '120 مم']) },
};
for (const [code, sufs] of [['EC890', ['M', 'GR', 'W', 'PK']], ['EC885', ['BG', 'GY', 'M']], ['EC685', ['M', 'BK', 'R']]]) {
  const L = line[code];
  for (const s of sufs) {
    const c = COL[s] || null;
    const colEn = c ? `, ${c[0]}` : '';
    R[`DELONGHI-${code}${s}`] = {
      name_en: `De'Longhi ${L.en} ${code}.${s}${colEn}`, name_ar: `ماكينة إسبريسو ديلونجي ${L.ar} ${code}.${s}${c ? ` – ${c[1]}` : ''}`,
      de: L.de(c), da: L.da(c), feats: L.feats, specs: L.specs(), refs: L.refs,
      notes: `Specs from De'Longhi regional pages (power/tank differ slightly by market). ${c ? `Colour for .${s} confirmed on a De'Longhi/retailer page.` : `Colour for suffix .${s} not confirmed, so not stated.`} Confirm supplied accessories for Egypt.` };
  }
}

const fdp = (code, suf, color, extraEn, extraAr, feats, accEn, accAr) => ({
  name_en: `Kenwood MultiPro Express Food Processor FDP65.${code}${suf}`, name_ar: `محضّر طعام كينوود مالتي برو إكسبريس FDP65.${code}${suf}`,
  de: `A MultiPro Express food processor from Kenwood with a 1000 W motor, two speeds plus pulse, and a 1.5 L blender jug. ${extraEn}`,
  da: `محضّر طعام كينوود مالتي برو إكسبريس بموتور 1000 وات، وسرعتين مع زرار نبض، وإبريق خلاط 1.5 لتر. ${extraAr}`,
  feats,
  specs: S(['Type', 'النوع', 'Food processor', 'محضّر طعام'], ['Range', 'الطراز', 'Kenwood MultiPro Express', 'كينوود مالتي برو إكسبريس'], ['Motor', 'الموتور', '1000 W', '1000 وات'], ['Speeds', 'السرعات', '2 + pulse', '2 + نبض'],
    ['Blender jug', 'إبريق الخلاط', '1.5 L', '1.5 لتر'], ['Dimensions', 'الأبعاد', 'About 24 x 22 x 40 cm', 'حوالي 24 × 22 × 40 سم'], ['Attachments (per retailer, vary by model)', 'الملحقات', accEn, accAr]),
  refs: ['https://www.kenwoodworld.com/en-au/p/multipro-express-multipro-express-food-processor-fdp65.740wh/FDP65.740WH.html?pid=0W22010086'],
  notes: `Family specs (1000 W, 2 speeds + pulse, 1.5 L blender) from Kenwood regional pages; attachment list is from retailer listings and varies by model/market. Retail code FDP65.${code}${suf} (${color}); bowl capacity is not stated: Kenwood regional pages say 3 L but Egyptian listings give 3 L, 2.1 L or 1.5 L for these codes.` });
R['KENWOOD-FDP65880'] = fdp('880', 'SI', 'silver', 'The attachments include a chopping blade and slicing and grating discs, and most are dishwasher safe.', 'الملحقات بتشمل سكينة تقطيع وأقراص تقطيع وبشر، ومعظمها يتغسل في غسالة الأطباق.',
  ['1000 W motor|موتور 1000 وات', '2 speeds plus pulse|سرعتين مع نبض', '1.5 L blender jug|إبريق خلاط 1.5 لتر'], 'Chopping blade, slicing/grating discs, blender jug', 'سكينة تقطيع، أقراص تقطيع وبشر، إبريق خلاط');
R['KENWOOD-FDP65750'] = fdp('750', 'WH', 'white', 'Attachments listed by retailers include a micro-serrated knife blade, 2 mm and 4 mm slicing/grating discs, an extra-fine grating disc, a multi-mill, a citrus press, a 2-in-1 baking tool and a spatula.', 'الملحقات حسب التجار بتشمل سكينة مسننة دقيقة وأقراص تقطيع وبشر 2 و4 مم وقرص بشر ناعم وطاحونة متعددة وعصارة حمضيات وأداة خبز 2 في 1 وملعقة.',
  ['1000 W motor|موتور 1000 وات', '2 speeds plus pulse|سرعتين مع نبض', 'Includes citrus press and multi-mill|معاه عصارة حمضيات وطاحونة'], 'Micro-serrated knife, 2/4 mm slicing-grating discs, extra-fine grating disc, multi-mill, citrus press, baking tool, spatula', 'سكينة مسننة، أقراص تقطيع وبشر 2/4 مم، قرص بشر ناعم، طاحونة، عصارة حمضيات، أداة خبز، ملعقة');

R['BABYLESS-6709DE'] = {
  name_en: 'BaByliss Smooth Pro Hair Dryer 6709DE',
  de: 'A 2100 W BaByliss Smooth Pro hair dryer with two heat settings, two speed settings and a cool-air button. It comes with a diffuser and an ultra-thin concentrator nozzle.',
  da: 'سشوار بيبيليس سموث برو بقوة 2100 وات، بدرجتين حرارة وسرعتين وزرار هوا بارد. ومعاه ديفيوزر وفوهة تركيز رفيعة جدًا.',
  feats: ['2100 W|2100 وات', '2 heat / 2 speed settings|درجتين حرارة وسرعتين', 'Cool air button|زرار هوا بارد', 'Diffuser and concentrator nozzle|ديفيوزر وفوهة تركيز'],
  specs: S(['Type', 'النوع', 'Hair dryer', 'سشوار'], ['Power', 'القدرة', '2100 W', '2100 وات'], ['Heat / speed settings', 'درجات الحرارة / السرعات', '2 / 2 + cool air', '2 / 2 + هوا بارد'], ['Attachments', 'الملحقات', 'Diffuser, ultra-thin concentrator nozzle', 'ديفيوزر، فوهة تركيز رفيعة']),
  refs: ['https://www.notino.co.uk/babyliss/smooth-pro-6709de-hair-dryer/', 'https://www.babyliss.com/on/demandware.static/-/Sites-ml-babyliss-Library/en_GB/v1701797434854/information-booklets/5910U_IB.pdf'],
  notes: 'No BaByliss spec page for 6709DE found; values are from retailer listings and are consistent with the 6709U family manual (3 positions incl. cool, 2 speeds). Cord length/weight/warranty disagree across sellers and are not stated. The "DE" suffix may be a regional version.' };

module.exports = R;
