import { useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { detectSubscriptions, summarize } from './engine/detect.js';
import { readStatement } from './engine/statement.js';
import { analyseSample } from './lib/sample.js';
import { springs } from './lib/motion.js';
import Landing from './components/Landing.jsx';
import Dashboard from './components/Dashboard.jsx';

// Only the analysed result is kept, in this browser. Raw statement text is never stored.
const KEY = 'subsense.v1'; // pre-rename key, kept so results saved before the rename still load
// The user's own verdicts, { vendor: true | false }, applied to every statement read in this browser.
const CORRECTIONS = 'unspend.corrections.v1';

function loadJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function loadSaved() {
  const r = loadJson(KEY);
  // An old, edited or partial save must not crash the app on every visit.
  if (!Array.isArray(r?.subscriptions) || !Array.isArray(r.overlaps) || !Array.isArray(r.upcoming)) return null;
  // Saves from before corrections existed hold only the software list.
  const candidates = Array.isArray(r.candidates) ? r.candidates : r.subscriptions.map((s) => ({ ...s, software: true }));
  // Re-totalled on load, so a save made by an older version picks up later fixes (e.g. duplicate overlaps).
  const fresh = summarize({ candidates, period: r.period, hiddenOthers: r.hiddenOthers || 0 }, { corrections: loadCorrections() });
  return { ...fresh, analysedAt: r.analysedAt, sample: r.sample };
}

function loadCorrections() {
  const c = loadJson(CORRECTIONS);
  return c && typeof c === 'object' && !Array.isArray(c) ? c : {};
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: everything still works, it just won't be there next visit.
  }
}

// What gets saved: software and anything the user has ruled on. Other repeating payees are often
// people (salaries), so only their count is kept.
function forStorage(r, corrections) {
  const keep = r.candidates.filter((c) => c.software || c.vendor in corrections);
  const hiddenOthers = (r.hiddenOthers || 0) + r.candidates.length - keep.length;
  return { ...summarize({ candidates: keep, period: r.period, hiddenOthers }, { corrections }), analysedAt: r.analysedAt, sample: r.sample };
}

const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function App() {
  const [result, setResult] = useState(loadSaved);
  const [corrections, setCorrections] = useState(loadCorrections);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(null); // a PDF waiting for its password
  const [startAt, setStartAt] = useState('top'); // where the landing page opens after leaving a report

  function show(r, { sample = false } = {}) {
    if (!r.subscriptions.length && !r.others.length) {
      const other = r.otherRecurring ? ` It has ${r.otherRecurring} other repeating payments (rent, salaries, suppliers), which Unspend leaves out.` : '';
      throw new Error(`No software subscriptions found in this statement.${other}`);
    }
    Object.assign(r, { analysedAt: today(), sample });
    setResult(r);
    if (!sample) store(KEY, forStorage(r, corrections)); // the sample is not theirs, so it is never saved
  }

  // isSoftware: true or false records the user's verdict; null forgets it and goes back to the rules.
  function correct(vendor, isSoftware) {
    const next = { ...corrections };
    if (isSoftware === null) delete next[vendor];
    else next[vendor] = isSoftware;
    setCorrections(next);
    store(CORRECTIONS, next);
    const r = { ...summarize(result, { corrections: next }), analysedAt: result.analysedAt, sample: result.sample };
    setResult(r);
    if (!r.sample) store(KEY, forStorage(r, next));
  }

  function forgetCorrections() {
    localStorage.removeItem(CORRECTIONS);
    setCorrections({});
    const r = { ...summarize(result, { corrections: {} }), analysedAt: result.analysedAt, sample: result.sample };
    setResult(r);
    if (!r.sample) store(KEY, forStorage(r, {}));
  }

  async function run(task) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      if (e?.name === 'PasswordException') {
        setError(locked ? "That password didn't work. Try again." : '');
      } else {
        setError(e?.message || 'Could not read this file.');
      }
    } finally {
      setBusy(false);
    }
  }

  const analyse = (file, password) =>
    run(async () => {
      try {
        const rows = await readStatement(file, password);
        setLocked(null); // the file opened, so the password form is done whatever the result
        show(detectSubscriptions(rows, { corrections }));
      } catch (e) {
        if (e?.name === 'PasswordException') setLocked(file);
        throw e;
      }
    });

  function reset(toUpload = true) {
    setResult(null);
    setLocked(null);
    setError('');
    setStartAt(toUpload ? 'read' : 'top'); // Landing scrolls there once it has mounted
  }

  function forget() {
    localStorage.removeItem(KEY);
    reset(false);
  }

  return (
    <MotionConfig reducedMotion="user" transition={springs.gentle}>
      <AnimatePresence mode="wait">
        {result ? (
          <Dashboard
            key="dashboard"
            result={result}
            corrections={Object.keys(corrections).length}
            onCorrect={correct}
            onForgetCorrections={forgetCorrections}
            onNew={() => reset()}
            onHome={() => reset(false)}
            onForget={forget}
          />
        ) : (
          <main key="landing">
            <Landing
              startAt={startAt}
              upload={{
                busy,
                error,
                locked,
                onFile: analyse,
                onSample: () => run(async () => show(analyseSample(corrections), { sample: true })),
                onCancel: () => {
                  setLocked(null);
                  setError('');
                },
              }}
            />
          </main>
        )}
      </AnimatePresence>
      <footer className="colophon">
        <span>Unspend reads statements in your browser. Nothing you upload is sent to a server.</span>
        <span>Spend analytics only, not financial advice.</span>
      </footer>
    </MotionConfig>
  );
}
