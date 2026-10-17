function sanitizeFilename(input: string) {
  return input
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '');
}

function escapeCsvCell(value: unknown) {
  if (value == null) return '';
  const text = String(value);
  if (text.includes('"') || text.includes(',') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
  if (typeof window === 'undefined') return;
  if (!Array.isArray(rows) || rows.length === 0) return;

  const columns = Array.from(
    rows.reduce<Set<string>>((acc, row) => {
      Object.keys(row).forEach((key) => acc.add(key));
      return acc;
    }, new Set<string>()),
  );
  if (columns.length === 0) return;

  const headerLine = columns.map((col) => escapeCsvCell(col)).join(',');
  const dataLines = rows.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  const csv = `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const baseName = sanitizeFilename(filename) || 'export';
  anchor.href = url;
  anchor.download = baseName.toLowerCase().endsWith('.csv') ? baseName : `${baseName}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
