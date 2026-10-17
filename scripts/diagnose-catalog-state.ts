import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

function parseEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function fetchAll(client: any): Promise<Row[]> {
  const out: Row[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await client.from('products').select('*').range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return out;
}

function hasImage(row: Row): boolean {
  return !!String(row.image ?? row.image_url ?? '').trim();
}

function hasPrice(row: Row): boolean {
  const price = Number(row.price ?? row.price_egp ?? 0);
  return Number.isFinite(price) && price > 0;
}

async function main() {
  parseEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Missing Supabase credentials');
  const client = createClient(url, key);
  const rows = await fetchAll(client);

  const active = rows.filter((r) => r.is_active !== false);
  const approved = rows.filter((r) => r.client_approved === true);
  const inStock = rows.filter((r) => Number(r.stock ?? r.stock_count ?? 0) > 0);
  const activeWithImage = active.filter(hasImage);
  const activeWithPrice = active.filter(hasPrice);
  const missingCategory = rows.filter((r) => !String(r.category ?? '').trim());

  const dist = new Map<string, number>();
  for (const row of active) {
    const keyCat = String(row.category ?? '').trim() || 'Uncategorized';
    dist.set(keyCat, (dist.get(keyCat) ?? 0) + 1);
  }

  const broken = rows.filter((r) => {
    const activeFlag = r.is_active !== false;
    return activeFlag && (!hasImage(r) || !hasPrice(r) || !String(r.category ?? '').trim());
  });

  console.log(
    JSON.stringify(
      {
        totalProducts: rows.length,
        activeProducts: active.length,
        clientApprovedProducts: approved.length,
        stockPositiveProducts: inStock.length,
        activeWithImage: activeWithImage.length,
        activeWithPrice: activeWithPrice.length,
        categoryDistributionForActive: Object.fromEntries(Array.from(dist.entries()).sort((a, b) => b[1] - a[1]).slice(0, 40)),
        productsMissingCategory: missingCategory.length,
        sampleActiveProducts: active.slice(0, 10).map((r) => ({
          id: r.id ?? null,
          name: r.name_en ?? r.name ?? null,
          category: r.category ?? null,
          price: r.price ?? r.price_egp ?? null,
          stock: r.stock ?? r.stock_count ?? null,
        })),
        sampleBrokenProducts: broken.slice(0, 10).map((r) => ({
          id: r.id ?? null,
          name: r.name_en ?? r.name ?? null,
          category: r.category ?? null,
          hasImage: hasImage(r),
          hasPrice: hasPrice(r),
          isActive: r.is_active !== false,
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});

