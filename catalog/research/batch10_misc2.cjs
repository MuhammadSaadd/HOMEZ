// Batch 10: Kenwood STP50 / FDP65.400 (Egyptian retailer listings) and identity notes for probable typos in the source sheet.
const R = {};
const S = (...rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));

R['KENWOOD-STP50'] = { publish: true, cat: ['Small Appliances', 'Steam Irons'], name_en: 'Kenwood Steam Iron STP50', name_ar: 'مكواة بخار كينوود STP50',
  de: 'A Kenwood steam iron rated at 2100 W with a 300 ml water tank and a ceramic soleplate. Retail listings mention a spray function, an anti-drip feature, self-cleaning support and a 130 g steam shot.',
  da: 'مكواة بخار من كينوود بقوة 2100 وات وخزان مياه 300 مل وقاعدة سيراميك. المتاجر بتذكر وظيفة رش وخاصية منع التنقيط ودعم للتنظيف الذاتي وطلقة بخار 130 جم.',
  feats: ['2100 W|2100 وات', '300 ml water tank|خزان مياه 300 مل', 'Ceramic soleplate|قاعدة سيراميك', 'Spray, anti-drip, steam shot|رش ومنع تنقيط وطلقة بخار'],
  specs: S(['Type', 'النوع', 'Steam iron', 'مكواة بخار'], ['Power', 'القدرة', '2100 W', '2100 وات'], ['Water tank', 'خزان المياه', '300 ml', '300 مل'], ['Soleplate', 'القاعدة', 'Ceramic', 'سيراميك'], ['Steam shot', 'طلقة البخار', '130 g', '130 جم']),
  refs: ['https://btech.com/en/p/kenwood-steam-iron-300-ml-2100-watt-white-and-orange-stp50', 'https://www.amazon.eg/-/en/Kenwood-Steam-Iron-STP50-White/dp/B08J7M7695'],
  notes: 'Retail code STP50.000WO (white/orange) from B.TECH and Amazon.eg. The source sheet lists STP50 twice (rows 27 and 28); only the first row is published.' };
R['KENWOOD-STP50-R28'] = { notes: 'Duplicate source row of STP50 (row 27). Kept as a draft to avoid a duplicate listing.' };

R['KENWOOD-FDP65400'] = { publish: true, cat: ['Kitchen Appliances', 'Food Processors'], name_en: 'Kenwood MultiPro Express Food Processor FDP65.400', name_ar: 'محضّر طعام كينوود مالتي برو إكسبريس FDP65.400',
  de: 'A Kenwood MultiPro Express food processor with a 1000 W motor, supplied with attachments. Retail codes list it as FDP65.400WH in white.',
  da: 'محضّر طعام كينوود مالتي برو إكسبريس بموتور 1000 وات ومعاه ملحقات. المتاجر بتذكره بكود FDP65.400WH باللون الأبيض.',
  feats: ['1000 W motor|موتور 1000 وات', 'Includes attachments|معاه ملحقات'],
  specs: S(['Type', 'النوع', 'Food processor', 'محضّر طعام'], ['Range', 'الطراز', 'Kenwood MultiPro Express', 'كينوود مالتي برو إكسبريس'], ['Motor', 'الموتور', '1000 W', '1000 وات']),
  refs: ['https://btech.com/en/p/kenwood-food-processor-1000w-fdp65-400wh', 'https://www.amazon.eg/-/en/Kenwood-fdp65-400wh-food-processor-international/dp/B08N1FQCFB'],
  notes: 'Bowl capacity (3 L vs 1.5 L), speeds (2 vs 3) and accessories differ between listings, so they are not stated.' };

for (const [k, n] of [
  ['KENWOOD-SJM01', 'Probable typo: Kenwood sells the ZJM01 (ZJM01.A0BK) stainless steel kettle, 1.7 L, 2200 W, auto shut-off, boil-dry protection, mesh filter (B.TECH, Noon, Jumia, Amazon.eg). No SJM01 found. Confirm with client.'],
  ['KENWOOD-ZIP08', 'No Egyptian retailer listing found for ZIP08. Confirm model code with client.'],
  ['KENWOOD-HM230', 'No Egyptian retailer listing found for HM230 (Kenwood HM220/HM226/HM230 hand-mixer family appears only as spare parts). Confirm with client.'],
  ['LG-MH9265', 'Probable typo: LG sells MH8265DIS (NeoChef grill microwave, 42 L, 1200 W, Smart Inverter; LG Egypt page). No MH9265 found. Confirm with client.'],
  ['LG-MH9295', 'Probable typo: LG MH8295DIS (42 L, 1200 W, Smart Inverter, grill; 2B, B.TECH). No MH9295 found. Confirm with client.'],
  ['PANASONIC-MGC711', 'Probable code error: Panasonic sells the MC-CG711 bagged canister vacuum cleaner, 1900 W (B.TECH, Amazon.eg). Confirm with client.'],
  ['PANASONIC-MGC713', 'Probable code error: Panasonic MC-CG713 bagged vacuum cleaner, 2000 W, 6 L bag (B.TECH, Noon, 2B). Confirm with client.'],
  ['PANASONIC-MGC715', 'Probable code error: Panasonic MC-CG715 bagged vacuum cleaner, 2100 W (B.TECH, Jumia). Confirm with client.'],
  ['PANASONIC-MGC605', 'No listing found for MGC605 / MC-CG605. Confirm with client.'],
  ['PANASONIC-IRON650', 'Ambiguous: Panasonic irons NI-JW650 / NI-W650CS exist (Panasonic regional pages), but "iron650" is not a model code. Confirm with client.'],
  ['PANASONIC-IRON660', 'Ambiguous: no Panasonic "660" iron found. Confirm model code with client.'],
  ['BLACKDECKER-AF80', 'Probable match: Black+Decker SAF80 / SAF80W-B5 digital air fryer, 8 L, 1700 W, 7 presets, 80-200 C (B.TECH, 2B, Amazon.eg). Source code AF80 is not the retail code; confirm with client.'],
  ['BLACKDECKER-4130', 'No Black+Decker 4130 found in Egyptian listings. Confirm model code with client.'],
  ['MOHAIR-MO7163', 'Brand appears as "Moehair"/"Mohair" on Noon and Jumia (hair dryer MO-7163, 2 speeds, cool shot; Noon claims 8000 W which looks like a listing error). Confirm brand/model and wattage with client.'],
  ['DYSON-VACUUM', 'No model code in the source row (only "VACUUM"). Identify the Dyson model before research.'],
  ['SMG-KETTLECOLOR', 'No model code in the source row ("KETTLE COLOR"). Identify the SMG model before research.'],
  ['AKITZ-LESS', 'Brand "Akitz" and model "LESS" could not be identified. Confirm with client.']]) R[k] = { notes: n };
for (const k of ['TORNADO-ROW28', 'TORNADO-ROW29', 'TORNADO-ROW30', 'TORNADO-ROW115']) R[k] = { notes: 'Source row has no model code (Tornado; prices 900/1075/1150/950). Identify the product before research.' };
for (const k of ['MOHAIR-MO7071', 'MOHAIR-MO7123', 'MOHAIR-MO7183', 'MOHAIR-X6']) R[k] = { notes: 'Brand "Mohair/Moehair" model not verified (hair-care brand on Noon/Jumia); needs client confirmation before research.' };

module.exports = R;
