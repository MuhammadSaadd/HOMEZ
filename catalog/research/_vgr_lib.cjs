// Builder for VGR entries. Evidence = exact-model pages on Egyptian retailers (Amazon.eg, Noon Egypt, B.TECH, Jumia Egypt, 2B).
// No VGR manufacturer catalogue exists online, so every VGR record is flagged retailer-sourced and only agreed values are used.
const PC = 'Personal Care';
const KINDS = {
  clipper: { en: 'Hair Clipper', ar: 'ماكينة قص شعر', typeEn: 'Hair clipper', typeAr: 'ماكينة قص شعر', sub: 'Trimmers' },
  trimmer: { en: 'Hair Trimmer', ar: 'ماكينة تريمر', typeEn: 'Hair and beard trimmer', typeAr: 'ماكينة تريمر شعر ودقن', sub: 'Trimmers' },
  shaver: { en: 'Electric Shaver', ar: 'ماكينة حلاقة كهربائية', typeEn: 'Electric shaver', typeAr: 'ماكينة حلاقة كهربائية', sub: 'Shavers' },
  multi: { en: 'Multi-function Trimmer and Shaver', ar: 'ماكينة متعددة الوظائف (تريمر وشيفر)', typeEn: 'Multi-function grooming device', typeAr: 'جهاز تهذيب متعدد الوظائف', sub: 'Grooming Kits' },
  epilator: { en: 'Epilator', ar: 'ماكينة إزالة شعر', typeEn: "Women's epilator", typeAr: 'ماكينة إزالة شعر نسائية', sub: 'Epilators' },
  dryer: { en: 'Hair Dryer', ar: 'سشوار', typeEn: 'Hair dryer', typeAr: 'سشوار', sub: 'Hair Dryers' },
  styler: { en: 'Hair Styler', ar: 'جهاز تصفيف شعر', typeEn: 'Hair styler', typeAr: 'جهاز تصفيف شعر', sub: 'Hair Stylers' },
  straightener: { en: 'Hair Straightener', ar: 'مكواة شعر', typeEn: 'Hair straightener', typeAr: 'مكواة شعر', sub: 'Hair Straighteners' },
};
const S = (rows) => Object.fromEntries(rows.map(([le, la, ve, va]) => [`${le}|${la}`, `${ve}|${va ?? ve}`]));

/**
 * v(code, kind, { de, da, feats:[[en,ar]], specs:[[le,la,ve,va]], refs:[urls], note, color })
 * Names are generated: "VGR V-210 Hair Clipper".
 */
function v(R, code, kind, o) {
  const K = KINDS[kind];
  const sku = o.sku || 'VGR-' + code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  R[sku] = {
    publish: o.publish !== false,
    cat: [PC, K.sub],
    name_en: `VGR ${code} ${K.en}${o.color ? ', ' + o.color[0] : ''}`,
    name_ar: `${K.ar} في جي آر ${code}${o.color ? ' – ' + o.color[1] : ''}`,
    de: o.de, da: o.da,
    feats: (o.feats || []).map(([e, a]) => `${e}|${a}`),
    specs: S([['Type', 'النوع', K.typeEn, K.typeAr], ['Brand', 'الماركة', 'VGR', 'في جي آر'], ...(o.specs || [])]),
    refs: o.refs || [],
    notes: 'Retailer-sourced only (Amazon.eg / Noon / B.TECH / Jumia / 2B listings agree on type and the specs shown); VGR has no public manufacturer catalogue. ' + (o.note || ''),
  };
}
module.exports = { v, PC };
