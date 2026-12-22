import { test, expect } from 'vitest';
import { parseStatementLines } from './statement.js';
import { renewalsIcs } from './ics.js';
import { detectSubscriptions, parseStatementCsv, parseStatementTable } from './detect.js';

test('reads a savings-account PDF layout, using the balance to tell debits from credits', () => {
  const rows = parseStatementLines([
    'Date Narration Chq./Ref.No. Value Dt Withdrawal Amt. Deposit Amt. Closing Balance',
    '01/11/26 OPENING BALANCE 1,00,000.00',
    '03/11/26 ACH D- SLACK TECHNOLOGIES 000123 03/11/26 4,900.00 95,100.00',
    '05/11/26 NEFT CR-ACME CLIENT PAYMENT 05/11/26 50,000.00 1,45,100.00',
    '10/11/26 POS 4521XXXXXXXX1234 NOTION LABS 10/11/26 2,400.00 1,42,700.00',
  ]);
  expect(rows).toEqual([
    { date: '2026-11-03', description: 'ACH D- SLACK TECHNOLOGIES 000123', amount: 4900 },
    { date: '2026-11-10', description: 'POS 4521XXXXXXXX1234 NOTION LABS', amount: 2400 },
  ]);
});

test('reads a credit-card PDF layout with month names and Cr markers', () => {
  const rows = parseStatementLines([
    '15 Nov 2026 OPENAI *CHATGPT SUBSCR 1,700.00',
    '18 Nov 2026 PAYMENT RECEIVED - THANK YOU 20,000.00 Cr',
    '20-Nov-2026 CLAUDE.AI SUBSCRIPTION 1,800.00',
  ]);
  expect(rows.map((r) => [r.date, r.amount])).toEqual([['2026-11-15', 1700], ['2026-11-20', 1800]]);
});

test('card lines with a foreign amount keep only the INR figure', () => {
  const rows = parseStatementLines(['07 Nov 2026 FIGMA INC SAN FRANCISCO USD 20.00 1,680.50']);
  expect(rows).toEqual([{ date: '2026-11-07', description: 'FIGMA INC SAN FRANCISCO USD', amount: 1680.5 }]);
});

test('a savings narration ending in USD keeps its rupee amount, not the balance', () => {
  const lines = ['03/07/2026 SLACK TECHNOLOGIES 4,200.00 4,95,800.00', '10/07/2026 NOTION LABS INC USD 2,400.00 4,93,400.00'];
  expect(parseStatementLines(lines).map((r) => r.amount)).toEqual([4200, 2400]);
  expect(parseStatementLines(lines.slice(1)).map((r) => r.amount)).toEqual([2400]); // no earlier balance to compare
  // The foreign figure, the rupee amount and the balance all on one line.
  expect(parseStatementLines([lines[0], '11/07/2026 FIGMA USD 20.00 1,680.50 4,94,119.50']).map((r) => r.amount)).toEqual([4200, 1680.5]);
  expect(parseStatementLines(['15 Nov 2026 OPENAI USD 1,700.00']).map((r) => r.amount)).toEqual([1700]);
});

test('CSV: signed amounts treat only negatives as charges; bad dates and totals rows are skipped', () => {
  const rows = parseStatementCsv(
    'Date,Description,Amount\n05-Nov-2026,ZOOM.US,-1300\n06/11/2026 10:30,REFUND ZOOM,1300\n31/02/2026,BAD DATE,-50\nTotal,,-1300\n',
  );
  expect(rows).toEqual([
    { date: '2026-11-05', description: 'ZOOM.US', amount: 1300 },
    { date: '2026-11-06', description: 'REFUND ZOOM', amount: 0 },
  ]);
});

test('results never contain card or account numbers from the statement', () => {
  const rows = ['2026-09-05', '2026-10-05', '2026-11-05'].map((date) => ({
    date, description: 'POS 4521 8899 1234 5678 SOMETOOL PTE', amount: 999,
  }));
  const out = JSON.stringify(detectSubscriptions(rows, { asOf: new Date('2026-11-20') }));
  expect(out).not.toMatch(/\d{4}\s?\d{4}/);
});

test('calendar export has one repeating event per renewal with a 3-day alarm', () => {
  const ics = renewalsIcs([
    { vendor: 'Slack', cadence: 'monthly', nextRenewal: '2027-01-02', lastAmount: 4900 },
    { vendor: 'Atlassian', cadence: 'unconfirmed', nextRenewal: '2027-03-01', lastAmount: 96000 },
  ]);
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(ics).toContain('DTSTART;VALUE=DATE:20270102');
  expect(ics).toContain('RRULE:FREQ=YEARLY');
  expect(ics).toContain('TRIGGER:-P3D');
});

test('a CSV that is not a statement gets a plain explanation naming its columns', () => {
  expect(() => parseStatementCsv('brand_slug,brand_name,sector,risk_score\nmcd,McDonalds,Food,3\n')).toThrow(
    /doesn't look like a bank or card statement \(its columns are brand_slug, brand_name, sector, risk_score\)/,
  );
});

test('spreadsheet rows: header found below a bank preamble, Excel dates and numbers read', () => {
  const rows = parseStatementTable([
    ['Account No', 'XXXX1234'],
    [],
    ['Account No', 'DATE', 'TRANSACTION DETAILS', 'VALUE DATE', 'WITHDRAWAL AMT', 'DEPOSIT AMT', 'BALANCE AMT'],
    ['XXXX1234', new Date(Date.UTC(2026, 10, 3)), 'SLACK TECHNOLOGIES', null, 4200, null, 50000],
    ['XXXX1234', new Date(Date.UTC(2026, 10, 4)), 'CLIENT NEFT', null, null, 90000, 140000],
  ]);
  expect(rows).toEqual([
    { date: '2026-11-03', description: 'SLACK TECHNOLOGIES', amount: 4200 },
    { date: '2026-11-04', description: 'CLIENT NEFT', amount: 0 },
  ]);
});
