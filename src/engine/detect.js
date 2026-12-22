// Recurring SaaS charge detection from bank/card statement rows.
// Input rows: { date: 'YYYY-MM-DD', description: string, amount: number (debit > 0) }

// Order matters: the first match wins, so specific names ("azure") come before broad ones ("microsoft").
const KNOWN_VENDORS = [
  ['azure', 'Azure'], ['office 365', 'Microsoft 365'], ['office365', 'Microsoft 365'],
  ['google cloud', 'Google Cloud'], ['gcp', 'Google Cloud'],
  ['trello', 'Atlassian'], ['bitbucket', 'Atlassian'], ['confluence', 'Atlassian'],
  ['freshdesk', 'Freshworks'], ['freshservice', 'Freshworks'], ['freshsales', 'Freshworks'], ['freshchat', 'Freshworks'],
  ['notion', 'Notion'], ['slack', 'Slack'], ['figma', 'Figma'], ['zoom', 'Zoom'],
  ['google workspace', 'Google Workspace'], ['gsuite', 'Google Workspace'],
  ['microsoft', 'Microsoft 365'], ['msft', 'Microsoft 365'], ['atlassian', 'Atlassian'],
  ['jira', 'Atlassian'], ['github', 'GitHub'], ['aws', 'AWS'], ['amazon web services', 'AWS'],
  ['openai', 'OpenAI'], ['chatgpt', 'OpenAI'], ['anthropic', 'Anthropic'], ['claude.ai', 'Anthropic'],
  ['canva', 'Canva'], ['adobe', 'Adobe'], ['hubspot', 'HubSpot'], ['zoho', 'Zoho'],
  ['freshworks', 'Freshworks'], ['dropbox', 'Dropbox'],
  // Brands that are ordinary words ("Linear Motors", "Miro Traders") match only on their billing names.
  ['miro.com', 'Miro'], ['realtimeboard', 'Miro'], ['linear.app', 'Linear'], ['linear orbit', 'Linear'],
  ['vercel', 'Vercel'], ['digitalocean', 'DigitalOcean'], ['mailchimp', 'Mailchimp'],
  ['calendly', 'Calendly'], ['loom.com', 'Loom'], ['loom inc', 'Loom'], ['loom, inc', 'Loom'], ['grammarly', 'Grammarly'], ['webflow', 'Webflow'],
  ['intercom', 'Intercom'], ['airtable', 'Airtable'], ['clickup', 'ClickUp'], ['asana', 'Asana'],
  // Indian tools
  ['keka', 'Keka'], ['darwinbox', 'Darwinbox'], ['greythr', 'greytHR'], ['leadsquared', 'LeadSquared'],
  ['chargebee', 'Chargebee'], ['browserstack', 'BrowserStack'], ['moengage', 'MoEngage'], ['clevertap', 'CleverTap'],
  ['webengage', 'WebEngage'], ['exotel', 'Exotel'], ['knowlarity', 'Knowlarity'], ['interakt', 'Interakt'],
  ['wati.io', 'WATI'], ['myoperator', 'MyOperator'], ['vyapar', 'Vyapar'], ['cleartax', 'ClearTax'], ['clear tax', 'ClearTax'],
  ['tallyprime', 'Tally'], ['tally solutions', 'Tally'], ['marg erp', 'Marg ERP'], ['busy infotech', 'Busy'], ['msg91', 'MSG91'],
  // Ordinary words ("postman", "sentry", "framer", "make") match only on their billing names
  ['getpostman', 'Postman'], ['postman inc', 'Postman'], ['postman.com', 'Postman'],
  ['sentry.io', 'Sentry'], ['functional software', 'Sentry'], ['framer.com', 'Framer'], ['framer b.v', 'Framer'],
  ['make.com', 'Make'], ['render.com', 'Render'], ['coda.io', 'Coda'], ['otter.ai', 'Otter'], ['fireflies.ai', 'Fireflies'],
  ['riverside.fm', 'Riverside'], ['monday.com', 'monday.com'], ['wix.com', 'Wix'], ['cursor.com', 'Cursor'], ['anysphere', 'Cursor'],
  ['goto.com', 'GoTo'], ['gotomeeting', 'GoTo'],
  // Everyone else
  ['cloudflare', 'Cloudflare'], ['netlify', 'Netlify'], ['heroku', 'Heroku'], ['supabase', 'Supabase'], ['mongodb', 'MongoDB'],
  ['datadog', 'Datadog'], ['new relic', 'New Relic'], ['newrelic', 'New Relic'], ['twilio', 'Twilio'], ['sendgrid', 'SendGrid'],
  ['zendesk', 'Zendesk'], ['pipedrive', 'Pipedrive'], ['salesforce', 'Salesforce'], ['gitlab', 'GitLab'], ['jetbrains', 'JetBrains'],
  ['docusign', 'DocuSign'], ['typeform', 'Typeform'], ['surveymonkey', 'SurveyMonkey'], ['semrush', 'Semrush'], ['ahrefs', 'Ahrefs'],
  ['shopify', 'Shopify'], ['squarespace', 'Squarespace'], ['godaddy', 'GoDaddy'], ['hostinger', 'Hostinger'],
  ['namecheap', 'Namecheap'], ['bigrock', 'BigRock'], ['perplexity', 'Perplexity'], ['midjourney', 'Midjourney'],
  ['elevenlabs', 'ElevenLabs'], ['descript', 'Descript'], ['evernote', 'Evernote'], ['1password', '1Password'],
  ['lastpass', 'LastPass'], ['bitwarden', 'Bitwarden'], ['teamviewer', 'TeamViewer'], ['anydesk', 'AnyDesk'], ['zapier', 'Zapier'],
  ['smartsheet', 'Smartsheet'], ['basecamp', 'Basecamp'], ['hotjar', 'Hotjar'], ['mixpanel', 'Mixpanel'], ['amplitude', 'Amplitude'],
  ['posthog', 'PostHog'], ['invision', 'InVision'], ['envato', 'Envato'], ['shutterstock', 'Shutterstock'], ['freepik', 'Freepik'],
  ['vimeo', 'Vimeo'], ['wistia', 'Wistia'], ['streamyard', 'StreamYard'], ['webex', 'Webex'], ['ringcentral', 'RingCentral'],
  ['quickbooks', 'QuickBooks'], ['intuit', 'QuickBooks'], ['xero', 'Xero'], ['linkedin', 'LinkedIn'],
];

// Tools that overlap in purpose; paying for more than one in a group is flagged.
const OVERLAP_GROUPS = [
  ['Zoom', 'Webex', 'GoTo', 'Google Workspace', 'Microsoft 365'],
  ['Notion', 'ClickUp', 'Asana', 'Linear', 'Atlassian', 'Airtable'],
  ['OpenAI', 'Anthropic'],
  ['Slack', 'Microsoft 365'],
  ['Dropbox', 'Google Workspace', 'Microsoft 365'],
  ['Keka', 'Darwinbox', 'greytHR'],
  ['HubSpot', 'Salesforce', 'Pipedrive', 'LeadSquared'],
  ['Zendesk', 'Intercom'],
  ['1Password', 'LastPass', 'Bitwarden'],
  ['TeamViewer', 'AnyDesk'],
  ['Tally', 'QuickBooks', 'Xero', 'Vyapar', 'Busy', 'Marg ERP'],
  ['GitHub', 'GitLab'],
  ['Vercel', 'Netlify', 'Render', 'Heroku'],
  ['Mixpanel', 'Amplitude', 'PostHog'],
  ['Otter', 'Fireflies'],
  ['Typeform', 'SurveyMonkey'],
  ['Wix', 'Squarespace', 'Webflow'],
];

// Vendors that usually bill Indian customers in USD, so the card adds a forex markup.
// Limit: a list-based guess; reading the markup lines banks print would be exact.
const USD_BILLED = new Set([
  'Notion', 'Slack', 'Figma', 'Zoom', 'Atlassian', 'GitHub', 'OpenAI', 'Anthropic', 'HubSpot',
  'Dropbox', 'Miro', 'Linear', 'Vercel', 'DigitalOcean', 'Mailchimp', 'Calendly', 'Loom',
  'Grammarly', 'Webflow', 'Intercom', 'Airtable', 'ClickUp', 'Asana', 'BrowserStack', 'Postman', 'Sentry', 'Framer',
  'Make', 'Render', 'Coda', 'Otter', 'Fireflies', 'Riverside', 'monday.com', 'Wix', 'Cursor', 'GoTo', 'Cloudflare', 'Netlify',
  'Heroku', 'Supabase', 'MongoDB', 'Datadog', 'New Relic', 'Twilio', 'SendGrid', 'Zendesk', 'Pipedrive', 'GitLab',
  'JetBrains', 'DocuSign', 'Typeform', 'SurveyMonkey', 'Semrush', 'Ahrefs', 'Squarespace', 'Namecheap', 'Perplexity',
  'Midjourney', 'ElevenLabs', 'Descript', 'Evernote', '1Password', 'LastPass', 'Bitwarden', 'Zapier', 'Smartsheet',
  'Basecamp', 'Hotjar', 'Mixpanel', 'Amplitude', 'PostHog', 'InVision', 'Envato', 'Shutterstock', 'Vimeo', 'Wistia',
  'StreamYard', 'RingCentral', 'Xero',
]);
// Typical Indian card: 3.5% forex markup, plus 18% GST charged on that markup.
export const FOREX_FACTOR = 1 + 0.035 * 1.18;
// A payee with one of these in its name is an Indian company, so it bills in rupees with Indian GST.
const INDIAN_BILLER = /\b(india|pvt|private limited)\b/i;
// IGST a registered company pays itself (reverse charge) when a foreign supplier's invoice has no Indian GST.
export const GST_RATE = 0.18;

const DAY = 86400000;
const SOFTWARE_HINT = /\b(subscr\w*|saas|software|cloud|licen[cs]e|hosting|domain|api|app ?store|google play|itunes|apple\.com)\b/i;
// Payees that repeat but are never software, even when the amount looks like a plan price.
const NOT_SOFTWARE_HINT = /\b(salary|salaries|wages|payroll|rent|lease|emi|loan|challan|gst|tds|epfo?|esic|tax|insurance|lombard|lic|premium|electricity|bescom|power|water|gas|fibernet|broadband|recharge|postpaid|airtel|jio|vodafone|bsnl|ads|advertising|security|motors|maintenance|society|school|fees?|tuition|sip|mutual|fund|credit card|card payment|bank|interest|transfer|self)\b/i;

// An unlisted payee that bills like a SaaS plan: the same amount every time (or billed in dollars),
// plan-sized, priced like a plan (1,499 / 999 / 2,449) and not named like rent, salary or a bill.
// Limit: a guess from price shape. A gym or streaming plan can pass, so the report labels it "guessed".
function looksLikePlan(txns, international) {
  if (txns.some((x) => NOT_SOFTWARE_HINT.test(x.description))) return false;
  const last = txns[txns.length - 1].amount;
  if (last > 50000) return false;
  if (international) return true;
  const steady = txns.length >= 2 && txns.every((x) => Math.abs(x.amount - last) <= last * 0.02);
  return steady && /(99|49)(\.00?)?$/.test(String(last));
}

// A separate word only: "asana" must not match a payee named "Hasanali". Built once, not per row.
const escape = (needle) => needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const VENDOR_PATTERNS = KNOWN_VENDORS.map(([needle, name]) => [new RegExp(`(^|[^a-z])${escape(needle)}($|[^a-z])`), name]);
// One pass over all names first: most rows (UPI, card spends) match none, and skip the per-name loop.
const ANY_VENDOR = new RegExp(`(^|[^a-z])(${KNOWN_VENDORS.map(([n]) => escape(n)).join('|')})($|[^a-z])`);

export function normalizeVendor(description) {
  const d = description.toLowerCase();
  if (ANY_VENDOR.test(d)) for (const [pattern, name] of VENDOR_PATTERNS) {
    if (pattern.test(d)) return { vendor: name, known: true };
  }
  // Fallback: strip masked card numbers, payment-rail words and digits, keep the first two real words,
  // so "POS 4123XXXXXX5678 REFRENS" and "ACH D- REFRENS" both group as "refrens".
  const cleaned = d
    .replace(/\b\w*x{4,}\w*\b/g, ' ')
    .replace(/\b(upi|pos|ach|nach|imps|neft|ecom|intl|txn|ref|www|com|in|pvt|ltd|inc|si|autopay|me|dc|cc|dr|cr)\b/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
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

// Corrections are the user's own verdicts, { [vendor]: true | false }, applied over the rules.
export function detectSubscriptions(rows, { asOf = new Date(), corrections = {} } = {}) {
  return summarize(findRecurring(rows, { asOf }), { asOf, corrections });
}

// One payee's charges, split where two accounts pay it over the same period (two plans). Accounts that
// pay one after the other are a single plan whose card changed.
function plansOf(txns) {
  const byAccount = new Map();
  for (const x of txns) {
    if (!byAccount.has(x.account)) byAccount.set(x.account, []);
    byAccount.get(x.account).push(x);
  }
  const plans = [];
  for (const own of [...byAccount.values()].sort((a, b) => a[0].t - b[0].t)) {
    const earlier = plans.find((p) => p[p.length - 1].t < own[0].t);
    if (earlier) for (const x of own) earlier.push(x);
    else plans.push(own);
  }
  return plans;
}

// Stage 1: every payee that repeats, with the rules' guess at whether it is software.
// Rows may carry an `account` (see merge.js); without one they all belong to the same statement.
export function findRecurring(rows, { asOf = new Date() } = {}) {
  const groups = new Map();
  for (const r of rows) {
    if (!(r.amount > 0) || !r.date) continue;
    const { vendor, known } = normalizeVendor(r.description);
    if (!groups.has(vendor)) groups.set(vendor, { known, txns: [] });
    groups.get(vendor).txns.push({ ...r, t: new Date(r.date).getTime() });
  }

  // "Stopped" is judged against the statement's own last day, so an older statement isn't all "stopped".
  // A loop, not Math.max(...dates): spreading lakhs of rows overflows the call stack.
  let statementStart = Infinity;
  let statementEnd = -Infinity;
  const accountEnd = new Map();
  for (const { txns } of groups.values()) {
    for (const x of txns) {
      if (x.t < statementStart) statementStart = x.t;
      if (x.t > statementEnd) statementEnd = x.t;
      if (!(x.t <= accountEnd.get(x.account))) accountEnd.set(x.account, x.t);
    }
  }

  const candidates = [];
  const plans = [];
  for (const [vendor, { known, txns }] of groups) {
    txns.sort((a, b) => a.t - b.t);
    const own = plansOf(txns);
    for (const p of own) plans.push({ vendor, known, txns: p, split: own.length > 1 });
  }
  for (const { vendor, known, txns, split } of plans) {
    let cadence = null;
    if (txns.length >= 2) {
      const gaps = txns.slice(1).map((x, i) => (x.t - txns[i].t) / DAY);
      cadence = cadenceFor(median(gaps));
    }
    // A single charge from a known SaaS vendor is still worth surfacing (likely annual).
    if (!cadence && !(known && txns.length === 1)) continue;

    const last = txns[txns.length - 1];
    const amounts = txns.map((x) => x.amount);
    const effectiveCadence = cadence ?? 'annual';
    const gapMs = NEXT_GAP_DAYS[effectiveCadence] * DAY;
    let next = last.t + gapMs;
    while (next < asOf.getTime()) next += gapMs; // a renewal date in the past is useless to show
    // Judged against its own account: a card statement ending in June says nothing about July.
    const daysSinceLast = Math.round((accountEnd.get(last.account) - last.t) / DAY);
    const monthlyCost = Math.round(last.amount * MONTHLY_FACTOR[effectiveCadence]); // current price, not historical
    const international =
      !INDIAN_BILLER.test(last.description) &&
      (USD_BILLED.has(vendor) || txns.some((x) => /\b(usd|intl|foreign|fx)\b/i.test(x.description)));

    candidates.push({
      vendor,
      id: split ? `${vendor} · ${last.account}` : vendor,
      ...(split && { account: last.account }),
      known,
      // An unlisted payee counts only if its description says software or it bills like a plan;
      // other repeating payments (rent, salaries, suppliers) stay out of the software total.
      software: known || txns.some((x) => SOFTWARE_HINT.test(x.description)) || looksLikePlan(txns, international),
      guessed: !known && !txns.some((x) => SOFTWARE_HINT.test(x.description)) && looksLikePlan(txns, international),
      cadence: cadence ?? 'unconfirmed',
      charges: txns.length,
      lastAmount: last.amount,
      typicalAmount: median(amounts),
      monthlyCost,
      international,
      trueMonthlyCost: Math.round(international ? monthlyCost * FOREX_FACTOR : monthlyCost),
      lastCharged: last.date,
      nextRenewal: new Date(next).toISOString().slice(0, 10),
      priceIncrease: amounts.length >= 2 && last.amount > median(amounts.slice(0, -1)) * 1.05,
      possiblyCancelled: cadence !== null && daysSinceLast > NEXT_GAP_DAYS[cadence] * 1.5, // missed a cycle and a half
    });
  }
  const iso = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null);
  return { candidates, period: { from: iso(statementStart), to: iso(statementEnd) } };
}

// Stage 2: split candidates into software and the rest, then total it up. Needs no statement rows,
// so a saved report can be re-sorted when the user corrects it. `hiddenOthers` counts left-out
// payees that were not saved (their names may be people's, so they stay out of storage).
export function summarize({ candidates, period, hiddenOthers = 0 }, { asOf = new Date(), corrections = {} } = {}) {
  const isSoftware = (c) => corrections[c.vendor] ?? c.software;
  const byCost = (a, b) => b.monthlyCost - a.monthlyCost;
  const tag = (c) => ({ ...c, id: c.id ?? c.vendor, corrected: c.vendor in corrections });
  const subs = candidates.filter(isSoftware).map(tag).sort(byCost);
  const others = candidates.filter((c) => !isSoftware(c)).map(tag).sort(byCost);

  const active = subs.filter((s) => !s.possiblyCancelled);
  const vendors = new Set(active.map((s) => s.vendor));
  // Two groups can shrink to the same pair (Zoom gone: Google Workspace + Microsoft 365 twice); report it once.
  const overlaps = [
    ...new Map(
      OVERLAP_GROUPS.map((g) => g.filter((v) => vendors.has(v)))
        .filter((g) => g.length > 1)
        .map((g) => [g.join('+'), g]),
    ).values(),
  ];

  const cost = {};
  for (const s of active) cost[s.vendor] = (cost[s.vendor] || 0) + s.trueMonthlyCost;
  const gst = active.filter((s) => s.international).map((s) => ({ ...s, gst: Math.round(s.lastAmount * GST_RATE) }));
  const sum = (list, key) => list.reduce((acc, s) => acc + s[key], 0);
  const soon = asOf.getTime() + 30 * DAY;

  return {
    candidates,
    period,
    hiddenOthers,
    subscriptions: subs,
    others,
    otherRecurring: others.length + hiddenOthers,
    totalMonthly: sum(active, 'monthlyCost'),
    totalTrueMonthly: sum(active, 'trueMonthlyCost'),
    vendorCount: vendors.size,
    vendorCost: cost,
    // The same tool charged to two accounts. Not counted as a saving: it can be two teams' plans.
    paidTwice: [...vendors].map((v) => active.filter((s) => s.vendor === v)).filter((g) => g.length > 1),
    // Possible reverse-charge GST, kept out of the totals because it can usually be claimed back.
    gst,
    gstMonthly: Math.round(sum(gst, 'monthlyCost') * GST_RATE),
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
