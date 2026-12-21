// Generates large, realistic Indian current-account statements with planted software subscriptions
// and an answer key, so detection can be tested at scale without anyone's real bank data.
//   npm run gen:data                     writes the presets into test-data/
//   node scripts/gen-statement.mjs --years 2 --per-day 50 --seed 3 --name custom
// Same seed, same file: every random choice comes from one seeded generator.
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DAY = 86400000;

function rng(seed) {
  let a = seed >>> 0; // mulberry32
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
  };
}

const iso = (t) => new Date(t).toISOString().slice(0, 10);
const round2 = (n) => Math.round(n * 100) / 100;
// The planted charge for month i falls on `day`, clamped to the month's length (Feb 30 -> Feb 28).
const monthDay = (y, m, day) => Date.UTC(y, m, Math.min(day, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));

// Software the company pays for. `stopMonthsBeforeEnd` makes a plan that quietly stopped;
// `startMonthsAfterStart` makes one adopted mid-way; `price(i, n)` gives the INR (or USD) for charge i of n.
const SOFTWARE = [
  { vendor: 'Google Workspace', text: 'GOOGLE WORKSPACE GSUITE_ACMELABS', alt: 'GOOGLE *GSUITE ACMELABS.IN', cadence: 'monthly', day: 1,
    price: (i, n) => 1380 * (i >= n - 1 ? 14 : 12), priceIncrease: true, note: 'two seats added in the last month' },
  { vendor: 'Slack', text: 'SLACK TECHNOLOGIES LTD DUBLIN IRL USD', cadence: 'monthly', day: 3, usd: 105 },
  { vendor: 'Zoom', text: 'ZOOM.US 888-799-9666 CA USD', cadence: 'monthly', day: 5, usd: 15.99, stopMonthsBeforeEnd: 5,
    note: 'cancelled five months before the statement ends' },
  { vendor: 'Notion', text: 'NOTION LABS INC SAN FRANCISCO USD', cadence: 'monthly', day: 10, usd: 40 },
  { vendor: 'GitHub', text: 'GITHUB, INC. SAN FRANCISCO USD', cadence: 'monthly', day: 12, usd: 84 },
  { vendor: 'AWS', text: 'AMAZON WEB SERVICES AWS.AMAZON.CO', alt: 'AWS EMEA SARL AWS.AMAZON.CO', cadence: 'monthly', day: 2, usage: [9000, 31000],
    note: 'usage-billed: the amount changes every month' },
  { vendor: 'OpenAI', text: 'OPENAI *CHATGPT SUBSCR', alt: 'OPENAI CHATGPT PLUS USD', cadence: 'monthly', day: 15, usd: 60 },
  { vendor: 'Anthropic', text: 'CLAUDE.AI SUBSCRIPTION ANTHROPIC', cadence: 'monthly', day: 20, usd: 60, startMonthsBeforeEnd: 8,
    note: 'adopted eight months before the end, overlapping OpenAI' },
  { vendor: 'Linear', text: 'LINEAR ORBIT INC LINEAR.APP USD', cadence: 'monthly', day: 26, usd: 48,
    note: 'the real Linear app, billed alongside a supplier called Linear Motors' },
  { vendor: 'Canva', text: 'CANVA* 04512 SYDNEY AU', cadence: 'monthly', day: 22, price: () => 3999 },
  { vendor: 'HubSpot', text: 'HUBSPOT INC CAMBRIDGE USD', cadence: 'monthly', day: 25,
    price: (i, n) => (i >= n - 3 ? 1.25 : 1) * 4100, priceIncrease: true, note: 'plan price went up three months before the end' },
  { vendor: 'Zoho', text: 'ZOHO CORPORATION PVT LTD ZOHO BOOKS', cadence: 'monthly', day: 7, price: () => 2999 },
  { vendor: 'Adobe', text: 'ADOBE SYSTEMS SOFTWARE IRELAND', cadence: 'monthly', day: 18, price: () => 4230 },
  { vendor: 'Freshworks', text: 'FRESHWORKS TECHNOLOGIES PVT LTD', cadence: 'quarterly', day: 9, price: () => 17700 },
  { vendor: 'Atlassian', text: 'ATLASSIAN PTY LTD JIRA ANNUAL', alt: 'ATLASSIAN* JIRA SOFTWARE', cadence: 'annual', day: 1, month: 2, usd: 1150 },
  { vendor: 'Figma', text: 'FIGMA INC SAN FRANCISCO ANNUAL', cadence: 'annual', day: 14, month: 6, usd: 540 },
  { vendor: 'Microsoft 365', text: 'MICROSOFT*365 BUSINESS STANDARD', alt: 'MSFT *OFFICE365 BUSINESS', cadence: 'annual', day: 28, month: 9, price: () => 37200 },
  { vendor: 'Tally', text: 'TALLY SOLUTIONS PVT LTD SOFTWARE LICENSE', cadence: 'annual', day: 4, month: 3, price: () => 22500 },
  { vendor: 'GoDaddy', text: 'GODADDY DOMAIN RENEWAL', cadence: 'annual', day: 19, month: 11, price: () => 1499 },
  { vendor: 'Keka', text: 'KEKA HR PAYROLL', alt: 'KEKA TECHNOLOGIES PVT LTD', cadence: 'monthly', day: 6, price: () => 8500 },
  { vendor: 'BrowserStack', text: 'BROWSERSTACK SOFTWARE PVT LTD', cadence: 'monthly', day: 17, price: () => 12999 },
  { vendor: 'Postman', text: 'GETPOSTMAN.COM SAN FRANCISCO USD', cadence: 'monthly', day: 21, usd: 57 },
  // Not in Unspend's vendor list and nothing in the narration says software: found only once the user marks it.
  { vendor: 'refrens invoicing', text: 'REFRENS INVOICING', cadence: 'monthly', day: 24, price: () => 1499,
    note: 'unknown vendor with no software words: Unspend misses it until you click "Count as software"' },
];

// Repeating payments that are NOT software. A correct reader leaves every one of these out.
const NOT_SOFTWARE = [
  { text: 'NEFT RENT SHARMA ESTATES', day: 1, price: () => 185000, why: 'office rent' },
  { text: 'GST CHALLAN CPIN', day: 20, usage: [60000, 240000], why: 'tax' },
  { text: 'BESCOM ELECTRICITY BILL', day: 11, usage: [14000, 32000], why: 'electricity' },
  { text: 'ACT FIBERNET BROADBAND', day: 8, price: () => 3540, why: 'internet line' },
  { text: 'NACH HDFC BANK LOAN EMI', day: 5, price: () => 64250, why: 'loan repayment' },
  { text: 'GOOGLE ADS INDIA', day: 16, usage: [20000, 90000], why: 'advertising, not a subscription' },
  { text: 'SENTRY SECURITY SERVICES', day: 2, price: () => 42000, why: 'security guards, sharing a name with the Sentry app' },
  { text: 'LINEAR MOTORS PVT LTD', day: 23, usage: [30000, 70000], why: 'a vehicle supplier whose name is also a software brand' },
  { text: 'ICICI LOMBARD POLICY RENEWAL', day: 13, month: 4, annual: true, price: () => 48000, why: 'insurance' },
];

const FIRST = ['Rahul', 'Priya', 'Amit', 'Sneha', 'Vikram', 'Ananya', 'Rohan', 'Kavya', 'Arjun', 'Divya', 'Karthik', 'Meera',
  'Siddharth', 'Pooja', 'Aditya', 'Neha', 'Manish', 'Ishita', 'Harsh', 'Lakshmi', 'Imran', 'Fatima', 'Joseph', 'Gurpreet'];
const LAST = ['Sharma', 'Iyer', 'Reddy', 'Nair', 'Gupta', 'Patel', 'Khan', 'Menon', 'Singh', 'Rao', 'Das', 'Joshi', 'Bose'];
const SPEND = ['SWIGGY', 'ZOMATO', 'UBER INDIA', 'OLA CABS', 'AMAZON PAY INDIA', 'FLIPKART', 'BIGBASKET', 'RELIANCE DIGITAL',
  'INDIGO AIRLINES', 'MAKEMYTRIP', 'IRCTC', 'BLINKIT', 'ZOOMCAR INDIA', 'CANVAS PRINTS', 'CROMA', 'DECATHLON', 'STARBUCKS'];
const SUPPLIERS = ['SRI BALAJI TRADERS', 'KRISHNA PACKAGING', 'METRO WHOLESALE', 'APEX LOGISTICS', 'SUNRISE STATIONERY',
  'VERMA ELECTRICALS', 'BLUE DART EXPRESS', 'DELHIVERY'];
const CLIENTS = ['NOVA RETAIL PVT LTD', 'ORBIT FOODS', 'PINNACLE HEALTHCARE', 'TRIDENT EXPORTS', 'ZEN FINSERV', 'KAVERI HOTELS'];

// truncate: some banks cut narrations short (25 characters is common), as in older core-banking exports.
export function generate({ years = 3, perDay = 90, seed = 7, end = '2026-12-15', truncate = 0 } = {}) {
  const r = rng(seed);
  // How the same software charge reaches the statement: card, e-commerce, standing instruction or ACH.
  const rail = () => truncate
    ? r.pick(['', '', 'POS ', 'ECOM ', 'SI-'])
    : r.pick(['', '', `POS ${r.int(4000, 4999)}XXXXXX${r.int(1000, 9999)} `, 'ECOM ', 'SI-', 'ACH D- ', 'ME DC SI ']);
  const endT = Date.parse(end);
  const startT = endT - Math.round(years * 365.25) * DAY;
  const tx = []; // { t, description, debit, credit }
  const debit = (t, description, amount) => tx.push({ t, description, debit: round2(amount), credit: 0 });
  const credit = (t, description, amount) => tx.push({ t, description, debit: 0, credit: round2(amount) });
  const usdInr = (t) => 82 + 6 * ((t - startT) / (endT - startT)) + (r.next() - 0.5) * 0.8; // rupee drifts weaker, as it has

  // Billing dates for a monthly/quarterly/annual plan inside [from, to].
  const dates = ({ cadence = 'monthly', day, month = 0, annual }, from, to) => {
    const out = [];
    const s = new Date(from);
    const step = annual || cadence === 'annual' ? 12 : cadence === 'quarterly' ? 3 : 1;
    let y = s.getUTCFullYear();
    let m = step === 12 ? month : s.getUTCMonth();
    for (;; m += step) {
      const t = monthDay(y + Math.floor(m / 12), ((m % 12) + 12) % 12, day) + (r.chance(0.2) ? r.int(1, 2) * DAY : 0); // banks post late
      if (t > to) break;
      if (t >= from) out.push(t);
    }
    return out;
  };
  const monthsBack = (n) => { const d = new Date(endT); d.setUTCMonth(d.getUTCMonth() - n); return d.getTime(); };

  const software = SOFTWARE.map((s) => {
    const from = s.startMonthsBeforeEnd ? monthsBack(s.startMonthsBeforeEnd) : startT;
    const to = s.stopMonthsBeforeEnd ? monthsBack(s.stopMonthsBeforeEnd) : endT;
    const when = dates(s, from, to);
    let last = 0;
    when.forEach((t, i) => {
      last = s.usd ? s.usd * usdInr(t) : s.usage ? r.int(...s.usage) : s.price(i, when.length);
      debit(t, rail() + (s.alt && r.chance(0.4) ? s.alt : s.text), last);
    });
    const factor = { monthly: 1, quarterly: 1 / 3, annual: 1 / 12 }[s.cadence];
    return {
      vendor: s.vendor, narration: s.text, cadence: s.cadence, charges: when.length,
      status: s.stopMonthsBeforeEnd ? 'stopped' : 'active',
      monthlyNow: s.stopMonthsBeforeEnd ? 0 : Math.round(round2(last) * factor),
      priceIncrease: s.usage ? null : Boolean(s.priceIncrease), // usage billing: either answer is defensible
      ...(s.note && { note: s.note }),
    };
  });

  for (const n of NOT_SOFTWARE) {
    dates(n, startT, endT).forEach((t, i) => debit(t, n.text, n.usage ? r.int(...n.usage) : n.price(i)));
  }

  // Payroll: the same people every month, last working day.
  const staff = Array.from({ length: r.int(18, 40) }, () => [`${r.pick(FIRST)} ${r.pick(LAST)}`.toUpperCase(), r.int(25, 160) * 1000]);
  for (let t = monthDay(new Date(startT).getUTCFullYear(), new Date(startT).getUTCMonth(), 28); t <= endT; t = monthDay(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 28)) {
    if (t < startT) continue;
    for (const [name, pay] of staff) debit(t, `NEFT SALARY ${name}`, pay);
    debit(t + DAY, 'EPFO CHALLAN PF CONTRIBUTION', staff.reduce((a, [, p]) => a + p, 0) * 0.12);
  }

  // Everyday traffic: UPI to people (including a payee whose name contains "asana"), card spend,
  // suppliers, ATM, and customer receipts so the balance stays believable.
  for (let t = startT; t <= endT; t += DAY) {
    const count = Math.max(0, Math.round(perDay * (0.6 + r.next() * 0.8) * ([0, 6].includes(new Date(t).getUTCDay()) ? 0.4 : 1)));
    for (let k = 0; k < count; k++) {
      const p = r.next();
      if (p < 0.38) {
        const who = r.chance(0.01) ? 'ARIF HASANALI HALANI' : `${r.pick(FIRST)} ${r.pick(LAST)}`.toUpperCase();
        debit(t, `UPI/DR/${r.int(100000000, 999999999)}/${who}/${r.pick(['HDFC', 'SBIN', 'ICIC', 'UTIB'])}`, r.int(50, 12000));
      } else if (p < 0.68) {
        debit(t, `POS ${r.int(4000, 4999)}XXXXXX${r.int(1000, 9999)} ${r.pick(SPEND)}`, r.int(120, 18000));
      } else if (p < 0.8) {
        debit(t, `NEFT DR ${r.pick(SUPPLIERS)} INV ${r.int(1000, 9999)}`, r.int(5000, 250000));
      } else if (p < 0.83) {
        debit(t, `ATW-${r.int(400000, 499999)}XXXXXX${r.int(1000, 9999)}-ATM CASH`, r.int(2, 20) * 500);
      } else if (p < 0.86) {
        credit(t, `REFUND ${r.pick(SPEND)}`, r.int(100, 5000));
      } else {
        credit(t, `NEFT CR ${r.pick(CLIENTS)} PAYMENT ${r.int(10000, 99999)}`, r.int(8000, 140000));
      }
    }
  }

  if (truncate) for (const x of tx) x.description = x.description.slice(0, truncate).trim();
  tx.sort((a, b) => a.t - b.t);
  let balance = 2500000;
  const rows = tx.map((x) => {
    balance = round2(balance - x.debit + x.credit);
    return { date: iso(x.t), description: x.description, debit: x.debit, credit: x.credit, balance };
  });
  const active = software.filter((s) => s.status === 'active');
  return {
    rows,
    key: {
      period: { from: rows[0].date, to: rows.at(-1).date },
      rows: rows.length,
      seed,
      software,
      softwareMonthlyNow: active.reduce((a, s) => a + s.monthlyNow, 0),
      notSoftware: NOT_SOFTWARE.map(({ text, why }) => ({ narration: text, why })),
      lookalikes: ['ARIF HASANALI HALANI (a person, not Asana)', 'ZOOMCAR INDIA (car rental, not Zoom)', 'CANVAS PRINTS (a shop, not Canva)'],
      ...(truncate && { truncatedTo: truncate }),
    },
  };
}

const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const dmy = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dMonY = (d) => `${d.slice(8, 10)}-${MON[+d.slice(5, 7) - 1]}-${d.slice(0, 4)}`;

// Bank export: account details above the table, separate withdrawal and deposit columns.
export function toBankCsv(rows) {
  return [
    'ACME LABS PRIVATE LIMITED',
    'Account No :,XXXXXXXX4821',
    'Statement of account (generated test data)',
    '',
    'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
    ...rows.map((x, i) =>
      [dmy(x.date), q(x.description), String(9000000000 + i), dmy(x.date), x.debit ? x.debit.toFixed(2) : '', x.credit ? x.credit.toFixed(2) : '', x.balance.toFixed(2)].join(',')),
  ].join('\n');
}

// Accounting-tool export: one signed Amount column, debits negative.
export function toSignedCsv(rows) {
  return ['Transaction Date,Description,Amount (INR),Balance',
    ...rows.map((x) => [dMonY(x.date), q(x.description), (x.credit - x.debit).toFixed(2), x.balance.toFixed(2)].join(','))].join('\n');
}

const PRESETS = [
  { name: 'statement-small', years: 1, perDay: 15, formats: ['bank'] },
  { name: 'statement-large', years: 3, perDay: 90, formats: ['bank', 'signed'] },
  { name: 'statement-huge', years: 5, perDay: 220, formats: ['bank'] },
  { name: 'statement-legacy', years: 3, perDay: 60, formats: ['bank'], truncate: 25 },
];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const out = arg('out', 'test-data');
  mkdirSync(out, { recursive: true });
  const custom = process.argv.includes('--years') || process.argv.includes('--per-day');
  const jobs = custom
    ? [{ name: arg('name', 'statement-custom'), years: +arg('years', 3), perDay: +arg('per-day', 90), formats: ['bank', 'signed'] }]
    : PRESETS;
  for (const job of jobs) {
    const { rows, key } = generate({ years: job.years, perDay: job.perDay, seed: +arg('seed', 7), truncate: job.truncate });
    for (const f of job.formats) {
      const file = `${out}/${job.name}${f === 'signed' ? '-signed' : ''}.csv`;
      writeFileSync(file, f === 'signed' ? toSignedCsv(rows) : toBankCsv(rows));
      console.log(`${file}  ${rows.length.toLocaleString('en-IN')} transactions, ${key.period.from} to ${key.period.to}`);
    }
    writeFileSync(`${out}/${job.name}.answer.json`, JSON.stringify(key, null, 2));
  }
}
