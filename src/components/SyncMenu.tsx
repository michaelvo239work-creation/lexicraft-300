import { useState, type FormEvent } from 'react';
import { MIN_KEY_LENGTH, newSyncKey } from '../lib/cloud';
import type { SyncStatus } from '../lib/useSync';

interface Props {
  status: SyncStatus;
  syncKey: string;
  onUseKey: (key: string, bringLocal: boolean) => Promise<void>;
}

const LABEL: Record<SyncStatus, string> = { off: 'This device only', syncing: 'Syncing…', synced: 'Synced', error: 'Offline, retrying' };

export default function SyncMenu({ status, syncKey, onUseKey }: Props) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [bring, setBring] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = value.trim();
    if (next.length < MIN_KEY_LENGTH || next.length > 128) {
      setMessage(`Use ${MIN_KEY_LENGTH} to 128 characters.`);
      return;
    }
    setMessage('Loading…');
    await onUseKey(next, bring);
    setValue('');
    setMessage('Now using that key.');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(syncKey);
      setMessage('Copied. Paste it into this box on your other device.');
    } catch {
      setReveal(true);
      setMessage('Copy the key shown above.');
    }
  }

  return (
    <div className="sync-menu">
      <button className={`cloud-badge ${status}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Sync Key · {LABEL[status]}
      </button>
      {open && (
        <div className="sync-pop card">
          <p className="small-text muted">Devices that use the same key share sources and essay history. Treat it like a password.</p>
          <div className="sync-current">
            <code>{reveal ? syncKey : '•'.repeat(12)}</code>
            <button className="btn small" onClick={() => setReveal((r) => !r)}>
              {reveal ? 'Hide' : 'Show'}
            </button>
            <button className="btn small" onClick={copy}>
              Copy
            </button>
          </div>
          <form onSubmit={submit}>
            <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Enter your key from another device" aria-label="Sync key" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <label className="check small-text">
              <input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} /> Merge this device's essays into it
            </label>
            <div className="row">
              <button className="btn primary small" type="submit" disabled={!value.trim()}>
                Use this key
              </button>
              <button className="btn small" type="button" onClick={() => setValue(newSyncKey())}>
                Generate new
              </button>
              <button className="btn small ghost" type="button" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          </form>
          {status === 'off' && <p className="small-text muted">No cloud storage on this server: everything stays in this browser.</p>}
          {message && <p className="small-text">{message}</p>}
        </div>
      )}
    </div>
  );
}
