import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectSubscriptions, parseStatementCsv, normalizeVendor, summarize } from './detect.js';

const asOf = new Date('2026-12-10');

test('normalizes known vendors from noisy narrations', () => {
  assert.equal(normalizeVendor('POS 4521XXXX NOTION LABS INC USD').vendor, 'Notion');
  assert.equal(normalizeVendor('ACH D- SLACK TECHNOLOGIES').vendor, 'Slack');
});

test('detects monthly subscriptions and totals them', () => {
  const rows = ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05'].map((date) => ({
    date, description: 'FIGMA INC SAN FRANCISCO', amount: 1250,
  }));
  const { subscriptions, totalMonthly } = detectSubscriptions(rows, { asOf });
  assert.equal(subscriptions.length, 1);
  assert.equal(subscriptions[0].cadence, 'monthly');
  assert.equal(totalMonthly, 1250);
});

test('ignores one-off non-SaaS spends', () => {
  const rows = [{ date: '2026-11-01', description: 'SWIGGY ORDER 8812', amount: 450 }];
  assert.equal(detectSubscriptions(rows, { asOf }).subscriptions.length, 0);
});

test('flags price increases, cancelled subs and overlaps on the sample statement', () => {
  const rows = parseStatementCsv(readFileSync(new URL('../../public/sample-statement.csv', import.meta.url), 'utf8'));
  const { subscriptions, overlaps } = detectSubscriptions(rows, { asOf });
  const by = Object.fromEntries(subscriptions.map((s) => [s.vendor, s]));
  assert.ok(by.Slack.priceIncrease);
  assert.ok(by.Canva.possiblyCancelled);
  assert.equal(by.Atlassian.cadence, 'unconfirmed'); // single known-SaaS charge, assumed annual
  assert.equal(by.Atlassian.monthlyCost, 8000);
  assert.ok(overlaps.some((g) => g.includes('OpenAI') && g.includes('Anthropic')));
  assert.ok(!subscriptions.some((s) => s.vendor.includes('swiggy')));
});

test('parses Indian DD/MM/YYYY debit-column statements', () => {
  const rows = parseStatementCsv('Txn Date,Narration,Debit,Credit\n05/11/2026,"ZOOM.US, CA",1300,\n');
  assert.deepEqual(rows[0], { date: '2026-11-05', description: 'ZOOM.US, CA', amount: 1300 });
});

test('repeating payments that are not software stay out of the software total', () => {
  const months = ['2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'];
  const rows = [
    ...months.map((date) => ({ date, description: 'NEFT OMNICOM MEDIA PVT', amount: 650000 })),
    ...months.map((date) => ({ date, description: 'ACME CLOUD HOSTING SUBSCRIPTION', amount: 900 })),
  ];
  const r = detectSubscriptions(rows, { asOf });
  assert.deepEqual(r.subscriptions.map((s) => s.vendor), ['acme cloud']);
  assert.equal(r.otherRecurring, 1);
  assert.equal(r.totalMonthly, 900);
});

test('an older statement is judged by its own last date, not today', () => {
  const rows = ['2019-01-05', '2019-02-05', '2019-03-05'].map((date) => ({ date, description: 'SLACK TECHNOLOGIES', amount: 4200 }));
  const r = detectSubscriptions(rows, { asOf });
  assert.equal(r.subscriptions[0].possiblyCancelled, false);
  assert.deepEqual(r.period, { from: '2019-01-05', to: '2019-03-05' });
});

test('vendor names match whole words only', () => {
  assert.equal(normalizeVendor('ARIF HASANALI HALANI').known, false);
  assert.equal(normalizeVendor('ASANA INC SAN FRANCISCO').vendor, 'Asana');
  assert.equal(normalizeVendor('ZOOM.US 888-799-9666').vendor, 'Zoom');
  assert.equal(normalizeVendor('CLAUDE.AI SUBSCRIPTION').vendor, 'Anthropic');
});

test('an overlap reached through two groups is reported and costed once', () => {
  const months = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  const rows = [
    ...months.map((date) => ({ date, description: 'GOOGLE WORKSPACE', amount: 1000 })),
    ...months.map((date) => ({ date, description: 'MICROSOFT 365', amount: 2000 })),
  ];
  const r = detectSubscriptions(rows, { asOf });
  assert.deepEqual(r.overlaps, [['Google Workspace', 'Microsoft 365']]);
  assert.equal(r.overlapSavings, 1000);
});

test('brands that are ordinary words match only their billing names', () => {
  assert.equal(normalizeVendor('LINEAR MOTORS PVT LTD').known, false);
  assert.equal(normalizeVendor('MIRO TRADERS').known, false);
  assert.equal(normalizeVendor('HANDLOOM HOUSE').known, false);
  assert.equal(normalizeVendor('LINEAR ORBIT INC LINEAR.APP USD').vendor, 'Linear');
  assert.equal(normalizeVendor('MIRO.COM AMSTERDAM').vendor, 'Miro');
  assert.equal(normalizeVendor('LOOM, INC. SAN FRANCISCO').vendor, 'Loom');
});

test('corrections move a payee in or out of software and re-total without the statement', () => {
  const months = ['2026-09-06', '2026-10-06', '2026-11-06', '2026-12-06'];
  const rows = [
    ...months.map((date) => ({ date, description: 'REFRENS INVOICING', amount: 2000 })),
    ...months.map((date) => ({ date, description: 'SLACK TECHNOLOGIES', amount: 4200 })),
  ];
  const plain = detectSubscriptions(rows, { asOf });
  assert.deepEqual(plain.subscriptions.map((s) => s.vendor), ['Slack']);
  assert.deepEqual(plain.others.map((s) => s.vendor), ['refrens invoicing']);

  const corrected = summarize(plain, { asOf, corrections: { 'refrens invoicing': true, Slack: false } });
  assert.deepEqual(corrected.subscriptions.map((s) => [s.vendor, s.corrected]), [['refrens invoicing', true]]);
  assert.equal(corrected.totalMonthly, 2000);
  assert.equal(corrected.otherRecurring, 1);
});

test('an unknown vendor groups the same way whatever the payment channel prefix', () => {
  const names = ['POS 4123XXXXXX5678 REFRENS INVOICING', 'ACH D- REFRENS INVOICING', 'ME DC SI REFRENS INVOICING', 'SI-REFRENS INVOICING', 'ECOM REFRENS INVOICING'];
  assert.deepEqual([...new Set(names.map((n) => normalizeVendor(n).vendor))], ['refrens invoicing']);
});

test('an unlisted payee that bills like a plan is guessed as software; bills and people are not', () => {
  const months = ['2026-08-24', '2026-09-24', '2026-10-24', '2026-11-24', '2026-12-24'];
  const monthly = (description, amount) => months.map((date) => ({ date, description, amount }));
  const r = detectSubscriptions([
    ...monthly('REFRENS INVOICING', 1499), // plan price, steady: guessed
    ...monthly('ACT FIBERNET', 1499), // plan price, but broadband
    ...monthly('NEFT SALARY RAHUL', 74999), // too big to be a plan
    ...monthly('SHARMA TRADERS', 18000), // steady but not priced like a plan
    ...months.map((date, i) => ({ date, description: 'QUILLBOT', amount: 999 + i * 100 })), // price moves: not steady
  ], { asOf });
  assert.deepEqual(r.subscriptions.map((s) => [s.vendor, s.guessed]), [['refrens invoicing', true]]);
  assert.equal(r.others.length, 4);
});
