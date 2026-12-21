import { useEffect } from 'react';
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
    const run = animate(mv, value, { duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth });
    return () => run.stop();
  }, [value, reduce, mv]);
  return <motion.span>{text}</motion.span>;
}

function downloadCalendar(subs) {
  const url = URL.createObjectURL(new Blob([renewalsIcs(subs)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'subsense-renewals.ics' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Dashboard({ result, onNew, onForget }) {
  const subs = result.subscriptions;
  const active = subs.filter((s) => !s.possiblyCancelled);
  const hikes = subs.filter((s) => s.priceIncrease && !s.possiblyCancelled);
  const stopped = subs.filter((s) => s.possiblyCancelled);
  const byVendor = Object.fromEntries(subs.map((s) => [s.vendor, s]));
  const forexExtra = result.totalTrueMonthly - result.totalMonthly;
  const next = result.upcoming[0];

  const cards = [
    ...result.overlaps.map((g) => ({
      key: 'o' + g.join(),
      tone: 'warn',
      label: 'Overlap',
      title: g.join(' + '),
      text: `These do similar jobs. Together ${inr(g.reduce((a, v) => a + byVendor[v].trueMonthlyCost, 0))}/month.`,
    })),
    ...hikes.map((s) => ({
      key: 'h' + s.vendor,
      tone: 'bad',
      label: 'Price went up',
      title: `${s.vendor}: now ${inr(s.lastAmount)}`,
      text: `It used to be about ${inr(s.typicalAmount)}. Check if you added seats or the plan changed.`,
    })),
    ...stopped.map((s) => ({
      key: 's' + s.vendor,
      tone: 'quiet',
      label: 'Looks stopped',
      title: s.vendor,
      text: `No charge since ${shortDate(s.lastCharged)}. If you cancelled it, you're done. If not, check the card on file.`,
    })),
  ];

  return (
    <motion.div
      className="dash"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
    >
      <section className="summary">
        <div className="headline">
          <span className="kicker">You spend</span>
          <span className="big">
            <Money value={result.totalMonthly} />
            <small>/month</small>
          </span>
          <span className="sub">
            on software: {inr(result.totalMonthly * 12)} a year across {active.length} active tools
          </span>
        </div>
        <motion.dl className="stats" variants={list} initial="hidden" animate="show">
          <motion.div variants={item}>
            <dt>Could save</dt>
            <dd className="good">
              <Money value={result.overlapSavings} />
              <small>/mo</small>
            </dd>
            <dd className="note">by dropping overlapping tools</dd>
          </motion.div>
          <motion.div variants={item}>
            <dt>Hidden forex and GST</dt>
            <dd>
              <Money value={forexExtra} />
              <small>/mo</small>
            </dd>
            <dd className="note">est. on USD-billed tools (3.5% markup + GST)</dd>
          </motion.div>
          <motion.div variants={item}>
            <dt>Next renewal</dt>
            {next ? (
              <>
                <dd>{next.vendor}</dd>
                <dd className="note">
                  {inr(next.lastAmount)} on {shortDate(next.nextRenewal)}
                  {result.upcoming.length > 1 && `, then ${result.upcoming.length - 1} more within 30 days`}
                </dd>
              </>
            ) : (
              <>
                <dd>None soon</dd>
                <dd className="note">nothing renews in the next 30 days</dd>
              </>
            )}
          </motion.div>
        </motion.dl>
      </section>

      <section>
        <h2>Needs your attention</h2>
        {cards.length ? (
          <motion.ul className="cards" variants={list} initial="hidden" animate="show">
            {cards.map((c) => (
              <motion.li key={c.key} variants={item} className={`card ${c.tone}`}>
                <span className="label">{c.label}</span>
                <strong>{c.title}</strong>
                <p>{c.text}</p>
              </motion.li>
            ))}
          </motion.ul>
        ) : (
          <p className="muted">Nothing to fix. No overlaps, price hikes or forgotten plans found.</p>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>Every subscription found</h2>
          <motion.button whileTap={press} className="btn ghost" onClick={() => downloadCalendar(active)}>
            <CalendarIcon /> Add renewals to calendar
          </motion.button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tool</th>
                <th>Billing</th>
                <th className="num">Per month</th>
                <th className="num">With forex</th>
                <th>Next renewal</th>
              </tr>
            </thead>
            <motion.tbody variants={list} initial="hidden" animate="show">
              {subs.map((s) => (
                <motion.tr key={s.vendor} variants={item} className={s.possiblyCancelled ? 'dim' : ''}>
                  <td>
                    <strong>{s.vendor}</strong>
                    {s.priceIncrease && <span className="tag bad">price up</span>}
                    {s.possiblyCancelled && <span className="tag">stopped?</span>}
                    {!s.known && <span className="tag">unrecognised</span>}
                  </td>
                  <td className="cap">{s.cadence === 'unconfirmed' ? 'annual?' : s.cadence}</td>
                  <td className="num">{inr(s.monthlyCost)}</td>
                  <td className="num">{s.international ? inr(s.trueMonthlyCost) : '—'}</td>
                  <td>
                    {s.possiblyCancelled ? (
                      '—'
                    ) : (
                      <>
                        {shortDate(s.nextRenewal)}
                        {daysUntil(s.nextRenewal) >= 0 && daysUntil(s.nextRenewal) <= 7 &&<span className="tag warn">in {daysUntil(s.nextRenewal)}d</span>}
                      </>
                    )}
                  </td>
                </motion.tr>
              ))}
            </motion.tbody>
          </table>
        </div>
      </section>

      <div className="row actions">
        <motion.button whileTap={press} className="btn" onClick={onNew}>
          Analyse another statement
        </motion.button>
        <span className="muted">
          {result.analysedAt && `Analysed ${result.analysedAt}. `}
          <button className="btn link" onClick={onForget}>
            Clear saved results from this browser
          </button>
        </span>
      </div>
    </motion.div>
  );
}
