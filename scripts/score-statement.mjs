// Scores Unspend's detection on a generated statement against its answer key.
//   npm run score -- test-data/statement-large.csv
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { detectSubscriptions, normalizeVendor, parseStatementCsv } from '../src/engine/detect.js';

// Compares a detection result with the key; returns per-item verdicts plus anything found that isn't software.
export function score(result, key) {
  const found = new Map(result.subscriptions.map((s) => [s.vendor, s]));
  const items = key.software.map((exp) => {
    const got = found.get(normalizeVendor(exp.narration).vendor);
    found.delete(normalizeVendor(exp.narration).vendor);
    const status = got ? (got.possiblyCancelled ? 'stopped' : 'active') : null;
    const problems = !got
      ? ['not found']
      : [
          got.cadence !== exp.cadence && !(exp.charges === 1 && got.cadence === 'unconfirmed') && `cadence ${got.cadence}, expected ${exp.cadence}`,
          status !== exp.status && `shown as ${status}, expected ${exp.status}`,
          exp.priceIncrease !== null && got.priceIncrease !== exp.priceIncrease && `price-up flag ${got.priceIncrease}, expected ${exp.priceIncrease}`,
        ].filter(Boolean);
    return { vendor: exp.vendor, expected: exp, got, ok: problems.length === 0, problems };
  });
  return { items, falsePositives: [...found.values()] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npm run score -- test-data/statement-large.csv');
  const key = JSON.parse(readFileSync(file.replace(/(-signed)?\.csv$/, '.answer.json'), 'utf8'));
  const t0 = performance.now();
  const rows = parseStatementCsv(readFileSync(file, 'utf8'));
  const t1 = performance.now();
  const result = detectSubscriptions(rows, { asOf: new Date(key.period.to) });
  const t2 = performance.now();
  const { items, falsePositives } = score(result, key);
  const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  console.log(`${file}: ${rows.length.toLocaleString('en-IN')} rows read in ${Math.round(t1 - t0)} ms, analysed in ${Math.round(t2 - t1)} ms\n`);
  for (const it of items) console.log(`${it.ok ? 'PASS' : 'MISS'}  ${it.vendor.padEnd(18)} ${it.ok ? '' : it.problems.join('; ')}${it.expected.note && !it.ok ? `  (${it.expected.note})` : ''}`);
  for (const fp of falsePositives) console.log(`FALSE ${fp.vendor.padEnd(18)} counted as software but is not (${inr(fp.monthlyCost)} a month)`);
  const passed = items.filter((i) => i.ok).length;
  console.log(`\n${passed}/${items.length} subscriptions right, ${falsePositives.length} false positive(s)`);
  console.log(`Software per month: Unspend says ${inr(result.totalMonthly)}, answer key says ${inr(key.softwareMonthlyNow)}`);
}
