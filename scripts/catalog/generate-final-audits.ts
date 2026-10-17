import fs from 'node:fs/promises';
import path from 'node:path';
import { parseCsvText } from '@/lib/catalogCsv';

type Row = Record<string, string>;

const ROOT = process.cwd();
const IMPORT_DIR = path.join(ROOT, 'data', 'import');
const FINAL_DIR = path.join(IMPORT_DIR, 'final');
const BATCHES_DIR = path.join(IMPORT_DIR, 'batches');
const AUDIT_DIR = path.join(IMPORT_DIR, 'audit');
const ARCHIVE_DIR = path.join(IMPORT_DIR, 'archive');

const READY_FILES = [
  path.join(FINAL_DIR, 'coffee_final_ready.csv'),
  path.join(FINAL_DIR, 'coffee_machines_final_ready.csv'),
  path.join(FINAL_DIR, 'small_appliances_final_ready.csv'),
];

const PDF_REFERENCE_EXPECTED = [
  'Coffee',
  'Coffee Machines',
  'Small Appliances',
  'Spare Parts',
  'Personal Care',
  'Health Care',
];

function asNum(value: string): number {
  const n = Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
}

function parseJsonField<T>(value: string): { ok: boolean; data?: T } {
  try {
    const data = JSON.parse(value);
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

function normalizeKey(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, ' ');
}

function listCsvRecursively(dir: string): Promise<string[]> {
  async function walk(current: string): Promise<string[]> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) files.push(...await walk(full));
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.csv')) files.push(full);
    }
    return files;
  }
  return walk(dir);
}

function rel(p: string): string {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}

function expectedCategoryForFile(file: string): string {
  const base = path.basename(file).toLowerCase();
  if (base.startsWith('coffee_machines')) return 'coffee machines';
  if (base.startsWith('coffee_')) return 'coffee';
  if (base.startsWith('small_appliances')) return 'small appliances';
  return '';
}

async function buildImportReadinessAudit() {
  const report: {
    generated_at: string;
    files_checked: string[];
    checks: string[];
    per_file: Record<string, unknown>;
    summary: Record<string, number>;
    pdf_reference_categories_expected: string[];
    category_alignment: {
      expected: string[];
      present_in_final_ready_set: string[];
      missing_in_final_ready_set: string[];
    };
  } = {
    generated_at: new Date().toISOString(),
    files_checked: READY_FILES.map(rel),
    checks: [
      'price not 0 or 1',
      'reasonable price bounds',
      'category matches target file',
      'duplicate brand+model in file',
      'brand appears clean',
      'image present',
      'images JSON valid',
      'specifications JSON valid',
      'key_features JSON valid',
      'is_active=false',
      'activation_status=ready',
    ],
    per_file: {},
    summary: {
      total_rows: 0,
      rows_with_issues: 0,
      price_zero_or_one: 0,
      crazy_price: 0,
      category_mismatch: 0,
      duplicate_brand_model: 0,
      invalid_brand: 0,
      missing_image: 0,
      invalid_images_json: 0,
      invalid_specs_json: 0,
      invalid_key_features_json: 0,
      is_active_not_false: 0,
      activation_status_not_ready: 0,
    },
    pdf_reference_categories_expected: PDF_REFERENCE_EXPECTED,
    category_alignment: {
      expected: PDF_REFERENCE_EXPECTED,
      present_in_final_ready_set: [],
      missing_in_final_ready_set: [],
    },
  };

  const presentCategoriesSet = new Set<string>();

  for (const file of READY_FILES) {
    const text = await fs.readFile(file, 'utf8');
    const { rows } = parseCsvText(text);
    const expectedCategory = expectedCategoryForFile(file);
    const brandModelSeen = new Set<string>();
    const duplicateBrandModel = new Set<string>();
    const issues: Array<{ row: number; name: string; problems: string[] }> = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const rowNum = i + 2;
      const problems: string[] = [];
      const name = r.name ?? '';
      const price = asNum(r.price);
      const category = normalizeKey(r.category ?? '');
      if (category) {
        presentCategoriesSet.add(
          category
            .replace(/\bcare\b/, (m) => m.charAt(0).toUpperCase() + m.slice(1))
            .replace(/\b\w/g, (m) => m.toUpperCase()),
        );
      }

      if (price === 0 || price === 1) {
        problems.push(`price suspicious=${price}`);
        report.summary.price_zero_or_one += 1;
      }
      if (!Number.isFinite(price) || price < 5 || price > 250000) {
        problems.push(`crazy/invalid price=${String(r.price)}`);
        report.summary.crazy_price += 1;
      }
      if (expectedCategory && category !== expectedCategory) {
        problems.push(`category mismatch expected=${expectedCategory} got=${category || 'empty'}`);
        report.summary.category_mismatch += 1;
      }

      const brand = normalizeKey(r.brand ?? '');
      const model = normalizeKey(r.model ?? '');
      if (!brand || brand.length < 2 || brand.length > 80 || /https?:\/\//i.test(brand)) {
        problems.push(`invalid brand=${r.brand ?? ''}`);
        report.summary.invalid_brand += 1;
      }
      if (brand && model) {
        const key = `${brand}||${model}`;
        if (brandModelSeen.has(key)) {
          duplicateBrandModel.add(key);
          problems.push(`duplicate brand+model=${key}`);
          report.summary.duplicate_brand_model += 1;
        }
        brandModelSeen.add(key);
      }

      if (!String(r.image ?? '').trim()) {
        problems.push('missing image');
        report.summary.missing_image += 1;
      }

      const imagesRaw = String(r.images ?? '').trim();
      if (!imagesRaw) {
        problems.push('images json missing');
        report.summary.invalid_images_json += 1;
      } else {
        const parsed = parseJsonField<unknown>(imagesRaw);
        if (!parsed.ok || !Array.isArray(parsed.data)) {
          problems.push('images json invalid');
          report.summary.invalid_images_json += 1;
        }
      }

      const specsParsed = parseJsonField<unknown>(String(r.specifications ?? '').trim());
      if (!specsParsed.ok || Array.isArray(specsParsed.data) || typeof specsParsed.data !== 'object' || specsParsed.data === null) {
        problems.push('specifications json invalid');
        report.summary.invalid_specs_json += 1;
      }

      const kfParsed = parseJsonField<unknown>(String(r.key_features ?? '').trim());
      if (!kfParsed.ok || !Array.isArray(kfParsed.data)) {
        problems.push('key_features json invalid');
        report.summary.invalid_key_features_json += 1;
      }

      if (normalizeKey(String(r.is_active ?? '')) !== 'false') {
        problems.push(`is_active must be false, got=${r.is_active ?? ''}`);
        report.summary.is_active_not_false += 1;
      }
      if (normalizeKey(String(r.activation_status ?? '')) !== 'ready') {
        problems.push(`activation_status must be ready, got=${r.activation_status ?? ''}`);
        report.summary.activation_status_not_ready += 1;
      }

      if (problems.length > 0) {
        issues.push({ row: rowNum, name, problems });
        report.summary.rows_with_issues += 1;
      }
      report.summary.total_rows += 1;
    }

    report.per_file[rel(file)] = {
      rows: rows.length,
      expected_category: expectedCategory,
      issue_rows: issues.length,
      duplicate_brand_model_keys: Array.from(duplicateBrandModel).slice(0, 200),
      sample_issues: issues.slice(0, 120),
    };
  }

  const presentNormalized = new Set(Array.from(presentCategoriesSet).map((x) => normalizeKey(x)));
  const expectedNorm = PDF_REFERENCE_EXPECTED.map((x) => normalizeKey(x));
  const presentSorted = Array.from(presentCategoriesSet).sort((a, b) => a.localeCompare(b));
  report.category_alignment.present_in_final_ready_set = presentSorted;
  report.category_alignment.missing_in_final_ready_set = PDF_REFERENCE_EXPECTED.filter(
    (c) => !presentNormalized.has(normalizeKey(c)),
  );

  await fs.writeFile(
    path.join(FINAL_DIR, 'import_readiness_audit.json'),
    JSON.stringify(report, null, 2),
    'utf8',
  );
}

async function buildCleanupPlan() {
  const [batchCsvs, finalCsvs, auditCsvs, archivedCsvs] = await Promise.all([
    listCsvRecursively(BATCHES_DIR),
    listCsvRecursively(FINAL_DIR),
    listCsvRecursively(AUDIT_DIR),
    listCsvRecursively(ARCHIVE_DIR),
  ]);

  const archiveBaseNames = new Set(archivedCsvs.map((f) => path.basename(f).toLowerCase()));
  const keep_files = [
    ...READY_FILES.map(rel),
    rel(path.join(FINAL_DIR, 'import_readiness_audit.json')),
    rel(path.join(FINAL_DIR, 'FINAL_IMPORT_INSTRUCTIONS.md')),
  ];

  const archive_files: Array<{ file: string; reason: string }> = [];
  const delete_candidates: Array<{ file: string; reason: string }> = [];

  for (const f of batchCsvs) {
    const base = path.basename(f).toLowerCase();
    const r = rel(f);
    if (base.includes('final') || base.includes('master_') || base.includes('review') || base.includes('balanced')) {
      archive_files.push({ file: r, reason: 'Intermediate/legacy batch output; keep out of final import set.' });
    } else {
      archive_files.push({ file: r, reason: 'Not part of final category-ready import.' });
    }
    if (archiveBaseNames.has(base)) {
      delete_candidates.push({ file: r, reason: 'Already represented in data/import/archive snapshot.' });
    }
  }

  for (const f of auditCsvs) {
    const r = rel(f);
    archive_files.push({ file: r, reason: 'Audit artifact; keep archived for traceability.' });
    if (archiveBaseNames.has(path.basename(f).toLowerCase())) {
      delete_candidates.push({ file: r, reason: 'Duplicate of archived audit artifact.' });
    }
  }

  for (const f of finalCsvs) {
    const r = rel(f);
    if (READY_FILES.includes(f)) continue;
    if (r.includes('/review/') || r.includes('/rejected/')) {
      archive_files.push({ file: r, reason: 'Review/rejected set, not for ready import.' });
    } else if (/spare_parts_final_ready|personal_care_final_ready|health_care_final_ready/i.test(path.basename(f))) {
      archive_files.push({ file: r, reason: 'Valid future phase ready file; hold for later import wave.' });
    }
  }

  const unique = <T extends { file: string }>(arr: T[]) => {
    const map = new Map<string, T>();
    arr.forEach((x) => map.set(x.file, x));
    return Array.from(map.values()).sort((a, b) => a.file.localeCompare(b.file));
  };

  const plan = {
    generated_at: new Date().toISOString(),
    keep_files,
    archive_files: unique(archive_files),
    delete_candidates: unique(delete_candidates),
    reason: 'Conservative plan: keep final ready set for import, archive intermediate/audit datasets, and only mark duplicates as delete candidates.',
  };

  await fs.writeFile(
    path.join(FINAL_DIR, 'file_cleanup_plan.json'),
    JSON.stringify(plan, null, 2),
    'utf8',
  );
}

async function buildInstructions() {
  const md = `# FINAL IMPORT INSTRUCTIONS

## Exact CSVs to import (ready now)
- \`data/import/final/coffee_final_ready.csv\`
- \`data/import/final/coffee_machines_final_ready.csv\`
- \`data/import/final/small_appliances_final_ready.csv\`

## Exact files NOT to import now
- Any file under \`data/import/batches/\` (intermediate/master/legacy batches)
- Any file under \`data/import/final/review/\`
- Any file under \`data/import/final/rejected/\`
- Other final-ready categories (\`spare_parts\`, \`personal_care\`, \`health_care\`) until phase-2 activation plan

## Recommended import order
1. \`coffee_final_ready.csv\`
2. \`coffee_machines_final_ready.csv\`
3. \`small_appliances_final_ready.csv\`

## Recommended activation order
1. Keep all imported rows \`is_active=false\` initially.
2. Activate only rows with:
   - \`activation_status=ready\`
   - clean images / no unresolved image review flags
   - valid category mapping and pricing checks
3. Activate in category waves:
   - coffee capsules/beans first
   - coffee machines next
   - small appliances last

## Known risks
- Some rows may still have suspicious pricing and should be manually reviewed before activation.
- Legacy schema drift is possible (\`activation_status\`, \`image_flags\`, \`image_score\` may not exist in all environments); admin actions should use fallback payloads.
- Hard deletes can fail for products linked to order items; fallback path should deactivate instead.
- \`images\` / \`specifications\` / \`key_features\` JSON quality varies by source and should be validated using \`import_readiness_audit.json\`.

## PDF reference alignment note
The 2026 specialist + small-appliances PDFs align with these category families:
- Coffee
- Coffee Machines
- Small Appliances
- Spare Parts
- Personal Care
- Health Care

No new products should be invented from PDFs; use PDFs only to validate category/spec context for existing CSV rows.
`;
  await fs.writeFile(path.join(FINAL_DIR, 'FINAL_IMPORT_INSTRUCTIONS.md'), md, 'utf8');
}

async function main() {
  await buildImportReadinessAudit();
  await buildCleanupPlan();
  await buildInstructions();
  console.info('Generated: data/import/final/import_readiness_audit.json');
  console.info('Generated: data/import/final/file_cleanup_plan.json');
  console.info('Generated: data/import/final/FINAL_IMPORT_INSTRUCTIONS.md');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

