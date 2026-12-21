# SubSense

Find every rupee your startup spends on software. Drop a bank or card statement (CSV or PDF, password-protected PDFs included) and SubSense shows what you pay each month, which tools overlap, which prices went up, which plans look forgotten, and what renews next.

**Everything runs in your browser.** The statement is never uploaded: there is no backend. Only the analysed result (tool names, amounts, dates) is saved, in `localStorage`, until you clear it.

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # engine tests (Vitest)
npm run build   # static site in dist/, host anywhere
```

Click **Try a sample statement** to see it work without your own data.

## How it's built

```
src/
  engine/              pure logic, no UI, fully tested
    detect.js          finds recurring charges, cadence, price hikes, overlaps, forex cost
    statement.js       reads CSV or PDF (pdf.js, loaded only when a PDF is dropped)
    ics.js             renewal reminders as a calendar file
    *.test.js
  lib/
    motion.js          Motion tokens, springs and shared variants
    format.js          ₹ and date formatting
  components/
    Upload.jsx         drop zone, PDF password prompt, sample data
    Dashboard.jsx      totals (animated count-up), attention cards, subscription table
    Icons.jsx
  App.jsx              state, persistence, screen transitions
```

- **Animation:** [Motion](https://motion.dev) (`motion/react`), with values taken only from `src/lib/motion.js`. `MotionConfig reducedMotion="user"` turns movement off for people who ask their OS for reduced motion.
- **No third-party requests:** system fonts, no analytics, no CDN, so "nothing leaves your device" is literally true. Checked in Chrome DevTools: every request goes to the app's own host.
- **Lighthouse (mobile):** Accessibility 100, Best Practices 100, SEO 100.

## Known limits

- PDF reading is a heuristic: it groups text into lines and uses the running balance to tell debits from credits. Unusual bank layouts may need the CSV export.
- The forex figure is an estimate (3.5% card markup plus 18% GST on it) for tools that usually bill in USD.
- Vendor recognition covers about 35 common tools; others show as "unrecognised" if they recur.

See `docs/COMPLIANCE.md` for the Indian regulatory review and why bank linking is deliberately left out.
