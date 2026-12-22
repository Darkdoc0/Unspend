import { useEffect } from 'react';
import Logo from './Logo.jsx';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { renewalsIcs } from '../engine/ics.js';
import { motionTokens, list, item } from '../lib/motion.js';
import { daysUntil, inr, shortDate } from '../lib/format.js';
import { CalendarIcon } from './Icons.jsx';

const press = { scale: motionTokens.scale.press };

// Counts up to the value so the headline number reads as the result of the scan.
function Money({ value }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, inr);
  useEffect(() => {
    if (reduce) return mv.set(value);
    const run = animate(mv, value, { duration: motionTokens.duration.slow * 2, ease: motionTokens.easing.smooth });
    return () => run.stop();
  }, [value, reduce, mv]);
  return <motion.span>{text}</motion.span>;
}

function downloadCalendar(subs) {
  const url = URL.createObjectURL(new Blob([renewalsIcs(subs)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'unspend-renewals.ics' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The user's verdict on one payee: a button to give it, or their verdict with a way to take it back.
function Verdict({ s, isSoftware, onCorrect }) {
  if (s.corrected) {
    return (
      <>
        <span className="tag">your call</span>
        <button className="btn-link correct-btn" onClick={() => onCorrect(s.vendor, null)} aria-label={`Undo your correction for ${s.vendor}`}>
          Undo
        </button>
      </>
    );
  }
  return (
    <>
      {s.guessed && isSoftware && <span className="tag" title="Not in Unspend's list, but it bills like a software plan">guessed</span>}
    <button className="btn-link correct-btn" onClick={() => onCorrect(s.vendor, !isSoftware)} aria-label={`${s.vendor}: ${isSoftware ? 'not software' : 'count as software'}`}>
      {isSoftware ? 'Not software' : 'Count as software'}
    </button>
    </>
  );
}

export default function Dashboard({ result, corrections, onCorrect, onForgetCorrections, onNew, onHome, onForget }) {
  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  const subs = result.subscriptions;
  const active = subs.filter((s) => !s.possiblyCancelled);
  const forexExtra = result.totalTrueMonthly - result.totalMonthly;
  const next = result.upcoming[0];
  const ranked = [...active].sort((a, b) => b.trueMonthlyCost - a.trueMonthlyCost);
  const top = ranked[0]?.trueMonthlyCost || 1;

  const stories = [
    ...result.paidTwice.map((g) => ({
      key: 'd' + g[0].vendor,
      label: 'Paid twice',
      tone: 'loss',
      title: `${g[0].vendor} is charged to ${g.length} accounts`,
      text: `${g.map((s) => `${inr(s.monthlyCost)} a month from ${s.account}`).join(', ')}. Fine if two teams each need a plan; if not, cancel one.`,
    })),
    ...result.overlaps.map((g) => ({
      key: 'o' + g.join(),
      label: 'Overlap',
      title: `${g.join(' and ')} do the same job`,
      text: `Together ${inr(g.reduce((a, v) => a + result.vendorCost[v], 0))} a month. Keep the one your team actually opens.`,
    })),
    ...active
      .filter((s) => s.priceIncrease)
      .map((s) => ({
        key: 'h' + s.id,
        label: 'Price went up',
        tone: 'loss',
        title: `${s.vendor} now costs ${inr(s.lastAmount)}`,
        text: `It used to be about ${inr(s.typicalAmount)}. Check whether seats were added or the plan changed.`,
      })),
    ...subs
      .filter((s) => s.possiblyCancelled)
      .map((s) => ({
        key: 's' + s.id,
        label: 'Looks stopped',
        title: `No ${s.vendor} charge since ${shortDate(s.lastCharged)}`,
        text: "If you cancelled it, you're done. If not, the card on file may have changed.",
      })),
  ];

  return (
    <motion.div
      className="report"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
    >
      <header className="report-masthead">
        <button className="wordmark" onClick={onHome} aria-label="Unspend home">
          <Logo />
        </button>
        <span className="report-dateline">
          Software spend report
          {result.period?.from && <>, statement {shortDate(result.period.from)} to {shortDate(result.period.to)}</>}
          {result.period?.files > 1 && <>, from {result.period.files} files</>}
          {result.analysedAt && <>, read {result.analysedAt}</>}
          {result.sample && <strong className="sample-flag">Sample statement</strong>}
        </span>
        <motion.button whileTap={press} className="btn" onClick={onNew}>
          Read another statement
        </motion.button>
      </header>

      <main className="report-body">
        <section className="lead" aria-labelledby="lead-title">
          <h1 id="lead-title">
            {!subs.length ? (
              'No software found in this statement.'
            ) : active.length ? (
              <>
                <span className="lead-figure">
                  <Money value={result.totalMonthly} />
                </span>{' '}
                a month goes to software.
              </>
            ) : (
              'No software is still being billed.'
            )}
          </h1>
          <p className="deck">
            {!subs.length
              ? 'If one of the repeating payments below is software, count it and Unspend will add it.'
              : active.length
              ? `That is ${inr(result.totalMonthly * 12)} a year across ${result.vendorCount} active ${result.vendorCount === 1 ? 'tool' : 'tools'}.`
              : `The ${subs.length === 1 ? 'plan' : 'plans'} below stopped charging before the statement ended.`}
            {result.overlapSavings > 0 && <> Dropping overlapping tools would save about {inr(result.overlapSavings)} a month.</>}
            {forexExtra > 0 && <> Another {inr(forexExtra)} a month disappears into your card&apos;s forex markup.</>}
            {result.otherRecurring > 0 && (
              <>
                {' '}
                {result.otherRecurring} other repeating {result.otherRecurring === 1 ? 'payment' : 'payments'} (rent, salaries,
                suppliers) {result.otherRecurring === 1 ? 'was' : 'were'} left out.
              </>
            )}
          </p>
        </section>

        <motion.dl className="stats" variants={list} initial="hidden" animate="show">
          <motion.div variants={item}>
            <dt>Could save</dt>
            <dd className="stat-figure good">
              <Money value={result.overlapSavings} />
              <small> a month</small>
            </dd>
            <dd className="stat-note">by dropping overlapping tools</dd>
          </motion.div>
          <motion.div variants={item}>
            <dt>Hidden forex cost</dt>
            <dd className="stat-figure">
              <Money value={forexExtra} />
              <small> a month</small>
            </dd>
            <dd className="stat-note">card markup on dollar-billed tools, estimated</dd>
          </motion.div>
          <motion.div variants={item}>
            <dt>Next renewal</dt>
            <dd className="stat-figure">{next ? next.vendor : 'None soon'}</dd>
            <dd className="stat-note">
              {next
                ? `${inr(next.lastAmount)} on ${shortDate(next.nextRenewal)}${result.upcoming.length > 1 ? `, then ${result.upcoming.length - 1} more within 30 days` : ''}`
                : 'nothing renews in the next 30 days'}
            </dd>
          </motion.div>
        </motion.dl>

        <div className="report-grid">
          <section aria-labelledby="where-title">
            <h2 id="where-title">Where it goes</h2>
            <p className="section-note">Per month, including estimated forex. Hover or tap a bar for the yearly figure.</p>
            <ol className="bars">
              {ranked.map((s, i) => (
                <li key={s.id} className="bar-row" tabIndex={0} aria-label={`${s.id}: ${inr(s.trueMonthlyCost)} a month, ${inr(s.trueMonthlyCost * 12)} a year`}>
                  <span className="bar-name">
                    {s.vendor}
                    {s.account && <small className="account">{s.account}</small>}
                  </span>
                  <span className="bar-track" aria-hidden="true">
                    <motion.span
                      className="bar-fill"
                      style={{ width: `${(s.trueMonthlyCost / top) * 100}%`, transformOrigin: 'left' }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth, delay: 0.2 + i * 0.05 }}
                    />
                  </span>
                  <span className="bar-value">{inr(s.trueMonthlyCost)}</span>
                  <span className="bar-tip" role="tooltip">
                    {inr(s.trueMonthlyCost * 12)} a year, billed {s.cadence === 'unconfirmed' ? 'yearly (one charge seen)' : s.cadence}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="attention-title">
            <h2 id="attention-title">Needs your attention</h2>
            {stories.length ? (
              <motion.ul className="stories" variants={list} initial="hidden" animate="show">
                {stories.map((c) => (
                  <motion.li key={c.key} variants={item} className={c.tone === 'loss' ? 'story is-loss' : 'story'}>
                    <span className="story-label">{c.label}</span>
                    <h3>{c.title}</h3>
                    <p>{c.text}</p>
                  </motion.li>
                ))}
              </motion.ul>
            ) : (
              <p className="section-note">Nothing to fix. No overlaps, price rises or forgotten plans.</p>
            )}
          </section>
        </div>

        <section aria-labelledby="ledger-title">
          <div className="section-head">
            <h2 id="ledger-title">Every subscription found</h2>
            <motion.button whileTap={press} className="btn btn-ghost" onClick={() => downloadCalendar(active)}>
              <CalendarIcon /> Add renewals to your calendar
            </motion.button>
          </div>
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="ledger-title">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">Billing</th>
                  <th scope="col" className="num">
                    Per month
                  </th>
                  <th scope="col" className="num">
                    With forex
                  </th>
                  <th scope="col">Next renewal</th>
                  <th scope="col">
                    <span className="sr-only">Correct this</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => {
                  const days = daysUntil(s.nextRenewal);
                  return (
                    <tr key={s.id} className={s.possiblyCancelled ? 'is-dim' : ''}>
                      <th scope="row">
                        {s.vendor}
                        {s.priceIncrease && <span className="tag is-loss">price up</span>}
                        {s.possiblyCancelled && <span className="tag">stopped?</span>}
                        {!s.known && !s.guessed && <span className="tag">unrecognised</span>}
                        {s.account && <small className="account">{s.account}</small>}
                      </th>
                      <td className="cap">{s.cadence === 'unconfirmed' ? 'yearly?' : s.cadence}</td>
                      <td className="num">{inr(s.monthlyCost)}</td>
                      <td className="num">{s.international ? inr(s.trueMonthlyCost) : <>·<span className="sr-only">not applicable</span></>}</td>
                      <td>
                        {s.possiblyCancelled ? (
                          <>·<span className="sr-only">no renewal expected</span></>
                        ) : (
                          <>
                            {shortDate(s.nextRenewal)}
                            {days >= 0 && days <= 7 && <span className="tag is-soon">in {days}d</span>}
                          </>
                        )}
                      </td>
                      <td className="row-action">
                        <Verdict s={s} isSoftware onCorrect={onCorrect} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {result.gst.length > 0 && (
          <section aria-labelledby="gst-title" className="gst">
            <h2 id="gst-title">GST to check on foreign tools</h2>
            <p className="gst-lede">
              If your company is GST-registered and one of these invoices shows no Indian GST, you pay the 18% IGST yourself
              (reverse charge). That would be about <strong>{inr(result.gstMonthly)} a month</strong> in all, usually claimed
              back in the same return, so it is not added to your total.
            </p>
            <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="gst-title">
              <table className="ledger-table gst-table">
                <thead>
                  <tr>
                    <th scope="col">Tool</th>
                    <th scope="col">Last charged</th>
                    <th scope="col" className="num">Amount</th>
                    <th scope="col" className="num">18% IGST</th>
                  </tr>
                </thead>
                <tbody>
                  {result.gst.map((s) => (
                    <tr key={s.id}>
                      <th scope="row">
                        {s.vendor}
                        {s.account && <small className="account">{s.account}</small>}
                      </th>
                      <td>{shortDate(s.lastCharged)}</td>
                      <td className="num">{inr(s.lastAmount)}</td>
                      <td className="num">{inr(s.gst)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="gst-steps">
              <li><strong>No GST on the invoice:</strong> pay it in GSTR-3B table 3.1(d) and claim the credit in table 4(A)(2).</li>
              <li><strong>Indian GST already on it:</strong> nothing more to pay. Check that it shows your GSTIN, or you may lose the credit.</li>
              <li><strong>Not GST-registered:</strong> skip this section.</li>
            </ul>
            <p className="section-note">
              An estimate from tools that usually bill from abroad. A statement can&apos;t show what an invoice says, so confirm
              with your accountant.
            </p>
          </section>
        )}

        {result.others.length > 0 && (
          <section aria-labelledby="others-title" className="others">
            <h2 id="others-title">Left out as not software</h2>
            <p className="others-lede">
              These repeat too, but nothing in their description says software. If one is, count it: Unspend will remember,
              for this statement and the next.
            </p>
            <details open={!subs.length || undefined}>
              <summary>
                Show the {result.others.length} {result.others.length === 1 ? 'payment' : 'payments'}
              </summary>
              <ul className="others-list">
                {result.others.map((o) => (
                  <li key={o.id}>
                    <span className="others-name">{o.vendor}</span>
                    <span className="cap">{o.cadence === 'unconfirmed' ? 'once' : o.cadence}</span>
                    <span className="num">{inr(o.monthlyCost)} a month</span>
                    <span className="row-action">
                      <Verdict s={o} isSoftware={false} onCorrect={onCorrect} />
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        )}

        {corrections > 0 && (
          <p className="report-foot">
            Unspend remembers {corrections} {corrections === 1 ? 'correction' : 'corrections'} of yours in this browser.{' '}
            <button className="btn-link" onClick={onForgetCorrections}>
              Forget them
            </button>
          </p>
        )}
        <p className="report-foot">
          {result.sample ? 'This is the sample statement; it is not saved. ' : 'Saved in this browser only. '}
          {!result.sample && (
            <button className="btn-link" onClick={onForget}>
              Clear saved results
            </button>
          )}
        </p>
      </main>
    </motion.div>
  );
}
