// Batch 2: Philips (philips.com / .com.eg / .co.uk / documents.philips.com).
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));

R['PHILIPS-HC3505'] = {
  de: 'A corded Series 3000 hair clipper from Philips with self-sharpening stainless steel blades that need no oil and DualCut technology for precise cutting. It offers 13 length settings from 0.5 mm to 23 mm, and the Trim-n-Flow comb is designed to stop hair clogging. The cutter is removable and washable, and the 1.8 m cord gives room to move.',
  da: 'ماكينة قص شعر بسلك من فيليبس سيريس 3000 بشفرات ستانلس ستيل بتسن نفسها ومش محتاجة زيت، وتقنية DualCut لقص دقيق. فيها 13 درجة طول من 0.5 مم لـ 23 مم، ومشط Trim-n-Flow مصمم يمنع انسداد الشعر. الرأس بيتفك وبيتغسل، وسلك 1.8 متر بيديك حرية حركة.',
  feats: ['Self-sharpening stainless steel blades|شفرات ستانلس ستيل ذاتية الشحذ', 'DualCut technology|تقنية DualCut', '13 length settings (0.5–23 mm)|13 درجة طول (0.5–23 مم)', 'Trim-n-Flow comb|مشط Trim-n-Flow', 'Washable cutter|رأس قابل للغسيل'],
  specs: S(['Type', 'النوع', 'Corded hair clipper', 'ماكينة قص شعر بسلك'], ['Series', 'السلسلة', 'Series 3000', 'سيريس 3000'], ['Length settings', 'درجات الطول', '13 (0.5–23 mm)', '13 (0.5–23 مم)'], ['Cutter width', 'عرض الشفرة', '41 mm', '41 مم'],
    ['Blades', 'الشفرات', 'Self-sharpening stainless steel', 'ستانلس ستيل ذاتية الشحذ'], ['Power', 'الطاقة', 'Corded use only, 100–240 V automatic voltage', 'بسلك فقط، جهد تلقائي 100–240 فولت'], ['Cord length', 'طول السلك', '1.8 m', '1.8 م'],
    ['Included', 'المرفقات', 'Adjustable hair comb, cleaning brush', 'مشط شعر قابل للضبط، فرشة تنظيف']),
  refs: ['https://www.philips.com.eg/c-p/HC3505_15/hairclipper-series-3000-hair-clipper', 'https://www.philips.co.uk/c-p/HC3505_15/hairclipper-series-3000-hair-clipper'],
  notes: 'Warranty wording differs between Philips sources (2 yr vs 2+3 yr on registration); not stated. Listing is HC3505/15; confirm suffix.' };

R['PHILIPS-BRE224'] = {
  de: "A compact corded epilator from Philips' Satinelle Essential range, designed for legs. It removes hair as short as 0.5 mm from the root, offers two speed settings for finer or coarser hair, and has a washable epilation head that can be rinsed under running water. A cleaning brush is included.",
  da: 'ماكينة إزالة شعر صغيرة بسلك من فيليبس ساتينيل إسنشيال، متصممة للرجلين. بتشيل الشعر من الجذور لحد 0.5 مم، وفيها سرعتين للشعر الناعم والخشن، ورأسها بيتغسل تحت الميه الجارية. ومعاها فرشة تنظيف.',
  feats: ['Removes hair from 0.5 mm|بتشيل الشعر من 0.5 مم', 'Two speed settings|سرعتين', 'Washable epilation head|رأس قابل للغسيل', 'Compact, corded|صغيرة الحجم وبسلك'],
  specs: S(['Type', 'النوع', 'Corded compact epilator (for legs)', 'ماكينة إزالة شعر صغيرة بسلك (للرجلين)'], ['Minimum hair length', 'أقل طول للشعر', '0.5 mm', '0.5 مم'], ['Speed settings', 'السرعات', '2', '2'], ['Head', 'الرأس', 'Washable', 'قابل للغسيل'],
    ['Included', 'المرفقات', 'Cleaning brush', 'فرشة تنظيف']),
  refs: ['https://www.philips.co.uk/c-p/BRE224_00/satinelle-essential-corded-compact-epilator'],
  notes: 'Cord length (2.1 m) and rating come from one sheet only; not stated. Confirm suffix /00 and plug type for Egypt.' };

R['PHILIPS-NA230'] = {
  de: "An Airfryer from Philips' 2000 series with a 6.2 L capacity and a 1700 W heating system using Rapid Air technology. The touchscreen offers preset programs, the basket has a non-stick coating and is dishwasher safe, and the unit includes an automatic shut-off. Philips lists it for up to 800 g of fries.",
  da: 'قلاية هوائية من فيليبس سيريس 2000 بسعة 6.2 لتر وسخان بقوة 1700 وات بتقنية Rapid Air. شاشة اللمس فيها برامج جاهزة، والسلة بطبقة غير لاصقة وتتغسل في غسالة الأطباق، وفيها فصل أوتوماتيك. فيليبس بتذكر إنها تكفي لحد 800 جرام بطاطس.',
  feats: ['6.2 L capacity|سعة 6.2 لتر', '1700 W, Rapid Air|1700 وات، Rapid Air', 'Touchscreen with preset programs|شاشة لمس وبرامج جاهزة', 'Non-stick, dishwasher-safe basket|سلة غير لاصقة تُغسل في غسالة الأطباق', 'Automatic shut-off|فصل أوتوماتيك'],
  specs: S(['Type', 'النوع', 'Airfryer', 'قلاية هوائية'], ['Capacity', 'السعة', '6.2 L', '6.2 لتر'], ['Power', 'القدرة', '1700 W', '1700 وات'], ['Voltage', 'الجهد', '220–240 V', '220–240 فولت'], ['Food capacity', 'سعة الطعام', 'Up to 800 g fries', 'حتى 800 جم بطاطس'],
    ['Technology', 'التقنية', 'Rapid Air', 'Rapid Air'], ['Safety', 'الأمان', 'Automatic shut-off', 'فصل أوتوماتيك']),
  refs: ['https://www.philips.com.eg/c-p/NA230_00/2000-series-airfryer-2000-series-62l/support', 'https://www.home-appliances.philips/gb/en/p/NA230_09'],
  notes: 'Number of programs (9 vs 13) and warranty differ by market; not stated. Philips Egypt lists NA230/00; the 4.2 L / 1500 W French listing is a different variant.' };

R['PHILIPS-QP210'] = {
  de: 'A replacement blade for Philips OneBlade handles. The durable stainless steel blade is designed to trim, edge and shave and is recommended for replacement every 4 months. It fits OneBlade (QP14xx, QP25xx, QP26xx, QP27xx, QP28xx) and OneBlade Pro (QP65xx, QP66xx) handles; check your handle model before ordering.',
  da: 'شفرة بديلة لأجهزة فيليبس ون بليد. شفرة ستانلس ستيل متينة للتشذيب والتحديد والحلاقة، وفيليبس بتنصح بتغييرها كل 4 شهور. بتركب على ون بليد (QP14xx وQP25xx وQP26xx وQP27xx وQP28xx) وون بليد برو (QP65xx وQP66xx)، فتأكد من موديل الجهاز قبل الطلب.',
  feats: ['Fits OneBlade and OneBlade Pro handles|بتركب على ون بليد وون بليد برو', 'Trim, edge and shave|تشذيب وتحديد وحلاقة', 'Replace about every 4 months|تتغير تقريبًا كل 4 شهور'],
  specs: S(['Type', 'النوع', 'Replacement blade (blade only)', 'شفرة بديلة (الشفرة فقط)'], ['Quantity', 'الكمية', '1 blade', 'شفرة واحدة'], ['Blade material', 'خامة الشفرة', 'Stainless steel', 'ستانلس ستيل'], ['Replacement interval', 'مدة الاستبدال', 'About every 4 months', 'تقريبًا كل 4 شهور'],
    ['Compatibility', 'التوافق', 'OneBlade QP14xx/25xx/26xx/27xx/28xx; OneBlade Pro QP65xx/66xx', 'ون بليد QP14xx/25xx/26xx/27xx/28xx؛ ون بليد برو QP65xx/66xx']),
  refs: ['https://www.philips.com.eg/c-p/QP210_50/oneblade-replaceable-blade', 'https://www.documents.philips.com/assets/20250519/7072c7a3cb2e41579f6eb2e200a058af.pdf'],
  notes: 'Philips Egypt shows QP210/50 as no longer available (discontinued/regional). Confirm client stock and suffix (/50 vs /51).' };

// Drafts: identity research notes only (not published).
R['PHILIPS-HB8230'] = { notes: 'Source row spells HB8230; Philips has no HB8230 hair dryer. Probable typo for HP8230 (DryCare Advanced / ThermoProtect 2100 W, 6 heat/speed settings, cool shot, 14 mm nozzle, removable filter; Philips docs). Confirm with client before publishing.' };
R['PHILIPS-HB8204'] = { notes: 'Source row spells HB8204; Philips has HP8204 (ThermoProtect 2100 W, 11 mm concentrator, cool shot, DC motor, 1.8 m cord; Philips docs). Probable typo; confirm with client before publishing.' };
R['PHILIPS-HC3620'] = { notes: 'No Philips product page found for HC3620 (Series 3000 clippers found: HC3400/3410/3505/3525/3530). Confirm model code with client.' };
R['PHILIPS-AS200E'] = { notes: 'No Philips personal-care product found for AS200E; identity unknown. Confirm model code with client.' };
R['PHILIPS-EP5547'] = { notes: 'Philips Series 5500 fully automatic espresso machine EP5547/90 exists (philips.com). Specs not yet collected; retail variant/suffix for Egypt unconfirmed.' };
R['PHILIPS-EP3300'] = { notes: 'Ambiguous: "Series 3300" family (e.g. EP3347/90: 15 bar, 1.8 L tank, 275 g bean hopper, 12-step ceramic grinder, LatteGo). Exact EP33xx code needed from client.' };
R['PHILIPS-EP3200'] = { notes: 'Ambiguous: "Series 3200" family (e.g. EP3221/40). Exact EP32xx code needed from client.' };
R['PHILIPS-HF9270'] = { notes: 'No Philips product HF9270 found; Philips airfryers use HD/NA codes. Confirm model code with client.' };

module.exports = R;
