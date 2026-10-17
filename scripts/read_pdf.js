const { PDFParse } = require('pdf-parse');
const fs = require('fs');
const path = require('path');

async function main() {
  const file = process.argv[2];
  const outFile = process.argv[3];
  const buf = fs.readFileSync(file);

  const parser = new PDFParse();
  try {
    const data = await parser.parse(buf);
    const out = outFile ? fs.createWriteStream(outFile) : process.stdout;
    out.write(`PAGES: ${data.numpages}\n`);
    out.write(data.text);
    if (outFile) out.end();
  } catch(e) {
    process.stderr.write('PARSE ERROR: ' + e.message + '\n');
    process.exit(1);
  }
}

main();
