// Search regression over a snapshot of the real published catalogue (tests/fixtures/published-catalog.json).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { smartSearchProducts } from '../src/lib/catalog/smartSearch';
import { normalizeProduct } from '../src/lib/storefrontNormalize';

const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'published-catalog.json'), 'utf8')) as Record<string, unknown>[];
const catalog = rows.map((r) => normalizeProduct(r));
const toAr = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const failures: string[] = [];
let total = 0;

function expectTop(query: string, id: string, label: string, topN = 1) {
  total++;
  const ids = smartSearchProducts(catalog, query).slice(0, topN).map((p) => p.id);
  if (!ids.includes(id)) failures.push(`${label}: "${query}" -> expected ${id} in top ${topN}, got ${ids.join(',') || 'nothing'}`);
}

for (const p of catalog) {
  const model = String(p.model ?? '').trim();
  const id = p.id;
  // Model-number queries only when the model is a real code (has a digit and is short), not a long title.
  if (model && /\d/.test(model) && model.length <= 16) {
    expectTop(model, id, 'exact model');
    expectTop(model.toLowerCase(), id, 'lowercase model');
    expectTop(`  ${model.replace(/[-.]/g, ' ')} `, id, 'spaced/punctuation-stripped model');
    expectTop(model.replace(/[^a-zA-Z0-9]/g, ''), id, 'model without punctuation');
    if (/\d/.test(model)) expectTop(toAr(model), id, 'Arabic-Indic digits model');
    if (p.brand) expectTop(`${p.brand} ${model}`, id, 'brand + model');
  }
  const nameAr = String((p as { name_ar?: string }).name_ar ?? '');
  if (nameAr) {
    expectTop(nameAr, id, 'full Arabic name', 3);
    expectTop(nameAr.replace(/[اأإآ]/g, 'أ').replace(/ة/g, 'ه'), id, 'Arabic letter variants', 3);
  }
}
const known: [string, string][] = [['MG5920', 'MG5920'], ['EC885.M', 'EC885'], ['V-212', 'V-212']];
for (const [q, frag] of known) {
  total++;
  const top = smartSearchProducts(catalog, q)[0];
  if (!top || !String(top.model ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').includes(frag.replace(/[^A-Z0-9]/g, ''))) failures.push(`known model ${q} -> ${top?.model ?? 'nothing'}`);
}
for (const [q, model] of [['فيليبس ٥٩٢٠', 'MG5920'], ['kenwood blm45', 'BLM45'], ['عصارة حمضيات كينوود JE280', 'JE280'], ['ديلونجي EC885', 'EC885']] as const) {
  total++;
  const top = smartSearchProducts(catalog, q)[0];
  if (!top || !String(top.model ?? '').toUpperCase().includes(model)) failures.push(`mixed-language "${q}" -> ${top?.model ?? 'nothing'}`);
}
for (const q of ['xyzqq-zzvvk-qqpp', 'زززززز']) {
  total++;
  if (smartSearchProducts(catalog, q).length > 0) failures.push(`nonsense query "${q}" should return nothing`);
}

console.log(`search regression: ${total - failures.length}/${total} checks pass over ${catalog.length} products`);
if (failures.length) console.log(failures.slice(0, 40).join('\n'));
assert.ok(failures.length === 0, `too many search regressions (${failures.length}/${total})`);
