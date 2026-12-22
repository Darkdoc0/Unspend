<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.svg">
    <img src="docs/media/logo-light.svg" alt="Unspend" width="300">
  </picture>
</p>

<p align="center">
  <strong>Find every rupee your company spends on software.</strong><br>
  Drop your bank and card statements. See what you pay each month, which tools overlap, which prices went up,<br>
  which plans look forgotten, and what renews next. <strong>The statement never leaves your browser.</strong>
</p>

<p align="center">
  <a href="https://unspend-lovat.vercel.app"><strong>Try it live → unspend-lovat.vercel.app</strong></a>
</p>

<p align="center">
  <a href="#run-it">Run it</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#test-data">Test data</a> ·
  <a href="docs/COMPLIANCE.md">Compliance notes</a> ·
  <a href="LICENSE">MIT licence</a>
</p>

<p align="center">
  <img src="docs/media/landing.jpeg" alt="The Unspend landing page: a printed bank statement on a walnut desk at night, with the headline 'Your bank statement already knows what software is costing you.'" width="900">
</p>

## How it works

| 1. Scroll, and it reads | 2. It adds it up | 3. You get the report |
|---|---|---|
| <img src="docs/media/reading.jpeg" alt="A statement being read line by line: software charges highlighted in yellow, a running total on the right"> | <img src="docs/media/verdict.jpeg" alt="The verdict: 'That is ₹23,700 a month on software. ₹2,84,400 a year.' with the monthly figure circled in red"> | <img src="docs/media/report.jpeg" alt="The report: '₹23,700 a month goes to software', with could-save, hidden forex and next-renewal figures"> |
| A sample statement is read as you scroll; software charges get highlighted. | It lands on the real monthly figure, circled. | Your own statement becomes a report like this one. |

**What the report finds**

- **Every subscription:** about 120 tools recognised by name (Slack, Notion, AWS, Zoho, Keka, Tally and more), any repeating payment whose description says software, hosting, licence or domain, and unlisted tools that bill like a plan (the same ₹1,499 or ₹999 every month), marked *guessed*.
- **Overlaps:** two tools doing the same job (OpenAI and Anthropic, Zoom and Google Workspace), and what dropping one would save.
- **Price rises:** a plan that now costs more than it used to.
- **Forgotten plans:** a charge that stopped arriving.
- **Hidden cost:** the card's forex markup on dollar-billed tools.
- **GST to check:** the 18% IGST a GST-registered company pays itself (reverse charge) when a foreign tool's invoice shows no Indian GST, per tool.
- **Paid twice:** the same tool charged to two accounts, when you read several statements together.
- **Renewals:** what bills in the next 30 days, as a calendar file.

<p align="center">
  <img src="docs/media/ledger.jpeg" alt="The subscription table: tool, billing, per month, with forex, next renewal and a 'Not software' button on each row" width="820">
</p>

**It learns from you.** Every row has *Not software*, and repeating payments it left out have *Count as software*. Unspend remembers your choices in this browser and applies them to every statement after.

<p align="center">
  <img src="docs/media/mobile.jpeg" alt="The landing page on a phone" width="260">
</p>

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # engine tests (Vitest)
npm run build      # static site in dist/; the live copy is on Vercel and redeploys on every push to master
```

## Architecture

There is no backend. The whole app is a static site; reading, analysis and storage all happen in the visitor's browser tab.

```mermaid
flowchart TB
  file["Statement file: CSV, Excel or PDF"]
  subgraph tab["Your browser tab · nothing is uploaded"]
    reader["statement.js reads the file<br/>read-excel-file · pdf.js"]
    find["findRecurring() groups payees<br/>and finds billing cycles"]
    sum["summarize() decides what is software<br/>totals · overlaps · renewals"]
    report["Report · React + Motion"]
    store[("localStorage<br/>saved report + your corrections")]
    ics["Calendar file .ics"]
  end
  file --> reader
  reader -- "rows: date, description, amount" --> find
  find -- "repeating payees" --> sum
  sum --> report
  report -- "Not software / Count as software" --> store
  store -- "your corrections" --> sum
  report --> ics
```

How each repeating payee is judged:

```mermaid
flowchart TD
  p["A payee in the statement"] --> r{"Repeats monthly,<br/>quarterly or yearly?"}
  r -- no --> x["Ignored as one-off spend<br/>(unless it is a known tool)"]
  r -- yes --> c{"You corrected it?"}
  c -- yes --> you["Your answer wins"]
  c -- no --> k{"Known tool?"}
  k -- yes --> s["Counted as software"]
  k -- no --> h{"Says software,<br/>hosting, licence…?"}
  h -- yes --> s
  h -- no --> o["Left out: rent, salaries,<br/>suppliers, tax"]
```

### Project structure

```
src/
  engine/              pure logic, no UI, fully tested
    detect.js          vendors, billing cycles, price rises, overlaps, forex cost, corrections
    statement.js       reads CSV, Excel or PDF (read-excel-file and pdf.js load only when needed)
    merge.js           joins several files, counting overlapping days of one account once
    ics.js             renewal reminders as a calendar file
  lib/
    sample.js          the bundled sample statement and its analysis
    motion.js          Motion tokens and springs
    format.js          ₹ and date formatting
  components/
    Landing.jsx        the scroll scene (anime.js)
    Upload.jsx         the drop zone and PDF password prompt
    Dashboard.jsx      the report and correction buttons
    Logo.jsx           the mark and wordmark
  App.jsx              state, saving, landing vs report
scripts/
  gen-statement.mjs    generates large test statements with answer keys
  score-statement.mjs  grades detection against an answer key
  gen-desk.mjs         regenerates the desk photos (kie.ai)
docs/
  COMPLIANCE.md        Indian regulatory review
  media/               logo and screenshots for this page
```

### The landing page

One continuous scene, driven by scroll with [anime.js](https://animejs.com) (`onScroll` synced timelines):

1. **The desk.** A night desk (photo), lamp light and a printed statement on separate planes that move at different rates.
2. **Push in.** The statement rises and turns until it is the page.
3. **The reading.** Your scroll position is the reading position: a highlighter marks every software charge and the tally climbs to what the statement really paid, ending on the monthly figure, circled.
4. **Clippings.** The sample's findings slide past sideways.
5. **Proof.** Why nothing leaves the tab.
6. **Your statement.** Back to the desk, with an empty sheet as the drop zone.

With reduced motion on, nothing is pinned or scrubbed: the same scene is shown still and already read. The report uses [Motion](https://motion.dev) for its entrance, count-up and bars.

## Privacy

- **No upload, no server, no account.** The statement is read in the tab and never sent anywhere. Fonts and photos are bundled, so the page makes no third-party requests (checked in Chrome DevTools, before and after analysing).
- **What is saved, and where:** only the analysed report (tool names, amounts, dates, and a shortened file name when a tool is paid from two accounts, with long numbers cut to their last four digits) and your corrections, in this browser's `localStorage`, until you clear them. Other repeating payees are often people (salaries), so only their count is saved, never their names.
- **The sample report is never saved.**

## Test data

`npm run gen:data` writes made-up company statements into `test-data/` (git-ignored), each with an answer key listing the subscriptions planted in it:

| File | Rows | Period |
|---|---|---|
| `statement-small.csv` | about 5,000 | 1 year |
| `statement-large.csv` and `statement-large-signed.csv` | about 84,000 | 3 years |
| `statement-huge.csv` (29 MB) | about 3.4 lakh | 5 years |
| `statement-legacy.csv` | about 57,000 | 3 years, narrations cut to 25 characters |

Each has 23 software plans: price rises, a cancelled plan, annual and quarterly billing, dollar-billed tools whose rupee amount drifts, the same tool under two names, card and standing-instruction prefixes, and one tool (Refrens) that is in no list and whose description never says software, so it can only be found by how it bills. Salaries, rent, tax, a loan, ads, everyday UPI and card spend, and lookalikes such as Linear Motors and Sentry Security must not count.

```bash
npm run score -- test-data/statement-large.csv
```

grades Unspend against the key. Current result on every file: 23 of 23 found, exact to the rupee, with no false positives and no corrections. The same seed always gives the same file; `--years`, `--per-day` and `--seed` make other sizes.

## Checks

- Lighthouse (mobile, production build): Accessibility 100, Best Practices 100, SEO 100.
- Checked at 1440×900, 390×844 and with reduced motion.
- 3.4 lakh transactions analyse in about 2.5 seconds.

## Known limits

- PDF reading is a heuristic: it groups text into lines and uses the running balance to tell debits from credits. Unusual bank layouts may need the CSV or Excel export.
- The forex figure is an estimate (3.5% card markup plus 18% GST on it) for tools that usually bill in USD.
- The GST figure is a prompt to check, not tax advice. A statement can't show whether an invoice already carried Indian GST, and it assumes a tool on the foreign list bills from abroad.
- When several files are read together, Unspend works out which belong to the same account from their charges and payees. Two exports with little in common are treated as two accounts.
- An unlisted tool with an odd price (₹1,640 rather than ₹1,499) is missed until you mark it; a gym or streaming plan on the company card can be guessed as software until you mark it *Not software*.
- Old `.xls` Excel files are not read; save as `.xlsx` or CSV.
- Not yet tested on a real iPhone or Android device (only emulated).

### Desk photos

`public/img/desk-wide.jpg` and `desk-tall.jpg` were generated with kie.ai (Flux-2 Pro). To regenerate, put `KIE_AI_API_KEY=...` in `.env.local` (git-ignored; never prefix it `VITE_`, or Vite would ship it to browsers) and run:

```bash
node --env-file=.env.local scripts/gen-desk.mjs
```

See [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) for the Indian regulatory review and why bank linking is deliberately left out.

## Licence

[MIT](LICENSE). The desk photos in `public/img/` were generated for this project and are covered by the same licence.
