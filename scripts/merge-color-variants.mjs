// Merges products that are the same item in different colors into ONE product with color variants
// (each color keeps its own stock, price, SKU and photos). Three steps, nothing changes until step 3 with --yes:
//
//   1. node --env-file=.env.local scripts/merge-color-variants.mjs plan [--out color-merge-plan.json]
//        Reads the catalog and writes a plan file. Read-only.
//   2. Review the plan file: each group has "status": "merge" (ready), "review" (needs a decision) or set it to
//      "skip". Fix colors / Arabic colors / names, pick another "primary_id" (the product that survives),
//      move members between groups. Only groups with status "merge" are applied.
//   3. node --env-file=.env.local scripts/merge-color-variants.mjs apply --plan color-merge-plan.json [--yes]
//        Without --yes: dry run (validates and prints). With --yes: each group is merged in its own database
//        transaction (merge_products_into_variants); results go to <plan>.applied.json.
//
//   Undo: node --env-file=.env.local scripts/merge-color-variants.mjs undo --applied color-merge-plan.applied.json [--group g03] [--yes]
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (the migration 20261213000100_color_variants.sql
// must be applied first). The storefront shows the change within about 5 minutes (page cache).
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import { buildColorMergePlan, validateGroup } from './lib/color-merge-plan.mjs';

const [command, ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : fallback;
};
const die = (msg) => { console.error(msg); process.exit(1); };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!['plan', 'apply', 'undo'].includes(command)) {
  die('usage: merge-color-variants.mjs plan [--out file] | apply --plan file [--yes] | undo --applied file [--group gNN] [--yes]');
}
if (!url || !key) die('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (run with --env-file=.env.local).');
const host = new URL(url).host;
const sb = createClient(url, key, { auth: { persistSession: false } });

async function allProducts() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('products').select('*').order('id').range(from, from + 999);
    if (error) die(`could not read products: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

function printGroup(g) {
  console.log(`\n${g.id}  ${g.status.toUpperCase()}  ${g.name_en}  |  ${g.name_ar}`);
  for (const r of g.reasons ?? []) console.log(`     ! ${r}`);
  for (const n of g.notes ?? []) console.log(`     · ${n}`);
  for (const m of g.members) {
    const mark = m.product_id === g.primary_id ? '*' : ' ';
    console.log(`   ${mark} ${m.color || '(no color)'} / ${m.color_ar || '—'}  ${m.sku ?? ''}  ${m.price ?? '—'} EGP  stock ${m.stock ?? '—'}${m.on_sale === false ? '  (not on sale)' : ''}`);
  }
}

if (command === 'plan') {
  const out = path.resolve(opt('out', 'color-merge-plan.json'));
  const plan = buildColorMergePlan(await allProducts());
  const doc = {
    about: 'Color merge plan. Set a group\'s status to "merge" to apply it, "skip" to leave it. "*" in the console = primary (survivor). Only product_id, color, color_ar, name_en, name_ar, primary_id and status are used when applying.',
    generated_at: new Date().toISOString(),
    supabase_host: host,
    ...plan,
  };
  fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  plan.groups.forEach(printGroup);
  const ready = plan.groups.filter((g) => g.status === 'merge');
  console.log(`\n${plan.groups.length} groups (${ready.length} ready, ${plan.groups.length - ready.length} to review), `
    + `${plan.groups.reduce((n, g) => n + g.members.length, 0)} products. Plan written to ${out}`);
  console.log(`${plan.ungrouped_with_color.length} other products mention a color but have no match (listed in the file; add them to a group by hand if needed).`);
  process.exit(0);
}

if (command === 'apply') {
  const file = opt('plan');
  if (!file) die('apply needs --plan <file>');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (doc.supabase_host && doc.supabase_host !== host) die(`This plan was made for ${doc.supabase_host}, but the environment points to ${host}.`);
  const groups = (doc.groups ?? []).filter((g) => g.status === 'merge');
  if (!groups.length) die('No group has status "merge".');
  let invalid = 0;
  for (const g of groups) {
    const errors = validateGroup(g);
    printGroup(g);
    if (errors.length) { invalid++; console.log(`     ✗ ${errors.join('; ')}`); }
  }
  if (invalid) die(`\n${invalid} group(s) are invalid; fix the plan file first. Nothing was changed.`);
  if (!flag('yes')) {
    console.log(`\nDry run: ${groups.length} group(s) would be merged on ${host}. Re-run with --yes to apply.`);
    process.exit(0);
  }

  const appliedFile = file.replace(/\.json$/i, '') + '.applied.json';
  const applied = fs.existsSync(appliedFile) ? JSON.parse(fs.readFileSync(appliedFile, 'utf8')) : { supabase_host: host, merges: [] };
  const save = () => fs.writeFileSync(appliedFile, `${JSON.stringify(applied, null, 2)}\n`);
  let okCount = 0;
  for (const g of groups) {
    if (applied.merges.some((m) => m.group === g.id && !m.undone_at)) { console.log(`${g.id}: already applied, skipped`); continue; }
    const { data, error } = await sb.rpc('merge_products_into_variants', {
      p: {
        primary_id: g.primary_id,
        name_en: g.name_en,
        name_ar: g.name_ar,
        note: `color merge ${g.id}`,
        members: g.members.map((m) => ({ product_id: m.product_id, color: m.color, color_ar: m.color_ar || null })),
      },
    });
    if (error) { console.log(`${g.id}: FAILED – ${error.message} (nothing changed for this group)`); continue; }
    okCount++;
    applied.merges.push({ group: g.id, name_en: g.name_en, merge_id: data.merge_id, primary_id: data.primary_id, variants: data.variants, applied_at: new Date().toISOString() });
    save();
    console.log(`${g.id}: merged into ${data.primary_id} (${data.variants.length} colors)`);
  }
  console.log(`\n${okCount}/${groups.length} group(s) merged. Undo information: ${appliedFile}`);
  process.exit(okCount === groups.length ? 0 : 1);
}

if (command === 'undo') {
  const file = opt('applied');
  if (!file) die('undo needs --applied <file>');
  const applied = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (applied.supabase_host && applied.supabase_host !== host) die(`These merges were applied on ${applied.supabase_host}, but the environment points to ${host}.`);
  const only = opt('group');
  const targets = applied.merges.filter((m) => !m.undone_at && (!only || m.group === only));
  if (!targets.length) die('Nothing to undo.');
  for (const m of targets) console.log(`${m.group}: ${m.name_en} (merge ${m.merge_id})`);
  if (!flag('yes')) { console.log(`\nDry run: ${targets.length} merge(s) would be undone on ${host}. Re-run with --yes.`); process.exit(0); }
  let failed = 0;
  for (const m of targets) {
    const { error } = await sb.rpc('unmerge_product_variants', { p_merge_id: m.merge_id });
    if (error) { failed++; console.log(`${m.group}: FAILED – ${error.message}`); continue; }
    m.undone_at = new Date().toISOString();
    fs.writeFileSync(file, `${JSON.stringify(applied, null, 2)}\n`);
    console.log(`${m.group}: restored`);
  }
  process.exit(failed ? 1 : 0);
}
