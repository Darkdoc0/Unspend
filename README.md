# Unspend

Find every rupee your startup spends on software. Drop a bank or card statement (CSV, Excel .xlsx or PDF, password-protected PDFs included) and Unspend shows what you pay each month, which tools overlap, which prices went up, which plans look forgotten, and what renews next.

**Everything runs in your browser.** The statement is never uploaded: there is no backend. Only the analysed result (tool names, amounts, dates) is saved, in `localStorage`, until you clear it. The sample report is never saved.

## Run it

```bash
npm install
npm run dev     # local dev server
npm test        # engine tests (Vitest)
npm run build   # static site in dist/, host anywhere (Vercel, Netlify, Cloudflare Pages)
```

## The page

One continuous scene, driven by scroll with [anime.js](https://animejs.com) (`onScroll` synced timelines):

1. **The desk.** A night desk (photo), lamp light and a printed statement on separate planes that move at different rates.
2. **Push in.** The statement rises and turns until it is the page.
3. **The reading (the signature move).** Your scroll position is the reading position: a highlighter marks every software charge and the tally climbs to what the statement really paid, ending on the monthly figure, circled.
4. **Clippings.** The sample's findings slide past sideways.
5. **Proof.** Why nothing leaves the tab.
6. **Your statement.** Back to the desk, with an empty sheet as the drop zone.

Every number on the page comes from running the real engine on `public/sample-statement.csv`. With reduced motion on, nothing is pinned or scrubbed: the same scene is shown still and already read.

The report (dashboard) uses [Motion](https://motion.dev) for its entrance, count-up and bars, with values from `src/lib/motion.js`.

## How it's built

```
src/
  engine/              pure logic, no UI, fully tested
    detect.js          recurring charges, cadence, price rises, overlaps, forex cost
    statement.js       reads CSV, Excel or PDF (read-excel-file and pdf.js load only when needed)
    ics.js             renewal reminders as a calendar file
  lib/
    sample.js          the bundled sample statement and its analysis
    motion.js          Motion tokens and springs
    format.js          ₹ and date formatting
  components/
    Landing.jsx        the scroll scene (anime.js)
    Upload.jsx         the closing drop zone and PDF password prompt
    Dashboard.jsx      the report
  App.jsx              state, persistence, landing vs report
scripts/
  gen-desk.mjs         regenerates the desk photos (kie.ai)
scrollcraft/builds/subsense/BRIEF.md   the design brief and feeling curve
```

### Desk photos

`public/img/desk-wide.jpg` and `desk-tall.jpg` were generated with kie.ai (Flux-2 Pro). To regenerate, put `KIE_AI_API_KEY=...` in `.env.local` (git-ignored; never prefix it `VITE_`, or Vite would ship it to browsers) and run:

```bash
node --env-file=.env.local scripts/gen-desk.mjs
```

## Checks

- Fonts (Newsreader, Inter) and photos are bundled, so the page makes no third-party requests. Verified in Chrome DevTools: every request goes to the app's own host, before and after analysing.
- Lighthouse (mobile, production build): Accessibility 100, Best Practices 100, SEO 100.
- Checked at 1440×900, 390×844 and with reduced motion.

## Test data

`npm run gen:data` writes made-up company statements into `test-data/` (git-ignored), each with an answer key listing the subscriptions planted in it:

| File | Rows | Period |
|---|---|---|
| `statement-small.csv` | about 5,000 | 1 year |
| `statement-large.csv` and `statement-large-signed.csv` | about 84,000 | 3 years |
| `statement-huge.csv` (29 MB) | about 3.4 lakh | 5 years |
| `statement-legacy.csv` | about 57,000 | 3 years, narrations cut to 25 characters |

Each has 23 software plans: price rises, a cancelled plan, annual and quarterly billing, dollar-billed tools whose rupee amount drifts, the same tool under two names, card and standing-instruction prefixes, and one tool (Refrens) that nothing marks as software, so it is found only after a correction. Salaries, rent, tax, a loan, ads, everyday UPI and card spend, and lookalikes such as Linear Motors and Sentry Security must not count. `npm run score -- test-data/statement-large.csv` grades Unspend against the key. The same seed always gives the same file; `--years`, `--per-day` and `--seed` make other sizes.

## Corrections

Every row in the report has "Not software", and payments left out have "Count as software". Unspend keeps these choices in this browser (`unspend.corrections.v1`) and applies them to the open report and to every statement read later. The saved report holds only software and the payees you ruled on; other repeating payees are often people (salaries), so only their count is saved.

## Known limits

- PDF reading is a heuristic: it groups text into lines and uses the running balance to tell debits from credits. Unusual bank layouts may need the CSV export.
- The forex figure is an estimate (3.5% card markup plus 18% GST on it) for tools that usually bill in USD.
- Vendor recognition covers about 35 common tools; others show as "unrecognised" if they recur.
- Not yet tested on a real iPhone or Android device (only emulated).

See `docs/COMPLIANCE.md` for the Indian regulatory review and why bank linking is deliberately left out.
