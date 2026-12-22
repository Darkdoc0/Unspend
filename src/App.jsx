import { useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { detectSubscriptions, summarize } from './engine/detect.js';
import { readStatement } from './engine/statement.js';
import { mergeStatements } from './engine/merge.js';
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
  // Re-totalled on load, so a save from an older version picks up later fixes.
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
  const [locked, setLocked] = useState(null); // { files, read }: files[0] is a PDF waiting for its password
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
        setError(e.wrongPassword ? "That password didn't work. Try again." : '');
      } else {
        setError(e?.message || 'Could not read this file.');
      }
    } finally {
      setBusy(false);
    }
  }

  // Reads the files in turn. A locked PDF pauses the run; unlocking it carries on from there, trying the
  // same password on the rest, since one bank's statements usually share it.
  const analyse = (files, password, done = []) =>
    run(async () => {
      const read = [...done];
      const total = done.length + files.length;
      for (const [i, file] of files.entries()) {
        try {
          read.push({ name: file.name, rows: await readStatement(file, password) });
        } catch (e) {
          if (e?.name === 'PasswordException') {
            setLocked({ files: files.slice(i), read });
            throw Object.assign(e, { wrongPassword: Boolean(password) && i === 0 });
          }
          throw total > 1 ? new Error(`${file.name}: ${e?.message || 'could not be read.'} Nothing was analysed; leave it out and try again.`) : e;
        }
      }
      setLocked(null); // every file opened, so the password form is done whatever the result
      const r = detectSubscriptions(mergeStatements(read), { corrections });
      r.period.files = total;
      show(r);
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
                onFiles: (files) => analyse(files),
                onUnlock: (password) => analyse(locked.files, password, locked.read),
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
