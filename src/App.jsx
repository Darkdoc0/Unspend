import { useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { detectSubscriptions } from './engine/detect.js';
import { readStatement } from './engine/statement.js';
import { analyseSample } from './lib/sample.js';
import { springs } from './lib/motion.js';
import Landing from './components/Landing.jsx';
import Dashboard from './components/Dashboard.jsx';

// Only the analysed result is kept, in this browser. Raw statement text is never stored.
const KEY = 'subsense.v1'; // pre-rename key, kept so results saved before the rename still load
function loadSaved() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    // An old, edited or partial save must not crash the app on every visit.
    return Array.isArray(r?.subscriptions) && Array.isArray(r.overlaps) && Array.isArray(r.upcoming) ? r : null;
  } catch {
    return null;
  }
}

const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function App() {
  const [result, setResult] = useState(loadSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(null); // a PDF waiting for its password
  const [startAt, setStartAt] = useState('top'); // where the landing page opens after leaving a report

  function show(r, { sample = false } = {}) {
    if (!r.subscriptions.length) {
      const other = r.otherRecurring ? ` It has ${r.otherRecurring} other repeating payments (rent, salaries, suppliers), which Unspend leaves out.` : '';
      throw new Error(`No software subscriptions found in this statement.${other}`);
    }
    Object.assign(r, { analysedAt: today(), sample });
    setResult(r);
    if (sample) return; // the sample is not theirs, so it is never saved
    try {
      localStorage.setItem(KEY, JSON.stringify(r));
    } catch {
      // Storage blocked or full: results still show, they just won't be there next visit.
    }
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
        show(detectSubscriptions(rows));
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
          <Dashboard key="dashboard" result={result} onNew={() => reset()} onHome={() => reset(false)} onForget={forget} />
        ) : (
          <main key="landing">
            <Landing
              startAt={startAt}
              upload={{
                busy,
                error,
                locked,
                onFile: analyse,
                onSample: () => run(async () => show(analyseSample(), { sample: true })),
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
