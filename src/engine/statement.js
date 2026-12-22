// Turns an uploaded statement file (CSV, Excel or PDF) into rows. Runs entirely in the browser.
import { parseStatementCsv, parseStatementTable, toIso } from './detect.js';

const DATE = /^(\d{1,2})[\s/-]([A-Za-z]{3}|\d{1,2})[\s/,-]*(\d{2,4})\b/;
const AMOUNT = /(?<![\d.])((?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{2})(?:\s*(cr|dr)\b)?/gi;
// Card lines often show the foreign amount too ("USD 20.00 1,680.50"); only the INR figure counts.
const FOREIGN = /\b(usd|eur|gbp|sgd|aud|cad|aed)\s*([\d,]+\.\d{2})/gi;
const CREDIT_WORDS = /\b(salary|refund|reversal|interest credit|cashback|deposit)\b/i;

const num = (s) => Number(s.replace(/,/g, ''));

// A narration can also just end in "USD" before the rupee amount ("NOTION INC USD 2,400.00 97,600.00"), so the
// figure is dropped as foreign only if a rupee amount follows it and the two are not a charge and its balance.
function dropForeign(line, prevBalance) {
  return line.replace(FOREIGN, (whole, code, figure, at) => {
    const after = [...line.slice(at + whole.length).matchAll(AMOUNT)].map((m) => num(m[1]));
    if (!after.length) return whole;
    if (after.length === 1) {
      const a = num(figure);
      const isBalance = prevBalance === null ? after[0] / a < 15 || after[0] / a > 150 : Math.abs(Math.abs(prevBalance - after[0]) - a) < 0.01;
      if (isBalance) return whole;
    }
    return ` ${code} `;
  });
}

// Bank PDFs list: date, narration, [value date], withdrawal or deposit, balance.
// A text line can't say which column an amount sat in, so the balance moving down marks a debit.
export function parseStatementLines(lines) {
  const rows = [];
  let prevBalance = null;
  for (const raw of lines) {
    const line = dropForeign(raw, prevBalance).replace(/\s+/g, ' ');
    const m = line.trim().match(DATE);
    const date = m && toIso(m[0]);
    if (!date) continue;
    const amounts = [...line.matchAll(AMOUNT)];
    if (!amounts.length) continue;
    const rest = line.trim().slice(m[0].length);
    const description = rest.slice(0, rest.indexOf(amounts[0][0])).replace(/\s\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\s*$/, '').trim();

    let amount = num(amounts.at(-1)[1]);
    let debit;
    if (amounts.length >= 2) {
      amount = num(amounts.at(-2)[1]);
      const balance = num(amounts.at(-1)[1]);
      debit = prevBalance === null ? !CREDIT_WORDS.test(description) : balance < prevBalance;
      prevBalance = balance;
    } else {
      // Card statements: one amount per line, credits marked "Cr". Savings lines with one
      // amount are opening/closing balances; those carry no description worth keeping.
      debit = amounts[0][2]?.toLowerCase() !== 'cr' && !CREDIT_WORDS.test(description) && !/balance/i.test(description);
      if (/balance/i.test(description)) prevBalance = amount;
    }
    if (debit) rows.push({ date, description, amount });
  }
  return rows;
}

// Limit: text is grouped by rounded y position, which can merge or split rows on unusual layouts.
export async function extractPdfLines(data, password) {
  const pdfjs = await import('pdfjs-dist');
  const { default: workerSrc } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data, password });
  const lines = [];
  try {
    await readPages(await task.promise, lines);
  } finally {
    task.destroy(); // frees the statement from the pdf.js worker
  }
  return lines;
}

async function readPages(doc, lines) {
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    const byY = new Map();
    for (const it of items) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3);
      if (!byY.has(y)) byY.set(y, []);
      byY.get(y).push(it);
    }
    for (const [, its] of [...byY].sort((a, b) => b[0] - a[0])) {
      lines.push(its.sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(' '));
    }
  }
}

// Every sheet is read (banks split long statements across sheets); sheets without a statement header are skipped.
async function readExcel(file) {
  const { default: readXlsxFile } = await import('read-excel-file/browser'); // loaded only when a spreadsheet is dropped
  const sheets = await readXlsxFile(file);
  const rows = sheets.flatMap(({ data }) => {
    try {
      return parseStatementTable(data);
    } catch {
      return [];
    }
  });
  if (!rows.length) parseStatementTable(sheets[0]?.data ?? []); // no sheet matched: throw the explanation for the first
  return rows;
}

// Throws pdf.js's PasswordException for locked PDFs; the caller asks for the password and retries.
export async function readStatement(file, password) {
  if (/\.xls$/i.test(file.name)) {
    // Old binary .xls is not read; most banks also offer .xlsx or CSV.
    throw new Error('Old Excel (.xls) files are not supported yet. Open it in Excel or Sheets and save as .xlsx or CSV.');
  }
  if (/\.xlsx$/i.test(file.name)) return readExcel(file);
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return parseStatementCsv(await file.text());
  const rows = parseStatementLines(await extractPdfLines(new Uint8Array(await file.arrayBuffer()), password));
  if (!rows.length) throw new Error('No transactions found in this PDF. Try the CSV or Excel export from your bank instead.');
  return rows;
}
