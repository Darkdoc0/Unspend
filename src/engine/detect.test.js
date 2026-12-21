import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectSubscriptions, parseStatementCsv, normalizeVendor } from './detect.js';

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
