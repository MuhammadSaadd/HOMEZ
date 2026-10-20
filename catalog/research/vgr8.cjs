// VGR batch 8: hair dryers / stylers (Egyptian retailer listings). See _vgr_lib.cjs.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-401', 'dryer', {
  de: 'A VGR professional hair dryer with a high-speed BLDC motor (up to 110,000 RPM), negative-ion technology, an LED display and many heat and speed levels. Amazon.eg lists three magnetic attachments (a concentrator, a styling concentrator and a diffuser), a cool-shot button and a detachable rear cover for cleaning.',
  da: 'سشوار احترافي من في جي آر بموتور BLDC عالي السرعة (حتى 110,000 لفة في الدقيقة) وتقنية الأيونات السالبة وشاشة LED ومستويات كتير للحرارة والسرعة. أمازون مصر بيذكر ثلاث ملحقات مغناطيسية (فوهة تركيز وفوهة تصفيف وديفيوزر) وزرار هوا بارد وغطاء خلفي قابل للفك للتنظيف.',
  feats: [['BLDC motor up to 110,000 RPM', 'موتور BLDC حتى 110,000 لفة'], ['Negative-ion technology', 'تقنية الأيونات السالبة'], ['LED display', 'شاشة LED'], ['Magnetic attachments and cool shot', 'ملحقات مغناطيسية وهوا بارد']],
  specs: [['Motor', 'الموتور', 'BLDC, up to 110,000 RPM', 'BLDC، حتى 110,000 لفة/دقيقة'], ['Heat/speed levels', 'مستويات الحرارة/السرعة', '40 (per Amazon.eg / Jumia)', '40 (حسب أمازون/جوميا)'], ['Ions', 'الأيونات', 'Negative-ion technology', 'تقنية الأيونات السالبة'], ['Attachments', 'الملحقات', 'Concentrator, styling concentrator, diffuser (magnetic)', 'فوهة تركيز، فوهة تصفيف، ديفيوزر (مغناطيسية)']],
  refs: [AM + 'VGR-Professional-70000-110000-Temperature-Display/dp/B0FC5YQFXQ', 'https://www.noon.com/egypt-ar/vgr-v-401-professional-hair-dryer-red/N70159683V/p/', 'https://www.jumia.com.eg/ar/vgr-v-401-professional-hair-dryer-110000-rpm-bldc-motor-40-heat-and-speed-settings-and-negative-ion-technology-for-superior-protection-black-133825868.html'], note: 'Wattage conflicts (1400 W vs 1900 W) and a 2-heat-setting listing also uses V-401, so wattage is not stated. Colours vary (red, black).' });

v(R, 'V-495', 'styler', {
  de: 'A VGR professional 4-in-1 hot-air styling brush rated at 1200 W, with a concentrator, a rotating brush, and straightening and curling attachments.',
  da: 'فرشة تصفيف هوا ساخن احترافية 4 في 1 من في جي آر بقوة 1200 وات، ومعاها فوهة تركيز وفرشة دوّارة وملحقات للفرد والتجعيد.',
  feats: [['4-in-1 hot-air styler', 'مصفف هوا ساخن 4 في 1'], ['1200 W', '1200 وات'], ['Rotating brush, straightening and curling attachments', 'فرشة دوّارة وملحقات فرد وتجعيد']],
  specs: [['Power', 'القدرة', '1200 W', '1200 وات'], ['Attachments', 'الملحقات', 'Concentrator, rotating brush, straightening and curling attachments', 'فوهة تركيز، فرشة دوّارة، ملحقات فرد وتجعيد']],
  refs: ['https://www.jumia.com.eg/ar/vgr-v-495-professional-4-in-1-hot-air-hair-styling-brush-1200w-134427992.html'], note: 'Jumia title match plus Amazon.eg search snippets; no detailed spec sheet. Colours vary (green/black, gold/black).' });

v(R, 'V-465', 'dryer', {
  de: 'A VGR professional salon-series hair dryer with a metal body and an AC motor rated between 2000 and 2400 W. It has three heat levels, two speed settings and a separate cool-shot button, and comes with a styling nozzle, a concentrator nozzle and a detachable rear cover, with overheating protection.',
  da: 'سشوار احترافي من في جي آر سلسلة الصالونات بجسم معدن وموتور AC بقوة بين 2000 و2400 وات. فيه ثلاث درجات حرارة وسرعتين وزرار هوا بارد منفصل، ومعاه فوهة تصفيف وفوهة تركيز وغطاء خلفي قابل للفك وحماية من السخونة الزائدة.',
  feats: [['2000–2400 W AC motor', 'موتور AC بقوة 2000–2400 وات'], ['3 heat levels, 2 speeds', '3 درجات حرارة وسرعتين'], ['Cool shot button', 'زرار هوا بارد'], ['Overheating protection', 'حماية من السخونة']],
  specs: [['Power', 'القدرة', '2000–2400 W (AC motor)', '2000–2400 وات (موتور AC)'], ['Heat / speed settings', 'درجات الحرارة / السرعات', '3 / 2 + cool shot', '3 / 2 + هوا بارد'], ['Attachments', 'الملحقات', 'Styling nozzle, concentrator nozzle', 'فوهة تصفيف، فوهة تركيز'], ['Body', 'الجسم', 'Metal', 'معدن']],
  refs: ['https://www.jumia.com.eg/ar/vgr-vgr-v-465-professional-hair-dryer-with-cool-shot-button-2-speed-settings-130592618.html'], note: 'One Jumia page (matched by title) plus an Amazon.eg listing seen in search; confirm before relying. Wattage given as a range.' });

for (const [k, n] of [
  ['VGR-V477', 'Jumia only: 7-in-1 hair brush/dryer (2 heat settings, cool shot, DC motor). Needs a second source.'],
  ['VGR-V486', 'Jumia only: hair dryer brush & volumizer styler, no specs. Needs a second source.'],
  ['VGR-V488', 'No retailer listing found for V-488 (Noon KSA lists V-498 rotating styler; V-484/V-493 hot-air brushes). Confirm model code.'],
  ['VGR-V451', 'No retailer listing found for V-451 (hair dryers V-450/V-455 exist). Confirm model code.'],
  ['VGR-V471', 'No retailer listing found for V-471 (V-071 exists). Confirm model code.']]) R[k] = { notes: n };

module.exports = R;
