// Several statement files to one list of rows, each row labelled with the account it came from.
// Files of the same account are joined and their overlapping days counted once; different accounts
// stay apart, so a tool paid from two cards shows up as two charges.
import { normalizeVendor } from './detect.js';

const rowKey = (r) => `${r.date}|${r.amount}`; // not the description: the PDF and CSV of one account word it differently

function counts(rows) {
  const m = new Map();
  for (const r of rows) m.set(rowKey(r), (m.get(rowKey(r)) || 0) + 1);
  return m;
}

function describe({ name, rows }) {
  const used = rows.filter((r) => r.amount > 0 && r.date);
  let from = '9999';
  let to = '';
  for (const r of used) {
    if (r.date < from) from = r.date;
    if (r.date > to) to = r.date;
  }
  return { name, rows: used, from, to, payees: new Set(used.map((r) => normalizeVendor(r.description).vendor)) };
}

// Same account? Where the dates overlap, most charges must match. Where they don't (January's file, then
// February's), the files must share a fair part of their payees.
// Limit: two exports of one account with few payees in common are treated as two accounts.
function sameAccount(a, b) {
  const from = a.from > b.from ? a.from : b.from;
  const to = a.to < b.to ? a.to : b.to;
  const within = (f) => f.rows.filter((r) => r.date >= from && r.date <= to);
  const [ra, rb] = [within(a), within(b)];
  const smaller = Math.min(ra.length, rb.length);
  if (from < to && smaller) {
    const other = counts(rb);
    let shared = 0;
    for (const [k, n] of counts(ra)) shared += Math.min(n, other.get(k) || 0);
    return shared >= 2 && shared >= smaller / 2;
  }
  const common = [...a.payees].filter((p) => b.payees.has(p)).length;
  return common >= 2 && common >= Math.min(a.payees.size, b.payees.size) * 0.3;
}

// File names often carry the account number: keep its last four digits only.
const label = (name) =>
  name
    .replace(/\.[a-z]+$/i, '')
    .replace(/[\dxX*]{2,}(\d{4})(?!\d)/g, '••$1')
    .slice(0, 32);

export function mergeStatements(files) {
  const accounts = [];
  for (const file of files.map(describe).sort((a, b) => a.from.localeCompare(b.from))) {
    const match = accounts.find((acc) => acc.files.some((f) => sameAccount(f, file)));
    if (match) match.files.push(file);
    else accounts.push({ files: [file] });
  }

  const taken = new Set();
  return accounts.flatMap(({ files: own }) => {
    let account = label(own[0].name);
    for (let n = 2; taken.has(account); n++) account = `${label(own[0].name)} (${n})`;
    taken.add(account);
    const seen = new Map();
    return own.flatMap(({ rows }) => {
      const here = new Map();
      return rows
        .filter((r) => {
          const k = rowKey(r);
          here.set(k, (here.get(k) || 0) + 1);
          if (here.get(k) <= (seen.get(k) || 0)) return false; // an earlier file already has this charge
          seen.set(k, here.get(k));
          return true;
        })
        .map((r) => ({ ...r, account }));
    });
  });
}
