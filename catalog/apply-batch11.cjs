// Applies only batch 11, in two bounded requests (10 + 5), then verifies the writes.
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

for (const line of fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
  if (match) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
}
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const records = require('./research/batch11_source_supplied_specs.cjs');
const entries = Object.entries(records);

(async () => {
  for (let offset = 0; offset < entries.length; offset += 10) {
    const batch = entries.slice(offset, offset + 10);
    await Promise.all(batch.map(async ([sku, record]) => {
      const update = { specs: record.specs, specifications: record.specs, source_notes: record.notes };
      const result = await supabase.from('products').update(update).eq('sku', sku).select('sku,specs').single();
      if (result.error) throw new Error(`${sku}: ${result.error.message}`);
      if (!result.data?.specs || Object.keys(result.data.specs).length === 0) throw new Error(`${sku}: verification returned no specs`);
    }));
    console.log(`verified batch ${offset / 10 + 1}: ${batch.length} records`);
  }
  console.log(`applied: ${entries.length}`);
})().catch((error) => { console.error(error.message); process.exit(1); });
