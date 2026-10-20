// Applies the owner-approved prices from catalog/price-proposals.csv (status starts with "PROPOSAL"), only where price is still NULL.
// Exceptions (conflicting variant) are listed in EXCLUDE. Newly priced SKUs get stock 0 / out of stock until the client confirms availability.
const fs = require('fs');
const EXCLUDE = { 'BRIVA-BRIVABARISTADUALBOILER28LITERCAPACITYDARKGREY': 'priced listing is the silver variant; client row is dark grey' };
const lines = fs.readFileSync(__dirname + '/price-proposals.csv', 'utf8').trim().split(/\r?\n/);
const head = lines.shift().split(',');
const out = [];
const skipped = [];
for (const l of lines) {
  const cols = []; let cur = '', q = false;
  for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { cols.push(cur); cur = ''; } else cur += ch; }
  cols.push(cur);
  const r = Object.fromEntries(head.map((h, i) => [h, cols[i]]));
  if (!/^PROPOSAL/.test(r.status) || !r.proposed_selling_price_egp) continue;
  if (EXCLUDE[r.sku]) { skipped.push(r.sku + ': ' + EXCLUDE[r.sku]); continue; }
  const price = Number(r.proposed_selling_price_egp);
  const q1 = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  out.push(`with u as (update public.products set price=${price}, price_egp=${price}, stock=0, stock_count=0, in_stock=false where sku=${q1(r.sku)} and price is null returning id, sku)
insert into public.admin_audit_log (actor, action, record_table, record_id, detail) select null, 'price.approve', 'products', id::text, jsonb_build_object('sku', sku, 'price_egp', ${price}, 'source', 'catalog/price-proposals.csv', 'approved_by', 'owner (chat approval 2026-10-21)') from u;`);
}
fs.writeFileSync(__dirname + '/../supabase/seed/approved_prices.sql', '-- Owner-approved prices (idempotent: only fills NULL prices).\n' + out.join('\n') + '\n');
console.log('statements', out.length, 'skipped', skipped);
