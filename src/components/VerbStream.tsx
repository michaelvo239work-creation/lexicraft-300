import { useEffect, useMemo, useRef, useState } from 'react';
import type { Toolkit } from '../types';
import type { CoreVerb } from '../lib/coreVerbs';
import { itemsFor } from '../lib/toolkit';

const HIDDEN_KEY = 'lexicraft300.verbStreamHidden';
/** One loop takes this long for the built-in list; a longer list gets more time, so the speed stays the same. */
const LOOP_SECONDS = 55;
const BASE_COUNT = 35;

/** "bù đắp, triệt tiêu" -> "bù đắp": the pill has room for one meaning. */
export const shortMeaning = (meaning: string) => meaning.split(/[,;/(]/)[0].trim() || meaning;

function readHidden() {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older mobile browsers and non-secure origins have no async clipboard.
    const box = document.createElement('textarea');
    box.value = text;
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

/** "Core Verb Stream": a slow ticker of the learner's core verbs; a pill opens its usage notes. */
export default function VerbStream({ toolkit }: { toolkit: Toolkit }) {
  const verbs = useMemo(() => itemsFor('core', toolkit), [toolkit.core]);
  const [hidden, setHidden] = useState(readHidden);
  const [open, setOpen] = useState<CoreVerb | null>(null);

  function toggle() {
    const next = !hidden;
    setHidden(next);
    setOpen(null);
    try {
      localStorage.setItem(HIDDEN_KEY, next ? '1' : '0');
    } catch {
      /* the choice just will not be remembered */
    }
  }

  if (verbs.length === 0) return null;

  const pills = (copy: boolean) => (
    <ul className="stream-set" aria-hidden={copy || undefined}>
      {verbs.map((v) => (
        <li key={v.verb}>
          <button type="button" className="stream-pill" tabIndex={copy ? -1 : 0} onClick={() => setOpen(v)}>
            <b>{v.verb}</b>
            <span>({shortMeaning(v.meaning_vi)})</span>
            <i aria-hidden="true">·</i>
            <em>{v.pattern}</em>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`verb-stream ${hidden ? 'collapsed' : ''}`}>
      {hidden ? (
        <span className="stream-label">Core Verb Stream</span>
      ) : (
        <div className={`stream-window ${open ? 'paused' : ''}`}>
          <div className="stream-track" style={{ animationDuration: `${Math.round(LOOP_SECONDS * Math.max(1, verbs.length / BASE_COUNT))}s` }}>
            {pills(false)}
            {pills(true)}
          </div>
        </div>
      )}
      <button type="button" className="stream-toggle" onClick={toggle} aria-expanded={!hidden} aria-label={hidden ? 'Show Core Verb Stream' : 'Hide Core Verb Stream'}>
        {hidden ? 'Show' : 'Hide'}
      </button>
      {open && <VerbSheet key={open.verb} verb={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function VerbSheet({ verb, onClose }: { verb: CoreVerb; onClose: () => void }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'failed'>('idle');
  const close = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  return (
    <>
      <div className="stream-backdrop" onClick={onClose} />
      <div className="stream-sheet" role="dialog" aria-modal="true" aria-label={verb.verb}>
        <div className="stream-sheet-head">
          <strong>{verb.verb}</strong>
          <span>{verb.meaning_vi}</span>
        </div>
        <code className="verb-pattern">{verb.pattern}</code>
        {verb.usage_tip_vi && <p>{verb.usage_tip_vi}</p>}
        <p className="stream-example">“{verb.example}”</p>
        <div className="stream-sheet-actions">
          <button type="button" className="btn primary" onClick={() => void copyText(verb.verb).then((ok) => setCopied(ok ? 'ok' : 'failed'))}>
            {copied === 'ok' ? 'Copied ✓' : copied === 'failed' ? 'Could not copy' : 'Copy Verb'}
          </button>
          <button type="button" className="btn" ref={close} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </>
  );
}
