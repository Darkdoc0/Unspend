import { useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { detectSubscriptions, parseStatementCsv } from './engine/detect.js';
import { readStatement } from './engine/statement.js';
import { springs } from './lib/motion.js';
import { LockIcon, Logo } from './components/Icons.jsx';
import Upload from './components/Upload.jsx';
import Dashboard from './components/Dashboard.jsx';

// Only the analysed result is kept, in this browser. Raw statement text is never stored.
const KEY = 'subsense.v1';
function loadSaved() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    // An old, edited or partial save must not crash the app on every visit.
    return Array.isArray(r?.subscriptions) && Array.isArray(r.overlaps) && Array.isArray(r.upcoming) ? r : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [result, setResult] = useState(loadSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(null); // a PDF waiting for its password

  function show(rows) {
    const r = detectSubscriptions(rows);
    if (!r.subscriptions.length) throw new Error('No recurring software charges found in this statement.');
    r.analysedAt = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    setResult(r);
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
        show(await readStatement(file, password));
        setLocked(null);
      } catch (e) {
        if (e?.name === 'PasswordException') setLocked(file);
        throw e;
      }
    });

  const sample = () => run(async () => show(parseStatementCsv(await (await fetch('/sample-statement.csv')).text())));

  function reset() {
    setResult(null);
    setLocked(null);
    setError('');
  }

  function forget() {
    localStorage.removeItem(KEY);
    reset();
  }

  return (
    <MotionConfig reducedMotion="user" transition={springs.gentle}>
      <header className="top">
        <button className="brand" onClick={reset} aria-label="SubSense home">
          <Logo /> SubSense
        </button>
        <span className="pill">
          <LockIcon /> Runs on your device
        </span>
      </header>
      <main>
        <AnimatePresence mode="wait">
          {result ? (
            <Dashboard key="dashboard" result={result} onNew={reset} onForget={forget} />
          ) : (
            <Upload
              key="upload"
              busy={busy}
              error={error}
              locked={locked}
              onFile={analyse}
              onSample={sample}
              onCancel={() => {
                setLocked(null);
                setError('');
              }}
            />
          )}
        </AnimatePresence>
      </main>
      <footer className="foot">
        SubSense reads statements in your browser. Nothing you upload is sent to a server. Spend analytics only, not financial advice.
      </footer>
    </MotionConfig>
  );
}
