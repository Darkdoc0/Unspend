import { useState } from 'react';
import { motion } from 'motion/react';
import { motionTokens, springs } from '../lib/motion.js';
import { LockIcon } from './Icons.jsx';

const press = { scale: motionTokens.scale.press };

// The close of the landing page: the scene returns to the desk, with an empty sheet waiting for theirs.
export default function Upload({ busy, error, locked, onFiles, onUnlock, onSample, onCancel }) {
  const [over, setOver] = useState(false);
  const [password, setPassword] = useState('');
  const pick = (files) => !busy && files?.length && onFiles([...files]);

  return (
    <section id="read" className="close" aria-labelledby="close-title">
      <div className="close-copy">
        <h2 id="close-title">Read your statement.</h2>
        <p>CSV, Excel or PDF exports from your bank and cards. Choose several to read them together. They are read on this device and never uploaded.</p>
        {!locked && (
          <button className="link-light" onClick={onSample} disabled={busy}>
            Or open the sample report
          </button>
        )}
      </div>

      <div className="close-sheet">
        {locked ? (
          <form
            className="drop is-locked"
            onSubmit={(e) => {
              e.preventDefault();
              onUnlock(password);
              setPassword('');
            }}
          >
            <LockIcon />
            <strong>{locked.files[0].name} is password-protected</strong>
            <span>Your bank&apos;s statement email usually gives the password format. It stays in this tab.</span>
            <label htmlFor="pdf-password" className="sr-only">
              PDF password
            </label>
            <input
              id="pdf-password"
              type="password"
              autoComplete="off"
              autoFocus
              placeholder="PDF password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="row">
              <motion.button whileTap={press} className="btn" disabled={busy || !password}>
                {busy ? 'Unlocking…' : 'Unlock and read'}
              </motion.button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setPassword('');
                  onCancel();
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <motion.label
            className={over ? 'drop is-over' : 'drop'}
            animate={{ rotate: over ? 0 : -1.5, scale: over ? motionTokens.scale.pop : 1 }}
            transition={springs.snappy}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              pick(e.dataTransfer.files);
            }}
          >
            <input
              type="file"
              multiple
              className="sr-only"
              accept=".csv,.xlsx,.xls,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = '';
              }}
            />
            <span className="drop-rule" aria-hidden="true" />
            <strong>{busy ? 'Reading…' : 'Your statements go here'}</strong>
            <span>Drop CSV, Excel or PDF files, one or several, or click to choose</span>
            <span className="drop-rule" aria-hidden="true" />
          </motion.label>
        )}
        <p className="error" role="alert">
          {error}
        </p>
      </div>
    </section>
  );
}
