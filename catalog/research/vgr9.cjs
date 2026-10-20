// VGR batch 9: remaining VGR codes, conflicts and duplicates (Egyptian retailer listings). See _vgr_lib.cjs.
const { v } = require('./_vgr_lib.cjs');
const R = {};
const AM = 'https://www.amazon.eg/-/en/';

v(R, 'V-318', 'shaver', {
  de: 'A VGR cordless rotary shaver with three floating heads and a pop-up trimmer, an LED digital display and an IPX6 water rating for wet or dry use. Retail listings include a USB charging cable, a protective cap, a cleaning brush and a travel lock.',
  da: 'ماكينة حلاقة دوّارة لاسلكية من في جي آر بثلاثة رؤوس عائمة وتريمر منبثق وشاشة رقمية LED ودرجة حماية IPX6 للاستخدام الجاف أو المبلل. المتاجر بتذكر مع الماكينة كابل شحن USB وغطاء حماية وفرشة تنظيف وقفل للسفر.',
  feats: [['3 floating rotary heads', '3 رؤوس دوّارة عائمة'], ['Pop-up trimmer', 'تريمر منبثق'], ['LED digital display', 'شاشة رقمية LED'], ['IPX6, wet or dry', 'IPX6 جاف أو مبلل']],
  specs: [['Heads', 'الرؤوس', '3-head rotary with pop-up trimmer', 'دوّار 3 رؤوس مع تريمر منبثق'], ['Water resistance', 'مقاومة الماء', 'IPX6', 'IPX6'], ['Charging', 'الشحن', 'USB', 'USB'], ['Included', 'المرفقات', 'USB cable, protective cap, cleaning brush, manual', 'كابل USB، غطاء حماية، فرشة تنظيف، دليل']],
  refs: [AM + 'VGR-Cordless-Rechargeable-Waterproof-Electric/dp/B0CBXL2F5C', 'https://www.jumia.com.eg/vgr-vgr-v-318-premium-cordless-rechargeable-ipx6-waterproof-3-head-electric-shaver-wet-dry-rotary-shavers-for-men-with-pop-up-trimmer-super-with-led-digital-display-black-107346323.html'], note: 'Run time conflicts (45 vs 90 min) so not stated. The source sheet lists V-318 twice (rows 41 and 71, same price); only the first row is published, the duplicate stays a draft.' });

R['VGR-V318-R71'] = { notes: 'Duplicate source row of V-318 (row 41, same price 575). Kept as a draft to avoid a duplicate listing.' };
R['VGR-V335'] = { notes: 'Source rows 63, 68 (900) and 78 (225). Egyptian listings disagree on type (foil shaver vs titanium triple-foil beard trimmer) and specs. Price conflict (225 vs 900) unresolved: do not publish.' };
R['VGR-V335-R68'] = { notes: 'Duplicate source row of V-335 (row 63, same price 900). Price conflict with row 78 (225) unresolved.' };
R['VGR-V335-R78'] = { notes: 'V-335 at 225 conflicts with rows 63/68 at 900. Unresolved; client must confirm the price and the product.' };
R['VGR-V413'] = { notes: 'Egyptian listings (Amazon.eg, B.TECH, Jumia) show V-413 as a 2200 W corded hair dryer (2 speeds, 2 heat settings, about 1.09 kg). Price conflict between source rows 99 (875) and 110 (750) unresolved: do not publish.' };
R['VGR-V413-R110'] = { notes: 'Second source row for V-413 at 750 conflicts with row 99 at 875. Unresolved.' };
R['VGR-V102'] = { notes: 'Egyptian listings disagree on type (camouflage multi-head grooming kit vs rechargeable hair clipper). Price conflict between source rows 55 (750) and 69 (757) unresolved: do not publish.' };
R['VGR-V102-R69'] = { notes: 'Second source row for V-102 at 757 conflicts with row 55 at 750. Unresolved.' };
R['VGR-V977'] = { notes: 'Egyptian listings disagree: trimmer (B.TECH, 2500 mAh), shaver (Jumia) and a V-977 + V-377 combo. Confirm what the client supplies before publishing.' };
R['VGR-V886T'] = { notes: 'Only a Jumia listing for V-886T (little detail); 2B sells a different V-886 S2 clipper/trimmer set (3200/1600 mAh). Confirm model code.' };
R['VGR-V406D'] = { notes: 'Jumia only: 3000 W hair dryer (V-406D, grey; related V-406 black). No specs. Needs a second source.' };
R['VGR-V409'] = { notes: 'No retailer listing found for V-409 (V-408 hot-air styler set exists). Confirm model code.' };
R['VGR-V751'] = { notes: 'Jumia lists V-751 as a women\'s hair removal machine (copy mentions V-739); no specs. Needs a second source.' };

module.exports = R;
