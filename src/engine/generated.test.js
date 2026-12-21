import { expect, test } from 'vitest';
import { generate, toBankCsv, toSignedCsv } from '../../scripts/gen-statement.mjs';
import { score } from '../../scripts/score-statement.mjs';
import { detectSubscriptions, parseStatementCsv } from './detect.js';

// Known limits, kept visible here so a fix shows up as a test to update rather than going unnoticed.
const EXPECTED_MISSES = new Set(['refrens invoicing']); // nothing in "REFRENS INVOICING" says software
const EXPECTED_FALSE_POSITIVES = [];

test.each([
  ['bank export', toBankCsv],
  ['signed-amount export', toSignedCsv],
])('a generated two-year statement (%s) is read the way the answer key says', (_, toCsv) => {
  const { rows, key } = generate({ years: 2, perDay: 20, seed: 11 });
  const result = detectSubscriptions(parseStatementCsv(toCsv(rows)), { asOf: new Date(key.period.to) });
  const { items, falsePositives } = score(result, key);

  const wrong = items.filter((i) => !i.ok && !EXPECTED_MISSES.has(i.vendor)).map((i) => `${i.vendor}: ${i.problems.join('; ')}`);
  expect(wrong).toEqual([]);
  expect(falsePositives.map((s) => s.vendor)).toEqual(EXPECTED_FALSE_POSITIVES);
  expect(result.period).toEqual(key.period);
});

test('once the user counts the unknown tool as software, every planted subscription is right', () => {
  const { rows, key } = generate({ years: 2, perDay: 20, seed: 11 });
  const result = detectSubscriptions(parseStatementCsv(toBankCsv(rows)), {
    asOf: new Date(key.period.to),
    corrections: { 'refrens invoicing': true },
  });
  const { items, falsePositives } = score(result, key);
  expect(items.filter((i) => !i.ok).map((i) => i.vendor)).toEqual([]);
  expect(falsePositives).toEqual([]);
  expect(result.totalMonthly).toBe(key.softwareMonthlyNow);
});

test('a bank that cuts narrations to 25 characters still yields every known tool', () => {
  const { rows, key } = generate({ years: 2, perDay: 20, seed: 5, truncate: 25 });
  const result = detectSubscriptions(parseStatementCsv(toBankCsv(rows)), { asOf: new Date(key.period.to) });
  const { items, falsePositives } = score(result, key);
  expect(items.filter((i) => !i.ok && !EXPECTED_MISSES.has(i.vendor)).map((i) => `${i.vendor}: ${i.problems}`)).toEqual([]);
  expect(falsePositives).toEqual([]);
});

test('three lakh rows do not overflow the stack', () => {
  const rows = Array.from({ length: 300000 }, (_, i) => ({
    date: new Date(Date.UTC(2020, 0, 1) + (i % 1800) * 86400000).toISOString().slice(0, 10),
    description: i % 30 ? `UPI PAYEE ${i % 977}` : 'SLACK TECHNOLOGIES',
    amount: 100 + (i % 50),
  }));
  expect(() => detectSubscriptions(rows)).not.toThrow();
});
