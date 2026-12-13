// Finds products that are the same item in different colors and proposes merging each group into one product
// with color variants. Pure functions (no database access) so the grouping can be tested on fixtures.
//
// A group is proposed when products share brand, category and name once the trailing color ("…, Black/Copper")
// and the color code at the end of the model number ("EC685.BK", "OK0060-04") are removed.
//   status "merge"  – every member has a distinct color: safe to apply as is.
//   status "review" – something needs a person (a member without a color word, or only the model number differs).
// Only groups whose status is "merge" are applied; edit the plan file to approve, skip or adjust a group.

const COLOR_WORDS = [
  'black', 'white', 'silver', 'grey', 'gray', 'red', 'blue', 'green', 'pink', 'gold', 'beige', 'cream', 'brown',
  'purple', 'yellow', 'orange', 'navy', 'chrome', 'copper', 'cigarillo', 'champagne', 'ivory', 'mint', 'teal',
  'burgundy', 'bronze', 'graphite', 'titanium', 'metal', 'inox',
];
const W = COLOR_WORDS.join('|');
const COLOR_RE = new RegExp(
  `^(?:(?:matte|dark|light|platinum|titanium|rose|metallic|pastel|stainless)\\s+)?(?:${W})(?:\\s*(?:\\/|&|and)\\s*(?:(?:matte|dark|light)\\s+)?(?:${W}))*$`, 'i');

// Color codes manufacturers append to model numbers, with the color they usually mean (a suggestion only).
const CODE_COLORS = {
  BK: ['Black', 'أسود'], R: ['Red', 'أحمر'], RD: ['Red', 'أحمر'], GR: ['Green', 'أخضر'], PK: ['Pink', 'وردي'],
  GY: ['Grey', 'رمادي'], BG: ['Beige', 'بيج'], W: ['White', 'أبيض'], WH: ['White', 'أبيض'], M: ['Metal', 'ميتال'],
  SI: ['Silver', 'فضي'], CR: ['Cream', 'كريمي'], CREU: ['Cream', 'كريمي'], BL: ['Blue', 'أزرق'],
};
const CODE_RE = /^(.*\d)[.\-\s]?(BK|RD|GR|PK|GY|BG|WH|SI|CREU|CR|BL|R|W|M|K)$/;
const NUM_SUFFIX_RE = /^(.*\d)-0?[45]0?0?$/; // Arzum Okka: -04/-0400 copper, -05/-0500 chrome

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Model token without its color code: "EC685.BK" -> "EC685", "OK0060-04" -> "OK0060". */
export function modelStem(token) {
  let t = String(token ?? '').toUpperCase().replace(/\/\d+$/, '');
  const m = CODE_RE.exec(t.replace(/\./g, '')) || CODE_RE.exec(t);
  if (m) t = m[1];
  const n = NUM_SUFFIX_RE.exec(t);
  if (n) t = n[1];
  return t.replace(/\.$/, '');
}

function colorCodeOf(model) {
  const m = CODE_RE.exec(String(model ?? '').toUpperCase().replace(/\./g, ''));
  return m ? m[2] : null;
}

const MODEL_TOKEN_RE = /\b[A-Za-z]{1,5}-?\d[A-Za-z0-9.\-/]*/g;

/** Splits a product name into its base and trailing color ("Kettle KLF03, Cream" -> ["Kettle KLF03", "Cream"]). */
export function splitColor(name) {
  const segs = String(name ?? '').split(',').map((s) => s.trim());
  if (segs.length > 1 && COLOR_RE.test(segs[segs.length - 1])) {
    const color = segs.pop();
    return [segs.join(', '), color];
  }
  return [segs.join(', '), null];
}

/** Arabic names end with " – <color>"; returns [base, color]. */
export function splitColorAr(nameAr) {
  const s = String(nameAr ?? '').trim();
  const i = Math.max(s.lastIndexOf(' – '), s.lastIndexOf(' - '));
  if (i < 0) return [s, null];
  const tail = s.slice(i + 3).trim();
  // A color tail is short and has no digits (otherwise it is part of the name).
  return tail && tail.length <= 30 && !/\d/.test(tail) ? [s.slice(0, i).trim(), tail] : [s, null];
}

function colorArFromSpecs(p) {
  for (const spec of [p.specifications, p.specs]) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) continue;
    for (const [k, v] of Object.entries(spec)) {
      if (/^\s*(colou?r|اللون)/i.test(k) && typeof v === 'string' && v.includes('|')) return v.split('|')[1].trim();
    }
  }
  return null;
}

const stemModelsIn = (text) => String(text ?? '').replace(MODEL_TOKEN_RE, (t) => modelStem(t));
const imageCount = (p) => (Array.isArray(p.images) ? p.images.length : 0) || (Array.isArray(p.gallery_images) ? p.gallery_images.length : 0);

function describe(p) {
  const [baseEn, colorEn] = splitColor(p.name_en || p.name);
  const [baseAr, colorAr] = splitColorAr(p.name_ar);
  const code = colorCodeOf(p.model);
  const suggested = !colorEn && code && CODE_COLORS[code] ? CODE_COLORS[code] : null;
  return {
    p,
    baseEn,
    baseAr,
    color: colorEn ?? suggested?.[0] ?? null,
    colorAr: colorArFromSpecs(p) ?? colorAr ?? suggested?.[1] ?? null,
    colorSource: colorEn ? 'name' : suggested ? `guessed from model code "${code}" – check it` : null,
    strictKey: [norm(p.brand), p.category_slug ?? '', norm(stemModelsIn(baseEn))].join('|'),
    looseKey: [norm(p.brand), p.category_slug ?? '', norm(baseEn.replace(MODEL_TOKEN_RE, ''))].join('|'),
  };
}

const DIFF_FIELDS = ['description_en', 'description_ar', 'key_features', 'warranty_text', 'category_slug', 'department'];

function makeGroup(members, kind) {
  // Survivor: the cheapest color on sale. The merged product shows the cheapest color's price, and the survivor's
  // "was" price, market comparison and regular-price evidence stay with the product, so they must belong to that
  // color or the discount shown would be overstated. Ties: the oldest product (its URL has had longest to be
  // indexed), then the one with most photos.
  const shownPrice = (m) => (m.p.is_active === true && Number(m.p.price ?? m.p.price_egp ?? 0) > 0
    ? Number(m.p.price ?? m.p.price_egp) : Infinity);
  const sorted = [...members].sort((a, b) => shownPrice(a) - shownPrice(b)
    || String(a.p.created_at).localeCompare(String(b.p.created_at))
    || imageCount(b.p) - imageCount(a.p) || String(a.p.id).localeCompare(String(b.p.id)));
  const primary = sorted[0];
  const colors = members.map((m) => (m.color ?? '').toLowerCase());
  const distinct = new Set(colors).size === members.length && colors.every(Boolean);
  const reasons = [];
  if (!members.every((m) => m.colorSource === 'name')) reasons.push('a color was guessed from the model code or is missing');
  if (!distinct) reasons.push('colors are missing or repeated');
  if (kind === 'loose') reasons.push('model numbers differ beyond a color code: confirm these are the same item');
  if (members.some((m) => m.p.is_active !== true)) reasons.push('a member is not on sale (that color will be added switched off)');
  const differences = DIFF_FIELDS.filter((f) => new Set(members.map((m) => JSON.stringify(m.p[f] ?? null))).size > 1);
  const prices = new Set(members.map((m) => Number(m.p.price ?? m.p.price_egp ?? 0)));
  return {
    status: reasons.filter((r) => !r.startsWith('a member is not on sale')).length ? 'review' : 'merge',
    reasons,
    // Loose groups have different model numbers, so the shared name drops them.
    name_en: (kind === 'loose' ? primary.baseEn.replace(MODEL_TOKEN_RE, '') : stemModelsIn(primary.baseEn)).replace(/\s+/g, ' ').trim(),
    name_ar: (kind === 'loose' ? primary.baseAr.replace(MODEL_TOKEN_RE, '') : stemModelsIn(primary.baseAr)).replace(/\s+/g, ' ').trim(),
    primary_id: primary.p.id,
    members: sorted.map((m) => ({
      product_id: m.p.id,
      color: m.color ?? '',
      color_ar: m.colorAr ?? '',
      // Context for the reviewer (ignored when applying):
      name_en: m.p.name_en || m.p.name,
      sku: m.p.sku ?? null,
      model: m.p.model ?? null,
      price: Number(m.p.price ?? m.p.price_egp ?? 0) || null,
      stock: m.p.stock_count ?? m.p.stock ?? null,
      on_sale: m.p.is_active === true,
      color_source: m.colorSource ?? 'missing',
    })),
    notes: [
      ...(prices.size > 1 ? ['colors have different prices (each color keeps its own price)'] : []),
      ...(differences.length ? [`these fields differ between members (the survivor's text is kept): ${differences.join(', ')}`] : []),
    ],
  };
}

/** products: rows from public.products (deleted ones are ignored). Returns { groups, ungrouped_with_color }. */
export function buildColorMergePlan(products) {
  const live = products.filter((p) => !p.deleted_at);
  const rows = live.map(describe);
  const byStrict = new Map();
  for (const r of rows) byStrict.set(r.strictKey, [...(byStrict.get(r.strictKey) ?? []), r]);

  const groups = [];
  const used = new Set();
  for (const members of byStrict.values()) {
    if (members.length < 2 || !members.some((m) => m.colorSource === 'name')) continue;
    groups.push(makeGroup(members, 'strict'));
    members.forEach((m) => used.add(m.p.id));
  }
  // Second pass: same name apart from the model number, every member colored and colors all different.
  const byLoose = new Map();
  for (const r of rows.filter((x) => !used.has(x.p.id) && x.colorSource === 'name')) {
    byLoose.set(r.looseKey, [...(byLoose.get(r.looseKey) ?? []), r]);
  }
  for (const members of byLoose.values()) {
    const colors = members.map((m) => m.color.toLowerCase());
    if (members.length < 2 || new Set(colors).size !== members.length) continue;
    groups.push(makeGroup(members, 'loose'));
    members.forEach((m) => used.add(m.p.id));
  }

  groups.sort((a, b) => (a.status === b.status ? a.name_en.localeCompare(b.name_en) : a.status === 'merge' ? -1 : 1));
  groups.forEach((g, i) => { g.id = `g${String(i + 1).padStart(2, '0')}`; });
  const ungrouped = rows.filter((r) => !used.has(r.p.id) && r.colorSource === 'name')
    .map((r) => ({ product_id: r.p.id, name_en: r.p.name_en || r.p.name, color: r.color }));
  return { groups: groups.map(({ id, ...g }) => ({ id, ...g })), ungrouped_with_color: ungrouped };
}

/** Checks one plan group before it is sent to the database (which validates again). Returns error strings. */
export function validateGroup(g) {
  const errors = [];
  const ids = (g.members ?? []).map((m) => m.product_id);
  if (ids.length < 2) errors.push('needs at least two members');
  if (!ids.includes(g.primary_id)) errors.push('primary_id must be one of the members');
  if (new Set(ids).size !== ids.length) errors.push('a product appears twice');
  if (!String(g.name_en ?? '').trim()) errors.push('name_en is empty');
  const colors = (g.members ?? []).map((m) => String(m.color ?? '').trim().toLowerCase());
  if (colors.some((c) => !c)) errors.push('every member needs a color');
  if (new Set(colors).size !== colors.length) errors.push('two members have the same color');
  return errors;
}
