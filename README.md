<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.svg">
    <img src="docs/media/logo-light.svg" alt="Unspend" width="300">
  </picture>
</p>

<p align="center">
  <strong>Find every rupee your company spends on software.</strong><br>
  Drop a bank or card statement. See what you pay each month, which tools overlap, which prices went up,<br>
  which plans look forgotten, and what renews next. <strong>The statement never leaves your browser.</strong>
</p>

<p align="center">
  <a href="#run-it">Run it</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#test-data">Test data</a> ·
  <a href="docs/COMPLIANCE.md">Compliance notes</a>
</p>

<p align="center">
  <img src="docs/media/landing.jpeg" alt="The Unspend landing page: a printed bank statement on a walnut desk at night, with the headline 'Your bank statement already knows what software is costing you.'" width="900">
</p>

## How it works

| 1. Scroll, and it reads | 2. It adds it up | 3. You get the report |
|---|---|---|
| <img src="docs/media/reading.jpeg" alt="A statement being read line by line: software charges highlighted in yellow, a running total on the right"> | <img src="docs/media/verdict.jpeg" alt="The verdict: 'That is ₹23,700 a month on software. ₹2,84,400 a year.' with the monthly figure circled in red"> | <img src="docs/media/report.jpeg" alt="The report: '₹23,700 a month goes to software', with could-save, hidden forex and next-renewal figures"> |
| The landing page reads a sample statement as you scroll: every software charge gets highlighted and the total climbs. | It ends on the real monthly figure, circled. Every number comes from running the engine on the sample. | Drop your own CSV, Excel or PDF statement and get a report like this, built in your browser. |

**What the report finds**

- **Every subscription:** about 120 tools recognised by name (Slack, Notion, AWS, Zoho, Keka, Tally and more), plus any repeating payment whose description says software, hosting, licence or domain.
- **Overlaps:** two tools doing the same job (OpenAI and Anthropic, Zoom and Google Workspace), and what dropping one would save.
- **Price rises:** a plan that now costs more than it used to.
- **Forgotten plans:** a charge that stopped arriving.
- **Hidden cost:** the card's forex markup and GST on dollar-billed tools.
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
npm run build      # static site in dist/, host anywhere (Vercel, Netlify, Cloudflare Pages)
```

## Architecture

There is no backend. The whole app is a static site; reading, analysis and storage all happen in the visitor's browser tab.

```mermaid
flowchart LR
  file["Statement file<br/>CSV · Excel · PDF"]

  subgraph tab["Your browser tab (nothing is uploaded)"]
    direction LR
    reader["statement.js<br/>reads the file<br/>(read-excel-file, pdf.js)"]
    rows["rows<br/>date · description · amount"]
    find["findRecurring()<br/>groups payees,<br/>finds billing cycles"]
    sum["summarize()<br/>software or not,<br/>totals, overlaps, renewals"]
    report["Report<br/>(React + Motion)"]
    store[("localStorage<br/>saved report<br/>+ your corrections")]
    ics["Calendar file<br/>(.ics)"]
  end

  file --> reader --> rows --> find --> sum --> report
  report -- "Not software /<br/>Count as software" --> store
  store -- "corrections" --> sum
  sum --> store
  report --> ics
```

How each repeating payee is judged:

```mermaid
flowchart TD
  p["A payee in the statement"] --> r{"Charged on a monthly,<br/>quarterly or yearly rhythm?<br/>(or a known tool, even once)"}
  r -- no --> x["Ignored: one-off spend"]
  r -- yes --> c{"Have you corrected it?"}
  c -- "yes" --> you["Your answer wins"]
  c -- no --> k{"A known tool?<br/>(about 120 billing names)"}
  k -- yes --> s["Counted as software"]
  k -- no --> h{"Description says software,<br/>cloud, hosting, licence, domain…?"}
  h -- yes --> s
  h -- no --> o["Left out: rent, salaries,<br/>suppliers, tax"]
```

### Project structure

```
src/
  engine/              pure logic, no UI, fully tested
    detect.js          vendors, billing cycles, price rises, overlaps, forex cost, corrections
    statement.js       reads CSV, Excel or PDF (read-excel-file and pdf.js load only when needed)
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
- **What is saved, and where:** only the analysed report (tool names, amounts, dates) and your corrections, in this browser's `localStorage`, until you clear them. Other repeating payees are often people (salaries), so only their count is saved, never their names.
- **The sample report is never saved.**

## Test data

`npm run gen:data` writes made-up company statements into `test-data/` (git-ignored), each with an answer key listing the subscriptions planted in it:

| File | Rows | Period |
|---|---|---|
| `statement-small.csv` | about 5,000 | 1 year |
| `statement-large.csv` and `statement-large-signed.csv` | about 84,000 | 3 years |
| `statement-huge.csv` (29 MB) | about 3.4 lakh | 5 years |
| `statement-legacy.csv` | about 57,000 | 3 years, narrations cut to 25 characters |

Each has 23 software plans: price rises, a cancelled plan, annual and quarterly billing, dollar-billed tools whose rupee amount drifts, the same tool under two names, card and standing-instruction prefixes, and one tool (Refrens) that nothing marks as software, so it is found only after a correction. Salaries, rent, tax, a loan, ads, everyday UPI and card spend, and lookalikes such as Linear Motors and Sentry Security must not count.

```bash
npm run score -- test-data/statement-large.csv
```

grades Unspend against the key. Current result on every file: 22 of 23 found with no false positives; 23 of 23, exact to the rupee, after the one correction. The same seed always gives the same file; `--years`, `--per-day` and `--seed` make other sizes.

## Checks

- Lighthouse (mobile, production build): Accessibility 100, Best Practices 100, SEO 100.
- Checked at 1440×900, 390×844 and with reduced motion.
- 3.4 lakh transactions analyse in about 2.5 seconds.

## Known limits

- PDF reading is a heuristic: it groups text into lines and uses the running balance to tell debits from credits. Unusual bank layouts may need the CSV or Excel export.
- The forex figure is an estimate (3.5% card markup plus 18% GST on it) for tools that usually bill in USD.
- A tool that is not in the list and whose description never says software is missed until you mark it.
- Old `.xls` Excel files are not read; save as `.xlsx` or CSV.
- Not yet tested on a real iPhone or Android device (only emulated).

### Desk photos

`public/img/desk-wide.jpg` and `desk-tall.jpg` were generated with kie.ai (Flux-2 Pro). To regenerate, put `KIE_AI_API_KEY=...` in `.env.local` (git-ignored; never prefix it `VITE_`, or Vite would ship it to browsers) and run:

```bash
node --env-file=.env.local scripts/gen-desk.mjs
```

See [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) for the Indian regulatory review and why bank linking is deliberately left out.
