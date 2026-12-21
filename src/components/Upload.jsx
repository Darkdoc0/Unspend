import { useState } from 'react';
import { motion } from 'motion/react';
import { motionTokens, springs, list, item } from '../lib/motion.js';
import { LockIcon, UploadIcon } from './Icons.jsx';

const enter = {
  initial: { opacity: 0, y: motionTokens.distance.md },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -motionTokens.distance.md, transition: { duration: motionTokens.duration.fast } },
};
const press = { scale: motionTokens.scale.press };

export default function Upload({ busy, error, locked, onFile, onSample, onCancel }) {
  const [over, setOver] = useState(false);
  const [password, setPassword] = useState('');
  const pick = (files) => !busy && files?.[0] && onFile(files[0]);

  return (
    <motion.section className="upload" {...enter}>
      <h1>Find every rupee your startup leaks to software.</h1>
      <p className="lede">
        Drop a bank or card statement. SubSense reads it right here in your browser and shows what you pay, which tools
        overlap and what renews next. Nothing is uploaded.
      </p>

      {locked ? (
        <form
          className="drop locked"
          onSubmit={(e) => {
            e.preventDefault();
            onFile(locked, password);
          }}
        >
          <LockIcon />
          <strong>{locked.name} is password-protected</strong>
          <span>Banks usually tell you the password format in the email the statement came with. It stays in this tab.</span>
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
              {busy ? 'Unlocking…' : 'Unlock and analyse'}
            </motion.button>
            <button
              type="button"
              className="btn ghost"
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
          className={over ? 'drop over' : 'drop'}
          animate={{ scale: over ? motionTokens.scale.pop : 1 }}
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
            className="sr-only"
            accept=".csv,.pdf,text/csv,application/pdf"
            disabled={busy}
            onChange={(e) => {
              pick(e.target.files);
              e.target.value = '';
            }}
          />
          <UploadIcon />
          <strong>{busy ? 'Reading your statement…' : 'Drop your statement here'}</strong>
          <span>or click to choose a CSV or PDF</span>
        </motion.label>
      )}

      <p className="error" role="alert">
        {error}
      </p>

      {!locked && (
        <motion.button whileTap={press} className="btn ghost sample" onClick={onSample} disabled={busy}>
          Try a sample statement
        </motion.button>
      )}

      <motion.ul className="trust" variants={list} initial="hidden" animate="show">
        {[
          ['Nothing leaves this tab', 'Your statement is read in the browser. There is no upload and no server copy.'],
          ['Locked PDFs work', 'Enter the statement password once. It is used to open the file, then forgotten.'],
          ['No card numbers kept', 'Only tool names, amounts and dates are saved, in this browser, until you clear them.'],
        ].map(([title, text]) => (
          <motion.li key={title} variants={item}>
            <strong>{title}</strong>
            <span>{text}</span>
          </motion.li>
        ))}
      </motion.ul>
    </motion.section>
  );
}
