import { readFileSync, writeFileSync } from 'fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const file = process.argv[2];
const outFile = process.argv[3];

const data = new Uint8Array(readFileSync(file));
const doc = await getDocument({ data, useSystemFonts: true }).promise;
const numPages = doc.numPages;

let allText = `PAGES: ${numPages}\n\n`;

for (let i = 1; i <= numPages; i++) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const strings = content.items.map(item => item.str);
  const pageText = strings.join(' ');
  allText += `=== PAGE ${i} ===\n${pageText}\n\n`;
}

if (outFile) {
  writeFileSync(outFile, allText, 'utf8');
  console.log(`Written ${allText.length} chars to ${outFile}`);
} else {
  process.stdout.write(allText);
}
