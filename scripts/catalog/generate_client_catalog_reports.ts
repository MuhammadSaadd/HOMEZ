import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

function parseEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

function s(v: unknown) {
  return typeof v === 'string' ? v.trim() : '';
}

function n(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function shortNote(v: unknown) {
  const text = s(v).replace(/\s+/g, ' ');
  if (!text) return '';
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

function yesNo(flag: boolean) {
  return flag ? 'Yes' : 'No';
}

function csvEscape(v: unknown) {
  const t = String(v ?? '');
  if (t.includes('"') || t.includes(',') || t.includes('\n')) {
    return `"${t.replace(/"/g, '""')}"`;
  }
  return t;
}

function byKeyCount(values: string[]) {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase env variables.');

  const supabase = createClient(url, key);
  const res = await supabase
    .from('products')
    .select('name,brand,model,category,subcategory,price,price_egp,market_lowest_price_egp,image_status,client_approved,hidden,source_confidence,source_notes,is_active,deleted_at')
    .is('deleted_at', null);

  if (res.error) throw new Error(res.error.message);
  const rows = (res.data ?? []) as Row[];

  const mapped = rows.map((r) => {
    const priceEgp = n(r.price_egp) ?? n(r.price);
    const marketLowest = n(r.market_lowest_price_egp);
    const imageStatus = s(r.image_status) || 'missing';
    const approved = Boolean(r.client_approved === true);
    const hidden = Boolean(r.hidden === true);
    const active = Boolean(r.is_active === true);
    return {
      product_name: s(r.name),
      brand: s(r.brand),
      model: s(r.model),
      category: s(r.category) || 'Uncategorized',
      subcategory: s(r.subcategory) || 'General',
      price_egp: priceEgp,
      market_lowest_price_egp: marketLowest,
      image_status: imageStatus,
      approval_status: approved ? 'Approved' : 'Pending',
      hidden_status: hidden ? 'Hidden' : 'Visible',
      source_confidence: s(r.source_confidence) || 'medium',
      source_notes: shortNote(r.source_notes),
      is_active: active,
    };
  });

  const visible = mapped.filter((r) => r.hidden_status === 'Visible');
  const hiddenRows = mapped.filter((r) => r.hidden_status === 'Hidden');

  const reportsDir = path.join(process.cwd(), 'reports');
  fs.mkdirSync(reportsDir, { recursive: true });

  // CSV
  const csvHeader = [
    'product_name',
    'brand',
    'model',
    'category',
    'subcategory',
    'price_egp',
    'market_lowest_price_egp',
    'image_status',
    'approval_status',
    'hidden_status',
    'source_confidence',
    'source_notes',
    'is_active',
  ];
  const csvLines = [csvHeader.join(',')];
  for (const r of mapped) {
    csvLines.push([
      r.product_name,
      r.brand,
      r.model,
      r.category,
      r.subcategory,
      r.price_egp ?? '',
      r.market_lowest_price_egp ?? '',
      r.image_status,
      r.approval_status,
      r.hidden_status,
      r.source_confidence,
      r.source_notes,
      yesNo(r.is_active),
    ].map(csvEscape).join(','));
  }
  fs.writeFileSync(path.join(reportsDir, 'client_product_catalog.csv'), csvLines.join('\n'), 'utf8');

  // Markdown main listing
  const categoryMap = new Map<string, typeof visible>();
  for (const r of visible) {
    if (!categoryMap.has(r.category)) categoryMap.set(r.category, []);
    categoryMap.get(r.category)!.push(r);
  }

  const md: string[] = [];
  md.push('# Client Product Catalog');
  md.push('');
  md.push('Prepared from Supabase `public.products` (excluding deleted rows).');
  md.push('');

  for (const [category, items] of Array.from(categoryMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    md.push(`## ${category}`);
    md.push('');
    const subMap = new Map<string, typeof items>();
    for (const it of items) {
      if (!subMap.has(it.subcategory)) subMap.set(it.subcategory, []);
      subMap.get(it.subcategory)!.push(it);
    }
    for (const [sub, subItems] of Array.from(subMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      md.push(`### ${sub}`);
      md.push('');
      md.push('| Product | Brand | Model | Price EGP | Market Lowest EGP | Image | Approval | Confidence |');
      md.push('|---|---|---|---:|---:|---|---|---|');
      for (const it of subItems) {
        md.push(`| ${it.product_name} | ${it.brand || '-'} | ${it.model || '-'} | ${it.price_egp ?? '-'} | ${it.market_lowest_price_egp ?? '-'} | ${it.image_status} | ${it.approval_status} | ${it.source_confidence} |`);
      }
      const notes = subItems.filter((x) => x.source_notes).slice(0, 10);
      if (notes.length > 0) {
        md.push('');
        md.push('Notes:');
        for (const nrow of notes) md.push(`- ${nrow.product_name}: ${nrow.source_notes}`);
      }
      md.push('');
    }
  }

  md.push('## Hidden / Needs Review');
  md.push('');
  if (hiddenRows.length === 0) {
    md.push('No hidden products.');
  } else {
    md.push('| Product | Category | Subcategory | Approval | Image | Confidence | Note |');
    md.push('|---|---|---|---|---|---|---|');
    for (const it of hiddenRows) {
      md.push(`| ${it.product_name} | ${it.category} | ${it.subcategory} | ${it.approval_status} | ${it.image_status} | ${it.source_confidence} | ${it.source_notes || '-'} |`);
    }
  }
  md.push('');
  fs.writeFileSync(path.join(reportsDir, 'client_product_catalog.md'), md.join('\n'), 'utf8');

  // Summary markdown
  const total = mapped.length;
  const missingImages = mapped.filter((r) => !['ready', 'uploaded', 'clean'].includes(r.image_status.toLowerCase())).length;
  const missingPrices = mapped.filter((r) => r.price_egp === null && r.market_lowest_price_egp === null).length;
  const pendingApproval = mapped.filter((r) => r.approval_status !== 'Approved').length;
  const hiddenCount = hiddenRows.length;
  const activeReady = mapped.filter((r) => r.is_active).length;
  const categoryCounts = byKeyCount(mapped.map((r) => r.category));
  const subcategoryCounts = byKeyCount(mapped.map((r) => `${r.category} / ${r.subcategory}`));

  const summary: string[] = [];
  summary.push('# Client Product Catalog Summary');
  summary.push('');
  summary.push(`- Total products: **${total}**`);
  summary.push(`- Missing images: **${missingImages}**`);
  summary.push(`- Missing prices: **${missingPrices}**`);
  summary.push(`- Pending approval: **${pendingApproval}**`);
  summary.push(`- Hidden: **${hiddenCount}**`);
  summary.push(`- Active/ready: **${activeReady}**`);
  summary.push('');
  summary.push('## Products by Category');
  summary.push('');
  for (const [k, c] of categoryCounts) summary.push(`- ${k}: **${c}**`);
  summary.push('');
  summary.push('## Products by Subcategory');
  summary.push('');
  for (const [k, c] of subcategoryCounts) summary.push(`- ${k}: **${c}**`);
  summary.push('');

  fs.writeFileSync(path.join(reportsDir, 'client_product_catalog_summary.md'), summary.join('\n'), 'utf8');

  console.log(JSON.stringify({
    total_products_included: total,
    category_counts: Object.fromEntries(categoryCounts),
    hidden_review_count: hiddenCount,
    ready_active_count: activeReady,
    errors: 0,
  }));
}

main().catch((e) => {
  console.error(e.message || String(e));
  process.exit(1);
});
