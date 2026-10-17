/**
 * Dry-run scrape + classification summaries for external retail sources (Elalfy categories).
 *
 * npx tsx scripts/audit-external-source-catalog.ts
 */
import { classifyElalfyProduct } from '@/lib/import/elalfy/normalize';
import type { ElalfyAuditSummary, ElalfyCategorySlug } from '@/lib/import/elalfy/types';
import { scrapeElalfyCategory } from '@/lib/import/elalfy/scrape';

const CATEGORIES: ElalfyCategorySlug[] = ['grinders', 'kitchen-appliances', 'espresso-machines'];

async function auditElalfy(cat: ElalfyCategorySlug): Promise<ElalfyAuditSummary> {
  const { rows } = await scrapeElalfyCategory(cat);
  let importable = 0;
  let skipped = 0;
  const sampleImportable: ElalfyAuditSummary['sampleImportable'] = [];
  const sampleSkipped: ElalfyAuditSummary['sampleSkipped'] = [];
  let missingTitle = 0;
  let missingPrice = 0;
  let missingImage = 0;

  for (const row of rows) {
    const c = classifyElalfyProduct(row, cat);
    if (!c.title?.trim()) missingTitle += 1;
    if (c.priceEgp == null || c.priceEgp <= 0) missingPrice += 1;
    if (!c.imageUrl?.trim()) missingImage += 1;
    if (c.skip) {
      skipped += 1;
      if (sampleSkipped.length < 12) sampleSkipped.push(c);
    } else {
      importable += 1;
      if (sampleImportable.length < 10) sampleImportable.push(c);
    }
  }

  return {
    source: 'elalfy',
    category: cat,
    found: rows.length,
    importable,
    skipped,
    sampleImportable,
    sampleSkipped,
    missingFields: { missingTitle, missingPrice, missingImage },
  };
}

async function main() {
  const out = {
    timestamp: new Date().toISOString(),
    elalfy: [] as ElalfyAuditSummary[],
  };
  for (const cat of CATEGORIES) {
    // eslint-disable-next-line no-console
    console.error(`Auditing Elalfy: ${cat}…`);
    out.elalfy.push(await auditElalfy(cat));
  }
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
