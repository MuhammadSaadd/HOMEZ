/** Client-safe CSV parsing (RFC 4180-style quoted fields). */

function stripBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeHeaderCell(cell: string) {
  return cell.trim().replace(/\s+/g, '_').toLowerCase();
}

/** One logical CSV row per line; commas inside `"..."` are preserved. Catalog export rows do not span lines. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    const next = line[i + 1];
    if (inQuotes) {
      if (c === '"' && next === '"') {
        cur += '"';
        i += 1;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cur += c;
      }
      continue;
    }
    if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      cells.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  cells.push(cur);
  return cells;
}

export function parseCsvText(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const raw = stripBom(text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')).trimEnd();
  const lines = raw.split('\n').filter((line) => line.trim());
  if (lines.length === 0) return { headers: [], rows: [] };
  const headerCells = splitCsvLine(lines[0]);
  const headers = headerCells.map(normalizeHeaderCell);
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < lines.length; r += 1) {
    const vals = splitCsvLine(lines[r]);
    if (!vals.some((cell) => String(cell).trim())) continue;
    const record: Record<string, string> = {};
    headers.forEach((h, i) => {
      record[h] = String(vals[i] ?? '').trim();
    });
    rows.push(record);
  }
  return { headers, rows };
}

export function normalizeDedupeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function parseBoolLoose(value: string | undefined): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

export function parseNumberLoose(value: string | undefined, fallback = 0) {
  if (value == null || !String(value).trim()) return fallback;
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}
