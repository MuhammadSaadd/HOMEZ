// Grouping rules for scripts/merge-color-variants.mjs. Run: node tests/color-merge-plan.test.mjs
import { buildColorMergePlan, modelStem, splitColor, splitColorAr, validateGroup } from '../scripts/lib/color-merge-plan.mjs';

let pass = 0;
let fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };

let n = 0;
const p = (o) => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, brand: o.brand ?? "De'Longhi", category_slug: o.cat ?? 'coffee-machines',
  name_en: o.name, name_ar: o.ar ?? null, model: o.model ?? null, sku: o.sku ?? null, price: o.price ?? 100, stock: 5,
  is_active: o.active ?? true, created_at: o.created ?? '2026-10-19T00:00:00Z', images: o.images ?? [], specifications: o.specs ?? {},
});

ok(modelStem('EC685.BK') === 'EC685' && modelStem('EC685R') === 'EC685' && modelStem('EC890.W') === 'EC890', 'model color codes removed');
ok(modelStem('OK0060-04') === 'OK0060' && modelStem('OK0038-0500') === 'OK0038' && modelStem('OK0026K') === 'OK0026', 'Arzum copper/chrome suffixes removed');
ok(modelStem('SE3032') === 'SE3032' && modelStem('MC-CG711') === 'MC-CG711', 'plain model numbers untouched');
ok(JSON.stringify(splitColor('Kettle KLF03, 1.7 L, Black/Copper')) === JSON.stringify(['Kettle KLF03, 1.7 L', 'Black/Copper']), 'trailing color split off');
ok(splitColor('Kenwood Kettle ZJM01, 1.7 L, 2200 W')[1] === null, 'non-color tail kept');
ok(JSON.stringify(splitColorAr('غلاية OK002 – أسود/فضي')) === JSON.stringify(['غلاية OK002', 'أسود/فضي']), 'Arabic color split off');

const plan = buildColorMergePlan([
  p({ name: "De'Longhi Dedica Style EC685.BK, Black", ar: 'ديديكا EC685.BK – أسود', model: 'EC685BK', images: [1, 2, 3], created: '2026-10-19T00:00:01Z' }),
  p({ name: "De'Longhi Dedica Style EC685.R, Red", ar: 'ديديكا EC685.R – أحمر', model: 'EC685R', price: 120 }),
  p({ name: "De'Longhi Dedica Duo EC890.GR, Green", model: 'EC890GR' }),
  p({ name: "De'Longhi Dedica Duo EC890.W", model: 'EC890W' }),
  p({ brand: 'Braun', cat: 'personal-care', name: 'Braun Silk-épil 3 Epilator SE3032', model: 'SE3032' }),
  p({ brand: 'Braun', cat: 'personal-care', name: 'Braun Silk-épil 3 Epilator SE3000', model: 'SE3000' }),
  p({ brand: 'Arzum', cat: 'kitchen', name: 'Arzum Personal Blender AR1032, Black', model: 'AR1032' }),
  p({ brand: 'Arzum', cat: 'kitchen', name: 'Arzum Personal Blender AR1147, Black', model: 'AR1147' }),
  p({ brand: 'Arzum', name: 'Arzum Okka Turkish Coffee Machine OK001, Black/Copper', model: 'OK001', specs: { 'Colour|اللون': 'Black/Copper|أسود/نحاسي' } }),
  p({ brand: 'Arzum', name: 'Arzum Okka Turkish Coffee Machine OK002, Black/Chrome', model: 'OK002' }),
  p({ name: "De'Longhi Dedica Style EC685.M, Metal", model: 'EC685M', active: false }),
  { ...p({ name: "De'Longhi Dedica Style EC685.PK, Pink", model: 'EC685PK' }), deleted_at: '2026-11-01' },
]);
const byName = (s) => plan.groups.find((g) => g.name_en.includes(s));
const style = byName('Dedica Style');
ok(style && style.status === 'merge' && style.members.length === 3, 'color siblings grouped and ready (deleted product ignored)');
ok(style.name_en === "De'Longhi Dedica Style EC685" && style.name_ar === 'ديديكا EC685', 'shared names without color or color code');
ok(style.members.find((m) => m.color === 'Red').color_ar === 'أحمر', 'Arabic color taken from the Arabic name');
ok(style.reasons.some((r) => r.includes('not on sale')) && style.status === 'merge', 'an unpublished color is noted, not blocking');
ok(style.notes.some((x) => x.includes('different prices')), 'price differences noted');
const duo = byName('Dedica Duo');
ok(duo && duo.status === 'review' && duo.members.find((m) => m.color === 'White')?.color_source.startsWith('guessed'), 'color guessed from model code needs review');
ok(!byName('Epilator'), 'different models without colors are not grouped');
ok(!byName('Personal Blender'), 'different models in the same color are not grouped');
const okka = byName('Okka');
ok(okka && okka.status === 'review' && okka.name_en === 'Arzum Okka Turkish Coffee Machine', 'same name with different models: review group without model number');
ok(okka.members.find((m) => m.color === 'Black/Copper').color_ar === 'أسود/نحاسي', 'Arabic color taken from specs');

// Black (100, oldest, most photos) is cheaper than Red (120); the unpublished Metal (100) never counts.
ok(style.members.find((m) => m.product_id === style.primary_id)?.color === 'Black', 'survivor is the cheapest color on sale');
const pricier = buildColorMergePlan([
  p({ name: 'Arzum Okka Solo OK0034, Black/Copper', brand: 'Arzum', model: 'OK0034-04', price: 10499, created: '2026-10-19T00:00:01Z' }),
  p({ name: 'Arzum Okka Solo OK0034, Black/Chrome', brand: 'Arzum', model: 'OK0034-05', price: 9499, created: '2026-10-19T00:00:09Z' }),
  p({ name: 'Arzum Okka Solo OK0034, Black/Gold', brand: 'Arzum', model: 'OK0034-06', price: 0, created: '2026-10-19T00:00:00Z' }),
]).groups[0];
ok(pricier?.members.find((m) => m.product_id === pricier.primary_id)?.color === 'Black/Chrome', 'a newer but cheaper color beats an older one; an unpriced color never survives');

ok(validateGroup(style).length === 0, 'valid group passes');
ok(validateGroup({ ...style, primary_id: 'x' }).some((e) => e.includes('primary')), 'primary must be a member');
ok(validateGroup({ ...style, members: style.members.map((m) => ({ ...m, color: 'Black' })) }).some((e) => e.includes('same color')), 'repeated colors refused');

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
