import { useEffect, useMemo, useRef } from 'react';
import { animate, createAnimatable, createScope, createTimeline, onScroll, splitText, stagger, svg } from 'animejs';
import { normalizeVendor } from '../engine/detect.js';
import { inr, shortDate } from '../lib/format.js';
import { analyseSample, sampleRows } from '../lib/sample.js';
import Upload from './Upload.jsx';
import Logo from './Logo.jsx';

const rupees = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2 });
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' });

// One continuous scene: the desk, the sheet rising to fill the screen, the visitor's scroll reading it
// (the signature move), the findings as clippings, the proof, and finally their own statement.
export default function Landing({ upload, startAt = 'top' }) {
  const root = useRef(null);
  const result = useMemo(analyseSample, []);
  const subs = useMemo(() => Object.fromEntries(result.subscriptions.map((s) => [s.vendor, s])), [result]);
  // A real statement is chronological, so the highlights land scattered, the way they would on yours.
  const rows = useMemo(
    () =>
      [...sampleRows]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => ({ ...r, sub: subs[normalizeVendor(r.description).vendor] ?? null })),
    [subs],
  );
  const clippings = useMemo(() => findings(result, subs), [result, subs]);

  // Coming back from a report: open on the drop zone rather than replaying the whole story.
  useEffect(() => {
    if (startAt === 'read') document.getElementById('read')?.scrollIntoView({ behavior: 'instant' });
    else scrollTo({ top: 0, behavior: 'instant' });
  }, [startAt]);

  useEffect(() => {
    const scope = createScope({ root, mediaQueries: { reduce: '(prefers-reduced-motion: reduce)' } }).add((self) => {
      const $ = (s) => root.current.querySelector(s);
      const $$ = (s) => [...root.current.querySelectorAll(s)];
      const rowEls = $$('.ledger-row');
      const tallyEl = $('.tally-figure');
      const countEl = $('.tally-count');
      const foundEl = $('.tally-list');
      // Reading the statement: every row before `upto` has been read; software rows get highlighted
      // and their charge is added, so the tally climbs line by line to what the statement really paid.
      let shown = -1;
      let prev = 0;
      const read = (upto) => {
        const n = Math.min(rows.length, Math.floor(upto));
        if (n === shown) return;
        shown = n;
        // Only rows whose state changed are touched: re-classing every row restyles the whole list each frame.
        for (let i = Math.max(0, Math.min(n, prev)); i < Math.max(n, prev); i++) rowEls[i].classList.toggle('is-read', i < n);
        prev = n;
        let paid = 0;
        let charges = 0;
        const tools = new Set();
        rows.forEach((r, i) => {
          if (i < n && r.sub) {
            paid += r.amount;
            charges += 1;
            tools.add(r.sub.vendor);
          }
        });
        tallyEl.textContent = inr(paid);
        countEl.textContent = `${charges} ${charges === 1 ? 'charge' : 'charges'} marked`;
        foundEl.textContent = [...tools].join(', ');
      };

      // Leave no classes behind when the scope re-runs (e.g. reduced motion toggled mid-visit).
      const list = $('.ledger-rows');
      const verdict = $('.verdict');
      const clear = () => {
        rowEls.forEach((el) => el.classList.remove('is-read'));
        verdict.classList.remove('is-shown');
        list.style.transform = '';
        prev = 0;
      };

      if (self.matches.reduce) {
        read(rows.length); // still composition: the statement arrives already read
        verdict.classList.add('is-shown');
        return clear;
      }

      // Acts 1 and 2: desk to page. Layers move at different rates so the desk has depth.
      const sheet = $('.sheet');
      // shortcut: cover scale is measured once; a big window resize mid-scroll leaves an edge showing until reload.
      const cover = Math.max(innerWidth / sheet.offsetWidth, innerHeight / sheet.offsetHeight) * 1.35;
      createTimeline({
        defaults: { ease: 'linear', duration: 1000 },
        autoplay: onScroll({ target: $('.act-desk'), enter: 'top top', leave: 'bottom bottom', sync: true }),
      })
        .add('.desk-plate', { scale: [1.04, 1.16], y: ['0%', '-4%'] }, 0)
        .add('.lamp', { opacity: [1, 0.35], x: ['0%', '-8%'] }, 0)
        .add('.hero-copy', { y: [0, -90], opacity: [1, 0], duration: 380 }, 120)
        .add('.masthead', { opacity: [1, 0], duration: 250 }, 150)
        .add('.sheet', { rotateX: [36, 0], rotateZ: [-6, 0], y: ['0%', '-12%'], scale: [1, cover], duration: 620 }, 300)
        .add('.sheet-print', { opacity: [1, 0], duration: 200 }, 640)
        .add('.desk-dim', { opacity: [0, 1], duration: 260 }, 680);

      // Pointer depth on the hero: the sheet drifts against the desk, never the text.
      const sheetDrift = createAnimatable('.sheet-drift', { x: 700, y: 700, ease: 'out(3)' });
      const onMove = (e) => {
        const dx = e.clientX / innerWidth - 0.5;
        const dy = e.clientY / innerHeight - 0.5;
        sheetDrift.x(dx * 14).y(dy * 10);
      };
      addEventListener('pointermove', onMove);

      // Act 3, the peak: the scroll position is the reading position.
      const [ring] = svg.createDrawable('.verdict-ring path');
      let ringShown = false;
      const reader = { i: 0 };
      // Row height read once (and on resize), never inside the scroll update: reading layout right after
      // the class changes above forces a full layout every frame, which is what made phones stutter.
      let rowH = rowEls[0].offsetHeight;
      const onResize = () => { rowH = rowEls[0].offsetHeight; };
      addEventListener('resize', onResize);
      animate(reader, {
        i: rows.length * 1.22, // the last fifth of the scroll holds on the verdict
        ease: 'linear',
        duration: 1000,
        onUpdate: () => {
          list.style.transform = `translate3d(0,${-Math.min(reader.i, rows.length - 1) * rowH}px,0)`;
          read(reader.i);
          const done = reader.i >= rows.length;
          if (done === ringShown) return;
          ringShown = done;
          verdict.classList.toggle('is-shown', done);
          animate(ring, { draw: done ? ['0 0', '0 1'] : '0 0', duration: done ? 900 : 200, delay: done ? 250 : 0, ease: 'inOut(3)' });
        },
        autoplay: onScroll({ target: $('.act-read'), enter: 'top top', leave: 'bottom bottom', sync: true }),
      });

      // Act 4: findings travel sideways, the way you'd lay clippings along a desk.
      const track = $('.clip-track');
      animate(track, {
        x: [0, () => -Math.max(0, track.scrollWidth - track.parentElement.clientWidth)],
        ease: 'linear',
        duration: 1000,
        autoplay: onScroll({ target: $('.act-clips'), enter: 'top top', leave: 'bottom bottom', sync: true }),
      });

      // Act 5: the proof sets itself line by line, once.
      // Lines exist only once the fonts have laid out, and change on resize, so the effect reruns per split.
      splitText('.proof-lede', { lines: { wrap: 'clip' } }).addEffect(({ lines }) =>
        animate(lines, {
          y: ['100%', '0%'],
          duration: 900,
          delay: stagger(90),
          ease: 'out(4)',
          autoplay: onScroll({ target: $('.act-proof'), enter: { target: 'top', container: '75%' } }),
        }),
      );
      animate('.proof-point', {
        opacity: [0, 1],
        y: [24, 0],
        duration: 700,
        delay: stagger(120, { start: 300 }),
        ease: 'out(3)',
        autoplay: onScroll({ target: $('.proof-points'), enter: { target: 'top', container: '90%' } }),
      });

      return () => {
        removeEventListener('pointermove', onMove);
        removeEventListener('resize', onResize);
        clear();
      };
    });
    return () => scope.revert();
  }, [rows, result]);

  return (
    <div ref={root} className="landing">
      <section className="act-desk" aria-labelledby="hero-title">
        <div className="stage desk-stage">
          <div className="desk-plate" aria-hidden="true" />
          <div className="lamp" aria-hidden="true" />
          <div className="sheet-drift" aria-hidden="true">
            <div className="sheet">
              <div className="sheet-print">
                <div className="sheet-head">
                  <span>Current account statement</span>
                  <span>Jul to Dec 2026</span>
                </div>
                {rows.slice(0, 32).map((r, i) => (
                  <div className="sheet-line" key={i}>
                    <span>{day(r.date)}</span>
                    <span>{r.description}</span>
                    <span>{rupees(r.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="desk-dim" aria-hidden="true" />
          <header className="masthead">
            <span className="wordmark">
              <Logo />
            </span>
            <a className="btn btn-light" href="#read">
              Read your statement
            </a>
          </header>
          <div className="hero-copy">
            <h1 id="hero-title">Your bank statement already knows what software is costing you.</h1>
            <p>
              Unspend reads it in your browser, finds every subscription, and shows what overlaps, what went up and
              what renews next. Nothing is uploaded.
            </p>
            <div className="hero-actions">
              <a className="btn btn-light" href="#read">
                Read your statement
              </a>
              <a className="link-light" href="#reading">
                Watch it read a sample first
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="act-read" id="reading" aria-labelledby="read-title">
        <div className="stage read-stage">
          <div className="read-intro">
            <h2 id="read-title">Your scroll is reading this statement.</h2>
            <p>A sample company account, six months of it. Every line software touched gets marked, and the total builds as you go.</p>
          </div>
          <div className="ledger" role="table" aria-label="Sample bank statement, July to December 2026">
            <div className="ledger-head" role="row">
              <span role="columnheader">Date</span>
              <span role="columnheader">Narration</span>
              <span role="columnheader">Debit (₹)</span>
            </div>
            <div className="ledger-window">
              <div className="reading-line" aria-hidden="true" />
              <div className="ledger-rows" role="rowgroup">
                {rows.map((r, i) => (
                  <div className={r.sub ? 'ledger-row is-software' : 'ledger-row'} role="row" key={i}>
                    <span role="cell">{day(r.date)}</span>
                    <span role="cell">
                      <span className="mark">{r.description}</span>
                      {r.sub && (
                        <span className="margin-note">{r.sub.possiblyCancelled ? `${r.sub.vendor}, stopped?` : r.sub.vendor}</span>
                      )}
                    </span>
                    <span role="cell">{rupees(r.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <aside className="tally">
            <span className="tally-label">Paid to software so far</span>
            <span className="tally-figure">₹0</span>
            <span className="tally-count" />
            <span className="tally-list" />
          </aside>
          <div className="verdict">
            <p>
              That is{' '}
              <span className="verdict-figure">
                {inr(result.totalMonthly)}
                <svg className="verdict-ring" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M150 8C70 6 10 26 12 56c2 32 74 48 148 46 78-2 130-22 128-50C286 22 214 8 140 12" />
                </svg>
              </span>{' '}
              a month on software. {inr(result.totalMonthly * 12)} a year.
            </p>
          </div>
        </div>
      </section>

      <section className="act-clips" aria-labelledby="clips-title">
        <div className="stage clips-stage">
          <div className="clips-intro">
            <h2 id="clips-title">Then it tells you what to do about it.</h2>
            <p>From the same sample. Your statement gets its own.</p>
          </div>
          <div className="clip-viewport">
            <ol className="clip-track">
              {clippings.map((c) => (
                <li className={`clipping tone-${c.tone}`} key={c.key}>
                  <span className="clip-label">{c.label}</span>
                  <h3>{c.title}</h3>
                  <p>{c.text}</p>
                  {c.figure && <span className="clip-figure">{c.figure}</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="act-proof" aria-labelledby="proof-title">
        <h2 id="proof-title" className="proof-kicker">
          Private by construction
        </h2>
        <p className="proof-lede">
          Your statement never leaves this tab. There is no upload, no account and no server copy. Open your browser&apos;s
          network panel and watch: after the page loads, nothing goes out.
        </p>
        <ul className="proof-points">
          <li className="proof-point">
            <strong>Read on your device</strong>
            <span>CSV, Excel and PDF statements are parsed in the browser with open-source code.</span>
          </li>
          <li className="proof-point">
            <strong>Locked PDFs work</strong>
            <span>The statement password opens the file, then it is forgotten. It is never stored.</span>
          </li>
          <li className="proof-point">
            <strong>No card numbers kept</strong>
            <span>Only tool names, amounts and dates are saved, in this browser, until you clear them.</span>
          </li>
        </ul>
      </section>

      <Upload {...upload} />
    </div>
  );
}

function findings(result, subs) {
  const out = [];
  for (const g of result.overlaps) {
    out.push({
      key: 'o' + g.join(),
      tone: 'warn',
      label: 'Overlap',
      title: `${g.join(' and ')} do the same job`,
      text: 'You are paying for both. Keep the one the team actually opens.',
      figure: `${inr(g.reduce((a, v) => a + subs[v].trueMonthlyCost, 0))} a month together`,
    });
  }
  for (const s of result.subscriptions) {
    if (s.priceIncrease && !s.possiblyCancelled)
      out.push({
        key: 'h' + s.vendor,
        tone: 'loss',
        label: 'Price went up',
        title: `${s.vendor} now costs ${inr(s.lastAmount)}`,
        text: `It was ${inr(s.typicalAmount)}. Someone added seats, or the plan changed.`,
      });
    if (s.possiblyCancelled)
      out.push({
        key: 's' + s.vendor,
        tone: 'quiet',
        label: 'Looks stopped',
        title: `No ${s.vendor} charge since ${shortDate(s.lastCharged)}`,
        text: 'If you cancelled it, good. If not, the card on file may have changed.',
      });
  }
  const forex = result.totalTrueMonthly - result.totalMonthly;
  if (forex > 0)
    out.push({
      key: 'fx',
      tone: 'warn',
      label: 'Hidden cost',
      title: 'Dollar billing adds a markup your invoices never show',
      text: 'Cards charge about 3.5% on foreign currency, plus 18% GST on that markup.',
      figure: `${inr(forex)} a month, estimated`,
    });
  return out;
}
