import { test } from 'vitest';
import assert from 'node:assert/strict';
import { detectSubscriptions, summarize } from './detect.js';
import { mergeStatements } from './merge.js';
import { renewalsIcs } from './ics.js';

const asOf = new Date('2026-12-22');
const on = (day, months, description, amount) =>
  months.map((m) => ({ date: `2026-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`, description, amount }));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const analyse = (...files) => detectSubscriptions(mergeStatements(files), { asOf });
const bank = (months) => [
  ...on(1, months, 'NEFT RENT SHARMA ESTATES', 60000),
  ...on(3, months, 'SLACK TECHNOLOGIES', 4200),
  ...on(10, months, 'NOTION LABS INC USD', 2400),
];

test('overlapping exports of one account count each charge once', () => {
  const r = analyse({ name: 'jan-aug.csv', rows: bank(range(1, 8)) }, { name: 'jun-dec.csv', rows: bank(range(6, 12)) });
  assert.deepEqual(r.subscriptions.map((s) => [s.vendor, s.charges, s.cadence]), [['Slack', 12, 'monthly'], ['Notion', 12, 'monthly']]);
  assert.equal(r.totalMonthly, 6600);
  assert.equal(r.paidTwice.length, 0);
});

test('one file per month of the same account reads as one statement, in any order', () => {
  const files = [12, 10, 11, 9].map((m) => ({ name: `${m}.csv`, rows: bank([m]) }));
  const r = analyse(...files);
  assert.deepEqual(r.subscriptions.map((s) => [s.id, s.charges, s.cadence]), [['Slack', 4, 'monthly'], ['Notion', 4, 'monthly']]);
});

test('two identical charges on one day in one file are both kept', () => {
  const rows = [...bank([11, 12]), ...on(3, [11], 'SLACK TECHNOLOGIES', 4200)];
  assert.equal(mergeStatements([{ name: 'a.csv', rows }]).length, 7);
  assert.equal(mergeStatements([{ name: 'a.csv', rows }, { name: 'b.csv', rows }]).length, 7);
});

test('the same tool on two accounts is kept as two plans and flagged', () => {
  const card = [...on(12, range(7, 12), 'SLACK TECHNOLOGIES', 2100), ...on(20, range(7, 12), 'FIGMA', 1300)];
  const r = analyse({ name: 'Acct_XXXXXXXX4321.csv', rows: bank(range(7, 12)) }, { name: 'card.csv', rows: card });
  assert.deepEqual(r.paidTwice.map((g) => g.map((s) => [s.id, s.monthlyCost])), [
    [['Slack · Acct_••4321', 4200], ['Slack · card', 2100]],
  ]);
  assert.equal(r.totalMonthly, 4200 + 2100 + 2400 + 1300);
  assert.equal(r.vendorCount, 3);
  assert.equal(new Set(renewalsIcs(r.subscriptions).match(/UID:.*/g)).size, 4); // one reminder per plan
  // A correction names the tool, so it covers both plans.
  assert.equal(summarize(r, { asOf, corrections: { Slack: false } }).totalMonthly, 3700);
});

test('a plan moved from one card to another is a single plan', () => {
  const r = analyse(
    { name: 'old.csv', rows: [...on(3, range(1, 6), 'SLACK TECHNOLOGIES', 4200), ...on(9, range(1, 6), 'BIG BAZAAR', 900)] },
    { name: 'new.csv', rows: [...on(3, range(7, 12), 'SLACK TECHNOLOGIES', 4200), ...on(8, range(5, 12), 'INDIGO AIR', 7100)] },
  );
  assert.deepEqual(r.subscriptions.map((s) => [s.id, s.charges, s.possiblyCancelled]), [['Slack', 12, false]]);
});

test('a card statement that ends earlier does not make its tools look stopped', () => {
  const r = analyse({ name: 'bank.csv', rows: bank(range(1, 12)) }, { name: 'card.csv', rows: on(20, range(1, 6), 'FIGMA', 1300) });
  assert.equal(r.subscriptions.find((s) => s.vendor === 'Figma').possiblyCancelled, false);
});

test('reverse-charge GST covers foreign billers only, and stays out of the totals', () => {
  const months = range(7, 12);
  const r = detectSubscriptions(
    [
      ...on(10, months, 'NOTION LABS INC USD', 2400),
      ...on(12, months, 'ZOHO CORPORATION', 3000),
      ...on(17, months, 'BROWSERSTACK SOFTWARE PVT LTD', 12999),
      ...on(5, range(7, 8), 'FIGMA', 1300), // stopped
    ],
    { asOf },
  );
  assert.deepEqual(r.gst.map((s) => [s.vendor, s.gst]), [['Notion', 432]]);
  assert.equal(r.gstMonthly, 432);
  assert.equal(r.totalMonthly, 2400 + 3000 + 12999);
  assert.equal(r.subscriptions.find((s) => s.vendor === 'BrowserStack').international, false);
});
