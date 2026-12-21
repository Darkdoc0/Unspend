// Recurring SaaS charge detection from bank/card statement rows.
// Input rows: { date: 'YYYY-MM-DD', description: string, amount: number (debit > 0) }

const KNOWN_VENDORS = [
  ['notion', 'Notion'], ['slack', 'Slack'], ['figma', 'Figma'], ['zoom', 'Zoom'],
  ['google workspace', 'Google Workspace'], ['gsuite', 'Google Workspace'],
  ['microsoft', 'Microsoft 365'], ['msft', 'Microsoft 365'], ['atlassian', 'Atlassian'],
  ['jira', 'Atlassian'], ['github', 'GitHub'], ['aws', 'AWS'], ['amazon web services', 'AWS'],
  ['openai', 'OpenAI'], ['chatgpt', 'OpenAI'], ['anthropic', 'Anthropic'], ['claude.ai', 'Anthropic'],
  ['canva', 'Canva'], ['adobe', 'Adobe'], ['hubspot', 'HubSpot'], ['zoho', 'Zoho'],
  ['freshworks', 'Freshworks'], ['dropbox', 'Dropbox'], ['miro', 'Miro'], ['linear', 'Linear'],
  ['vercel', 'Vercel'], ['digitalocean', 'DigitalOcean'], ['mailchimp', 'Mailchimp'],
  ['calendly', 'Calendly'], ['loom', 'Loom'], ['grammarly', 'Grammarly'], ['webflow', 'Webflow'],
  ['intercom', 'Intercom'], ['airtable', 'Airtable'], ['clickup', 'ClickUp'], ['asana', 'Asana'],
];

// Tools that overlap in purpose; paying for more than one in a group is flagged.
const OVERLAP_GROUPS = [
  ['Zoom', 'Google Workspace', 'Microsoft 365'],
  ['Notion', 'ClickUp', 'Asana', 'Linear', 'Atlassian', 'Airtable'],
  ['OpenAI', 'Anthropic'],
  ['Slack', 'Microsoft 365'],
  ['Dropbox', 'Google Workspace', 'Microsoft 365'],
];

// Vendors that usually bill Indian customers in USD, so the card adds a forex markup.
// shortcut: list-based guess, upgrade by reading the markup lines banks print on the statement.
const USD_BILLED = new Set([
  'Notion', 'Slack', 'Figma', 'Zoom', 'Atlassian', 'GitHub', 'OpenAI', 'Anthropic', 'HubSpot',
  'Dropbox', 'Miro', 'Linear', 'Vercel', 'DigitalOcean', 'Mailchimp', 'Calendly', 'Loom',
  'Grammarly', 'Webflow', 'Intercom', 'Airtable', 'ClickUp', 'Asana',
]);
// Typical Indian card: 3.5% forex markup, plus 18% GST charged on that markup.
export const FOREX_FACTOR = 1 + 0.035 * 1.18;

const DAY = 86400000;
// An unrecognised payee only counts as software if its narration says so; otherwise a repeating
// payment is rent, salary or a supplier, and must not inflate the software total.
const SOFTWARE_HINT = /\b(subscr\w*|saas|software|cloud|licen[cs]e|hosting|domain|api|app ?store|google play|itunes|apple\.com)\b/i;

export function normalizeVendor(description) {
  const d = description.toLowerCase();
  for (const [needle, name] of KNOWN_VENDORS) {
    // A separate word only: "asana" must not match a payee named "Hasanali".
    const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z])${esc}($|[^a-z])`).test(d)) return { vendor: name, known: true };
  }
  // Fallback: strip payment-rail noise and digits, keep first two words.
  const cleaned = d
    .replace(/\b(upi|pos|ach|nach|imps|neft|ecom|intl|txn|ref|www|com|in|pvt|ltd|inc|si|autopay)\b/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ');
  return { vendor: cleaned || 'unknown', known: false };
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function cadenceFor(gapDays) {
  if (gapDays >= 25 && gapDays <= 35) return 'monthly';
  if (gapDays >= 85 && gapDays <= 95) return 'quarterly';
  if (gapDays >= 350 && gapDays <= 380) return 'annual';
  return null;
}

const MONTHLY_FACTOR = { monthly: 1, quarterly: 1 / 3, annual: 1 / 12 };
const NEXT_GAP_DAYS = { monthly: 30, quarterly: 91, annual: 365 };

export function detectSubscriptions(rows, { asOf = new Date() } = {}) {
  const groups = new Map();
  for (const r of rows) {
    if (!(r.amount > 0) || !r.date) continue;
    const { vendor, known } = normalizeVendor(r.description);
    if (!groups.has(vendor)) groups.set(vendor, { known, txns: [] });
    groups.get(vendor).txns.push({ ...r, t: new Date(r.date).getTime() });
  }

  const subs = [];
  let otherRecurring = 0;
  // "Stopped" is judged against the statement's own last day, so an older statement isn't all "stopped".
  const statementEnd = Math.max(...[...groups.values()].flatMap((g) => g.txns.map((x) => x.t)));
  for (const [vendor, { known, txns }] of groups) {
    txns.sort((a, b) => a.t - b.t);
    let cadence = null;
    if (txns.length >= 2) {
      const gaps = txns.slice(1).map((x, i) => (x.t - txns[i].t) / DAY);
      cadence = cadenceFor(median(gaps));
    }
    // A single charge from a known SaaS vendor is still worth surfacing (likely annual).
    if (!cadence && !(known && txns.length === 1)) continue;
    if (!known && !txns.some((x) => SOFTWARE_HINT.test(x.description))) {
      otherRecurring += 1;
      continue;
    }

    const last = txns[txns.length - 1];
    const amounts = txns.map((x) => x.amount);
    const typical = median(amounts);
    const effectiveCadence = cadence ?? 'annual';
    const gapMs = NEXT_GAP_DAYS[effectiveCadence] * DAY;
    let next = last.t + gapMs;
    while (next < asOf.getTime()) next += gapMs; // a renewal date in the past is useless to show
    const nextRenewal = new Date(next);
    const daysSinceLast = Math.round((statementEnd - last.t) / DAY);
    const monthlyCost = Math.round(last.amount * MONTHLY_FACTOR[effectiveCadence]); // current price, not historical
    const international = USD_BILLED.has(vendor) || txns.some((x) => /\b(usd|intl|foreign|fx)\b/i.test(x.description));

    subs.push({
      vendor,
      known,
      cadence: cadence ?? 'unconfirmed',
      charges: txns.length,
      lastAmount: last.amount,
      typicalAmount: typical,
      monthlyCost,
      international,
      trueMonthlyCost: Math.round(international ? monthlyCost * FOREX_FACTOR : monthlyCost),
      lastCharged: last.date,
      nextRenewal: nextRenewal.toISOString().slice(0, 10),
      priceIncrease: amounts.length >= 2 && last.amount > median(amounts.slice(0, -1)) * 1.05,
      possiblyCancelled: cadence !== null && daysSinceLast > NEXT_GAP_DAYS[cadence] * 1.5, // missed a cycle and a half
    });
  }

  subs.sort((a, b) => b.monthlyCost - a.monthlyCost);
  const active = subs.filter((s) => !s.possiblyCancelled);
  const vendors = new Set(active.map((s) => s.vendor));
  const overlaps = OVERLAP_GROUPS
    .map((g) => g.filter((v) => vendors.has(v)))
    .filter((g) => g.length > 1);

  const cost = Object.fromEntries(active.map((s) => [s.vendor, s.trueMonthlyCost]));
  const sum = (list, key) => list.reduce((acc, s) => acc + s[key], 0);
  const soon = asOf.getTime() + 30 * DAY;

  const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null);
  return {
    subscriptions: subs,
    otherRecurring,
    period: { from: iso(Math.min(...[...groups.values()].flatMap((g) => g.txns.map((x) => x.t)))), to: iso(statementEnd) },
    totalMonthly: sum(active, 'monthlyCost'),
    totalTrueMonthly: sum(active, 'trueMonthlyCost'),
    overlaps,
    // Keeping the priciest tool in each overlapping group and dropping the rest.
    overlapSavings: overlaps.reduce((acc, g) => {
      const c = g.map((v) => cost[v]);
      return acc + c.reduce((a, b) => a + b, 0) - Math.max(...c);
    }, 0),
    upcoming: active
      .filter((s) => new Date(s.nextRenewal).getTime() <= soon)
      .sort((a, b) => a.nextRenewal.localeCompare(b.nextRenewal)),
  };
}

// Minimal CSV parser (handles quoted fields); the table logic is shared with Excel files.
export function parseStatementCsv(text) {
  const split = (line) => {
    const out = []; let cur = ''; let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  return parseStatementTable(text.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map(split));
}

// A grid of cells (CSV or a spreadsheet) to statement rows. Banks often put account details above
// the transactions, so the header is the first row naming a date, a description and an amount or debit.
export function parseStatementTable(cells) {
  const lower = (row) => row.map((h) => String(h ?? '').trim().toLowerCase());
  const find = (header) => {
    const col = (...names) => header.findIndex((h) => names.some((n) => h.includes(n)));
    const c = {
      date: col('date'),
      desc: col('description', 'narration', 'particulars', 'details', 'remarks'),
      amt: col('amount'),
      debit: col('debit', 'withdrawal'),
    };
    return c.date >= 0 && c.desc >= 0 && (c.amt >= 0 || c.debit >= 0) ? c : null;
  };
  const start = cells.slice(0, 40).findIndex((row) => find(lower(row)));
  if (start < 0) {
    const header = lower(cells.find((row) => row.some((v) => String(v ?? '').trim())) ?? []).filter(Boolean);
    const found = header.slice(0, 4).join(', ') + (header.length > 4 ? ', …' : '');
    throw new Error(
      `This doesn't look like a bank or card statement${found ? ` (its columns are ${found})` : ''}. ` +
        'Export the transactions from your bank: a file with a date, a description or narration, and an amount or debit column.',
    );
  }
  const { date: iDate, desc: iDesc, amt: iAmt, debit: iDebit } = find(lower(cells[start]));
  const num = (s) => (typeof s === 'number' ? s : Number(String(s ?? '').replace(/[₹,\s]/g, '')) || 0);
  const rows = cells.slice(start + 1);
  // One signed Amount column holding both signs: the negatives are the debits.
  const signed = iDebit < 0 && rows.some((c) => num(c[iAmt]) < 0) && rows.some((c) => num(c[iAmt]) > 0);
  return rows
    .map((c) => {
      const raw = num(c[iDebit >= 0 ? iDebit : iAmt]);
      const amount = signed ? Math.max(0, -raw) : Math.abs(raw);
      const d = c[iDate];
      const date = d instanceof Date ? realDate(d.toISOString().slice(0, 10)) : toIso(String(d ?? ''));
      return { date, description: String(c[iDesc] ?? '').trim(), amount };
    })
    .filter((r) => r.date); // totals rows, blank lines and unreadable dates are skipped
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const realDate = (iso) => {
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
};

// 2026-11-05, 05/11/2026, 05-11-26, 5 Nov 2026, 05-Nov-2026 (time after it is ignored). Invalid dates give null.
export function toIso(s) {
  s = s.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return realDate(s.slice(0, 10));
  const m = s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3,9}|\d{1,2})[\s/,-]+(\d{2,4})\b/);
  if (!m) return null;
  const month = MONTHS[m[2].slice(0, 3).toLowerCase()] ?? Number(m[2]);
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return realDate(`${year}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`);
}
